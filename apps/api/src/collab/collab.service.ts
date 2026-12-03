import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Hocuspocus, type Document } from '@hocuspocus/server';

import type { Reading } from '@schematic/ydoc';

import type { AccessTokenPayload } from '../auth/auth.types.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PlanDocumentsService, type ChangeActor } from '../plans/plan-documents.service.js';
import { AccessService } from '../workspaces/access.service.js';

export interface CollabContext {
  readonly userId: string;
  readonly role: string;
}

/**
 * The Yjs sync backend, embedded in this process rather than run as its own
 * service: it then shares the application's authentication and permissions
 * instead of reimplementing them, and a self-hosted deployment stays one
 * container. Splitting it out is a scaling decision for when load shows it.
 */
@Injectable()
export class CollabService implements OnModuleDestroy {
  private readonly logger = new Logger(CollabService.name);
  readonly hocuspocus: Hocuspocus<CollabContext>;
  /** One per plan: a second trace on the same plan replaces the first. */
  private readonly reading = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly documents: PlanDocumentsService,
    private readonly access: AccessService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.hocuspocus = new Hocuspocus<CollabContext>({
      name: 'schematic-planner',
      // Store once the document has been quiet, and unconditionally after
      // maxDebounce so a continuously edited plan still reaches the database.
      debounce: config.collab.debounceMs,
      maxDebounce: config.collab.maxWaitMs,

      onAuthenticate: async ({ token, documentName, connectionConfig }) => {
        let payload: AccessTokenPayload;
        try {
          payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
        } catch {
          throw new Error('Invalid access token');
        }

        const plan = await this.access.requirePlan(payload.sub, documentName, 'VIEWER');
        // A viewer may watch the document but not write to it. Enforced here
        // rather than in the UI, which is only a hint.
        connectionConfig.readOnly = plan.role === 'VIEWER';

        return { userId: payload.sub, role: plan.role };
      },

      onLoadDocument: async ({ documentName, document }) => {
        await this.documents.hydrate(document, documentName);
        return document;
      },

      // Before the update is applied, not after: the history has to know whose
      // edit this is while the document is still in the state that preceded it.
      beforeHandleMessage: async ({ documentName, document, context }) => {
        await this.documents.noteActor(documentName, { userId: context.userId }, document);
      },

      onStoreDocument: async ({ documentName, document }) => {
        await this.documents.persist(documentName, document);
      },

      afterUnloadDocument: async ({ documentName }) => {
        this.documents.forget(documentName);
      },
    });
  }

  /**
   * Says that somebody is walking this plan, on the channel that already
   * carries cursors and selections.
   *
   * Nothing is written to the document — reading is not a change to it. If the
   * plan is not open anywhere the document is not in memory and there is
   * nobody to tell, which is the right answer rather than a failure.
   */
  announceReading(planId: string, reading: Reading, holdMs: number): void {
    const document = this.loaded(planId);
    if (document === undefined) return;

    // setLocalState, not setLocalStateField: the field setter reads the current
    // local state first and does nothing at all when it is null, which on the
    // server it always is — nobody had ever given this end a state to add to.
    document.awareness.setLocalState({ reading });
    clearTimeout(this.reading.get(planId));
    this.reading.set(
      planId,
      setTimeout(() => {
        this.reading.delete(planId);
        // Removed rather than emptied, so the server stops being a client of
        // its own awareness the moment it has nothing to say.
        this.loaded(planId)?.awareness.setLocalState(null);
      }, holdMs),
    );
  }

  /**
   * Drops every socket a person currently holds.
   *
   * A connection is authorised once, when it opens, and hocuspocus routes every
   * later frame straight past that check — which is the right design for a
   * stream, and the reason revoking somebody's access has to reach out and say
   * so. Without this, suspending an account ends its sessions and refuses its
   * key while a canvas it already had open keeps reading everybody else's
   * edits and writing its own, with no bound but the next restart.
   *
   * Closing rather than re-checking: the next connection re-runs
   * `onAuthenticate`, so one act settles it and there is no second copy of the
   * permission rules to keep in step with the first.
   */
  revoke(userId: string): number {
    let closed = 0;
    for (const document of this.hocuspocus.documents.values()) {
      for (const connection of document.getConnections()) {
        if (connection.context.userId !== userId) continue;
        connection.close({ code: 4403, reason: 'Access revoked' });
        closed += 1;
      }
    }
    if (closed > 0) this.logger.log(`closed ${closed} connection(s) for a revoked account`);
    return closed;
  }

  /** The live document if this instance has it in memory. */
  loaded(planId: string): Document | undefined {
    return this.hocuspocus.documents.get(planId);
  }

  /**
   * Server-side write path. Going through Hocuspocus rather than the database
   * means an agent's change reaches every open canvas at once, instead of being
   * silently overwritten the next time a browser saves.
   */
  async withDocument<T>(
    planId: string,
    mutate: (document: Document) => T,
    actor?: ChangeActor,
  ): Promise<T> {
    return this.session(planId, actor, (write) => write(mutate));
  }

  /**
   * Several writes on one open document, stored once at the end.
   *
   * For a caller whose second write depends on async work done after the
   * first — placing the nodes a batch just added — so the document is not
   * unloaded, read back from the database and stored a second time in between.
   */
  async session<T>(
    planId: string,
    actor: ChangeActor | undefined,
    work: (write: <R>(mutate: (document: Document) => R) => Promise<R>) => Promise<T>,
  ): Promise<T> {
    const connection = await this.hocuspocus.openDirectConnection(planId);

    const write = async <R>(mutate: (document: Document) => R): Promise<R> => {
      let result: R | undefined;
      let failure: unknown;
      await connection.transact((document) => {
        try {
          result = mutate(document);
        } catch (error) {
          failure = error;
        }
      });
      if (failure !== undefined) throw failure;
      return result as R;
    };

    try {
      if (actor !== undefined && connection.document !== null) {
        await this.documents.noteActor(planId, actor, connection.document);
      }
      const result = await work(write);
      // Stored here so a failure reaches the caller; the store Hocuspocus runs
      // on disconnect then finds nothing new and writes nothing.
      if (connection.document !== null) {
        await this.documents.persist(planId, connection.document);
      }
      return result;
    } finally {
      await connection.disconnect();
    }
  }

  onModuleDestroy(): void {
    // Written before the process exits: without this, everything since the last
    // debounce window is lost on a restart or a rolling deploy.
    for (const timer of this.reading.values()) clearTimeout(timer);
    this.logger.log('flushing collaborative documents');
    this.hocuspocus.flushPendingStores();
    this.hocuspocus.closeConnections();
  }
}

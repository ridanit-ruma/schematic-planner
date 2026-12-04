import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { chartFences, parseChart, planCounts, type PlanSource, type Row } from '@schematic/charts';
import { exportPlan, exportPlanToZip, type ExportBundle } from '@schematic/exporter';
import { layoutPlan } from '@schematic/layout';
import {
  applyPlanOps,
  emptyPlanDoc,
  isDocumentPlan,
  normalizeEdge,
  planDocFromSnapshot,
  planEdgeInputSchema,
  restoreOps,
  type PlanDoc,
  type PlanOp,
  type PlanType,
  type PlanSpec,
} from '@schematic/schema';
import {
  ORIGIN_AGENT,
  ORIGIN_LAYOUT,
  StaleRevisionError,
  applyOps as applyOpsToDoc,
  planRevision,
  planRevisionFromUpdate,
  commitLayout,
  readPlanDoc,
} from '@schematic/ydoc';

import { randomUUID } from 'node:crypto';

import {
  normalizeSources,
  rejectSources,
  resolveSources,
  type ResolvedSource,
} from './provenance.js';

import { randomToken } from '../common/crypto.js';
import { PrismaService } from '../common/prisma.service.js';
import { CollabService } from '../collab/collab.service.js';
import { hiddenFolderIds, outsideFolders } from '../folders/folder-tree.js';
import { StorageService } from '../storage/storage.service.js';
import { AccessService } from '../workspaces/access.service.js';
import { VocabularyService } from '../projects/vocabulary.service.js';
import type { Role } from '../workspaces/roles.js';
import { PlanDocumentsService, type ChangeActor } from './plan-documents.service.js';
import { recordVersion } from './plan-version-record.js';
import type { CreatePlanInput, LayoutInput, ShareInput, UpdatePlanInput } from './plans.dto.js';

/** A plan, or a node of a diagram, that a body or a document can link to. */
export interface LinkTarget {
  planId: string;
  planTitle: string;
  planType: PlanType;
  /** The node's identifier; null when the link is to the plan itself. */
  slug: string | null;
  title: string;
}

const LINK_TARGETS = 20;

export interface PlanSummary {
  id: string;
  title: string;
  description: string;
  nodeCount: number;
  type: PlanType;
  updatedAt: Date;
  /** Which drawer of the project, or null for its top level. */
  folderId: string | null;
}

/**
 * Everything the canvas needs to draw its own switcher. A plan is addressed on
 * its own, without a workspace in the path, so from the plan id alone the page
 * cannot say where it sits or what else is nearby.
 */
export interface PlanChangeRecord {
  id: string;
  kind: string;
  subject: string;
  label: string;
  detail: string | null;
  at: Date;
  /** The act this entry arrived with. Null for anything recorded before batches. */
  batchId: string | null;
  /** Null when the account that made the change has since been deleted. */
  by: ChangeAuthor | null;
}

/**
 * Who a change is attributed to.
 *
 * A key acts for the person who issued it, so both names matter and neither is
 * the whole answer: `루마` alone reads as somebody at a keyboard, and `claude`
 * alone hides whose permission it was working under.
 */
export interface ChangeAuthor {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** The key's name when an agent made the change, null when a person did. */
  agent: string | null;
}

/** One line on the screen the application opens on. */
export interface RecentPlan {
  id: string;
  title: string;
  updatedAt: Date;
  project: { slug: string; name: string };
  workspace: { slug: string; name: string };
  lastChange: {
    label: string;
    at: Date;
    by: Omit<ChangeAuthor, 'id'> | null;
  } | null;
}

/**
 * A whole workspace as the explorer draws it: projects, the folders in each
 * (nested through `parentId`), and the plans filed in them. Nothing in the
 * trash, and nothing under something in the trash.
 */
export interface WorkspaceNavigation {
  workspace: { id: string; slug: string; name: string; role: Role };
  projects: {
    id: string;
    slug: string;
    name: string;
    /** `parentId` is null for a folder at the project's own top level. */
    folders: { id: string; name: string; parentId: string | null }[];
    /** `folderId` is null for a plan at the project's own top level. */
    plans: {
      id: string;
      title: string;
      type: 'DIAGRAM' | 'DOCUMENT';
      updatedAt: Date;
      folderId: string | null;
    }[];
  }[];
}

/** The same tree, found from one plan, with the project that plan is in. */
export interface PlanNavigation extends WorkspaceNavigation {
  projectId: string;
}

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly collab: CollabService,
    private readonly documents: PlanDocumentsService,
    private readonly vocabulary: VocabularyService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Plans and diagram nodes in a project whose title (or a node's identifier)
   * holds `query`, for a body or a document to link to. Plans first, then
   * nodes; most recently changed plans first. The projection is read, never the
   * live document.
   */
  async findLinks(userId: string, projectId: string, query: string): Promise<LinkTarget[]> {
    await this.access.requireProject(userId, projectId, 'VIEWER');
    const hidden = await hiddenFolderIds(this.prisma, { projectId });
    const plans = await this.prisma.plan.findMany({
      where: { projectId, deletedAt: null, ...outsideFolders(hidden) },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, description: true, type: true, snapshot: true },
    });
    const needle = query.trim().toLowerCase();
    const holds = (text: string): boolean => needle === '' || text.toLowerCase().includes(needle);
    const found: LinkTarget[] = plans
      .filter((plan) => holds(plan.title))
      .slice(0, LINK_TARGETS)
      .map((plan) => ({
        planId: plan.id,
        planTitle: plan.title,
        planType: plan.type === 'DOCUMENT' ? 'document' : 'diagram',
        slug: null,
        title: plan.title,
      }));
    for (const plan of plans) {
      if (plan.type !== 'DIAGRAM') continue;
      for (const node of planDocFromSnapshot(plan.snapshot, plan).nodes) {
        if (found.length >= LINK_TARGETS) return found;
        if (holds(node.title) || node.slug.includes(needle)) {
          found.push({
            planId: plan.id,
            planTitle: plan.title,
            planType: 'diagram',
            slug: node.slug,
            title: node.title,
          });
        }
      }
    }
    return found;
  }

  async list(userId: string, projectId: string): Promise<PlanSummary[]> {
    await this.access.requireProject(userId, projectId, 'VIEWER');
    const hidden = await hiddenFolderIds(this.prisma, { projectId });
    const plans = await this.prisma.plan.findMany({
      where: { projectId, deletedAt: null, ...outsideFolders(hidden) },
      orderBy: { updatedAt: 'desc' },
      // Not the ydoc: the list reads the projection, and the CRDT is the largest
      // column in the row.
      select: {
        id: true,
        title: true,
        description: true,
        snapshot: true,
        updatedAt: true,
        folderId: true,
      },
    });

    return plans.map((plan) => {
      const doc = planDocFromSnapshot(plan.snapshot, {
        id: plan.id,
        title: plan.title,
        description: plan.description,
      });
      return {
        id: plan.id,
        title: plan.title,
        description: plan.description,
        nodeCount: doc.nodes.length,
        type: doc.type ?? 'diagram',
        updatedAt: plan.updatedAt,
        folderId: plan.folderId,
      };
    });
  }

  /**
   * What this person has been working on, across every workspace they belong
   * to. The application opens here: a plan is the thing people come back to,
   * and which workspace it happened to be filed under is rarely how they
   * remember it.
   */
  async recent(userId: string, limit: number): Promise<RecentPlan[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: { workspaceId: true },
    });
    const workspaceIds = memberships.map((membership) => membership.workspaceId);
    if (workspaceIds.length === 0) return [];

    const hidden = await hiddenFolderIds(this.prisma, {
      project: { workspaceId: { in: workspaceIds } },
    });
    const rows = await this.prisma.plan.findMany({
      where: {
        deletedAt: null,
        ...outsideFolders(hidden),
        project: { deletedAt: null, workspaceId: { in: workspaceIds } },
      },
      orderBy: { updatedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        title: true,
        updatedAt: true,
        project: {
          select: {
            slug: true,
            name: true,
            workspace: { select: { slug: true, name: true } },
          },
        },
        changes: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            label: true,
            createdAt: true,
            apiKeyId: true,
            user: { select: { name: true, avatarUrl: true } },
          },
        },
      },
    });

    const agents = await this.agentNames(rows.map((row) => row.changes[0]));

    return rows.map((row) => {
      const change = row.changes[0];
      return {
        id: row.id,
        title: row.title,
        updatedAt: row.updatedAt,
        project: { slug: row.project.slug, name: row.project.name },
        workspace: row.project.workspace,
        lastChange:
          change === undefined
            ? null
            : {
                label: change.label,
                at: change.createdAt,
                by:
                  change.user === null
                    ? null
                    : { ...change.user, agent: agents.get(change.apiKeyId ?? '') ?? null },
              },
      };
    });
  }

  /**
   * The name of every key behind these entries, by id.
   *
   * Read in one query rather than joined onto each row: a page of history is
   * usually one or two agents working, and the key is what says which.
   */
  async agentNames(
    rows: readonly ({ apiKeyId: string | null } | undefined)[],
  ): Promise<Map<string, string>> {
    const ids = [
      ...new Set(rows.map((row) => row?.apiKeyId).filter((id) => id !== null && id !== undefined)),
    ];
    if (ids.length === 0) return new Map();

    const keys = await this.prisma.apiKey.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    // A key that has since been deleted still leaves entries behind, and they
    // are still not the person's own work.
    return new Map([
      ...ids.map((id) => [id, 'an agent'] as const),
      ...keys.map((key) => [key.id, key.name] as const),
    ]);
  }

  /** The tree around one plan, for callers that know only the plan. */
  async navigation(userId: string, planId: string): Promise<PlanNavigation> {
    const access = await this.access.requirePlan(userId, planId, 'VIEWER');
    const tree = await this.workspaceNavigation(userId, access.workspaceId);
    return { ...tree, projectId: access.projectId };
  }

  async workspaceNavigation(userId: string, workspaceId: string): Promise<WorkspaceNavigation> {
    const role = await this.access.requireWorkspace(userId, workspaceId, 'VIEWER');

    const [workspace, projects, hidden] = await Promise.all([
      this.prisma.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
        select: { id: true, slug: true, name: true },
      }),
      this.prisma.project.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          slug: true,
          name: true,
          // No node counts here: the snapshot is the whole document, and
          // selecting it would load every plan in the workspace to list names.
          folders: {
            orderBy: { name: 'asc' },
            select: { id: true, name: true, parentId: true },
          },
          plans: {
            where: { deletedAt: null },
            orderBy: { updatedAt: 'desc' },
            select: { id: true, title: true, type: true, updatedAt: true, folderId: true },
          },
        },
      }),
      hiddenFolderIds(this.prisma, { project: { workspaceId } }),
    ]);

    // A folder or plan below a trashed folder is in the trash with it and
    // carries no mark of its own, so both are filtered by the same set.
    const gone = new Set(hidden);
    return {
      workspace: { ...workspace, role },
      projects: projects.map((project) => ({
        ...project,
        folders: project.folders.filter((folder) => !gone.has(folder.id)),
        plans: project.plans.filter((plan) => plan.folderId === null || !gone.has(plan.folderId)),
      })),
    };
  }

  async create(
    userId: string,
    projectId: string,
    input: CreatePlanInput,
    actor: ChangeActor = { userId },
  ): Promise<PlanDoc> {
    const project = await this.access.requireProject(userId, projectId, 'EDITOR');
    // A full workspace takes no new plans; the ones it has stay editable.
    await this.storage.requireRoom(userId, project.workspaceId, 1);
    if (input.type === 'document' && input.spec !== undefined) {
      throw new BadRequestException('A document has no nodes or lines to start with; give it text');
    }
    if (input.type !== 'document' && input.document !== undefined) {
      throw new BadRequestException('Only a document has text of its own');
    }
    if (input.folderId != null) {
      const drawer = await this.access.requireFolder(userId, input.folderId, 'EDITOR');
      if (drawer.projectId !== projectId) throw new NotFoundException('Folder not found');
    }

    const created = await this.prisma.plan.create({
      data: {
        projectId,
        folderId: input.folderId ?? null,
        title: input.title,
        description: input.description,
        type: input.type === 'document' ? 'DOCUMENT' : 'DIAGRAM',
        snapshot: emptyPlanDoc('pending', input.title),
      },
    });

    const seeded = await this.seed(created.id, input);
    await this.prisma.plan.update({
      where: { id: created.id },
      data: { snapshot: seeded, title: seeded.title, description: seeded.description },
    });

    // The plan's own first line. Creating it does not go through the document,
    // so nothing else would ever record that it began — a plan drawn by an
    // agent used to open with whatever it was edited into next.
    await this.prisma.planChange.create({
      data: {
        planId: created.id,
        userId: actor.userId,
        apiKeyId: actor.apiKeyId ?? null,
        batchId: actor.batchId ?? randomUUID(),
        kind: 'plan.created',
        subject: created.id,
        label: seeded.title,
        // Empty everywhere a person or an agent makes a plan; set only when one
        // arrives whole from a spec, so that import is not a silent first line.
        detail: seeded.nodes.length === 0 ? null : String(seeded.nodes.length),
      },
    });

    return seeded;
  }

  /**
   * Reads the live document when this instance has it open, and the stored
   * projection otherwise. Without the first case a plan being edited right now
   * would export up to one debounce interval out of date.
   */
  /**
   * The Specs a Plan says it was written from, and what was written from it.
   *
   * Both directions in one read: forward is the stored array resolved, backward
   * is the array containment the GIN index exists for. Neither costs a table.
   */
  async provenance(
    userId: string,
    planId: string,
  ): Promise<{ sources: ResolvedSource[]; sourcedBy: { id: string; title: string }[] }> {
    await this.access.requirePlan(userId, planId, 'VIEWER');

    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      select: { projectId: true, sourceSpecIds: true },
    });
    if (plan === null) throw new NotFoundException('Plan not found');

    // A plan moved into a workspace this reader is not in keeps its place in the
    // list, but not its title: citing it must not show it to them.
    const reach = (
      await this.prisma.membership.findMany({ where: { userId }, select: { workspaceId: true } })
    ).map((membership) => membership.workspaceId);

    const [rows, sourcedBy] = await Promise.all([
      plan.sourceSpecIds.length === 0
        ? Promise.resolve([])
        : this.prisma.plan.findMany({
            where: { id: { in: plan.sourceSpecIds } },
            select: {
              id: true,
              title: true,
              projectId: true,
              deletedAt: true,
              folder: { select: { name: true } },
              project: { select: { workspaceId: true } },
            },
          }),
      this.prisma.plan.findMany({
        where: {
          sourceSpecIds: { has: planId },
          deletedAt: null,
          project: { workspaceId: { in: reach } },
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, title: true },
      }),
    ]);

    const hidden = new Set(
      rows.filter((row) => !reach.includes(row.project.workspaceId)).map((row) => row.id),
    );
    const sources = resolveSources(plan.sourceSpecIds, plan.projectId, rows).map((source) =>
      hidden.has(source.id) ? { ...source, title: null, folder: null } : source,
    );
    return { sources, sourcedBy };
  }

  /** Replaces the set outright, or refuses the whole of it. */
  async setSources(userId: string, planId: string, ids: readonly string[]): Promise<string[]> {
    await this.access.requirePlan(userId, planId, 'EDITOR');

    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      select: { projectId: true },
    });
    if (plan === null) throw new NotFoundException('Plan not found');

    const wanted = normalizeSources(ids);
    if (wanted.length > 0) {
      const rows = await this.prisma.plan.findMany({
        where: { id: { in: wanted } },
        select: {
          id: true,
          title: true,
          projectId: true,
          deletedAt: true,
          folder: { select: { name: true } },
        },
      });
      const why = rejectSources(wanted, planId, plan.projectId, rows);
      // All or nothing: a batch with one bad id writes none of them, so a
      // caller never has to work out which half of its intent landed.
      if (why !== null) throw new BadRequestException(`Cannot cite: ${why}`);
    }

    await this.prisma.plan.update({
      where: { id: planId },
      data: { sourceSpecIds: wanted },
    });
    return wanted;
  }

  async read(userId: string, planId: string): Promise<PlanDoc> {
    await this.access.requirePlan(userId, planId, 'VIEWER');
    return this.current(planId);
  }

  /**
   * What the plan is at, for a caller who will write against what it just read.
   *
   * Taken from the live document when there is one and from the stored bytes
   * otherwise — never from `updatedAt`, which is written by a debounced save and
   * therefore lags the document a client is actually racing.
   */
  async revision(planId: string): Promise<string> {
    const live = this.collab.loaded(planId);
    if (live !== undefined) return planRevision(live);

    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      select: { ydoc: true },
    });
    if (plan === null) throw new NotFoundException('Plan not found');
    return planRevisionFromUpdate(plan.ydoc);
  }

  async update(
    userId: string,
    planId: string,
    input: UpdatePlanInput,
    actor: ChangeActor = { userId },
  ): Promise<PlanDoc> {
    await this.access.requirePlan(userId, planId, 'EDITOR');

    const ops: PlanOp[] = [
      {
        op: 'set_plan',
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description }),
      },
    ];
    return (await this.applyOps(userId, planId, ops, actor)).doc;
  }

  /**
   * Moves a plan to another project, which may be in another workspace.
   *
   * Taking it out of a workspace removes it from everyone there, so that end
   * needs an admin; putting it into one is an ordinary act of authorship, so
   * that end needs an editor. A share link is dropped when the plan crosses a
   * workspace boundary: it was handed out on the understanding of who could
   * reach the plan, and that has just changed.
   */
  async move(
    userId: string,
    planId: string,
    projectId: string,
    folderId: string | null = null,
  ): Promise<{ ok: true }> {
    const from = await this.access.requirePlan(userId, planId, 'ADMIN');
    const to = await this.access.requireProject(userId, projectId, 'EDITOR');

    // A folder belongs to one project, so being told both is being told the
    // same thing twice -- and disagreeing about it would file the plan
    // somewhere it cannot be seen.
    if (folderId !== null) {
      const drawer = await this.access.requireFolder(userId, folderId, 'EDITOR');
      if (drawer.projectId !== projectId) {
        throw new NotFoundException('Folder not found');
      }
    }

    const crossesWorkspace = from.workspaceId !== to.workspaceId;
    await this.prisma.$transaction([
      this.prisma.plan.update({ where: { id: planId }, data: { projectId, folderId } }),
      ...(crossesWorkspace ? [this.prisma.planShare.deleteMany({ where: { planId } })] : []),
    ]);
    return { ok: true };
  }

  /** The plan's history, newest first. */
  async changes(userId: string, planId: string, limit: number): Promise<PlanChangeRecord[]> {
    await this.access.requirePlan(userId, planId, 'VIEWER');
    const rows = await this.prisma.planChange.findMany({
      where: { planId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        kind: true,
        subject: true,
        label: true,
        detail: true,
        apiKeyId: true,
        batchId: true,
        createdAt: true,
        user: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    const agents = await this.agentNames(rows);

    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      subject: row.subject,
      label: row.label,
      detail: row.detail,
      at: row.createdAt,
      batchId: row.batchId,
      by: row.user === null ? null : { ...row.user, agent: agents.get(row.apiKeyId ?? '') ?? null },
    }));
  }

  /** To the trash. Destroying it is a separate, deliberate act from there. */
  async remove(userId: string, planId: string): Promise<{ ok: true }> {
    await this.access.requirePlan(userId, planId, 'ADMIN');
    await this.prisma.plan.update({
      where: { id: planId },
      data: { deletedAt: new Date(), deletedById: userId },
    });
    return { ok: true };
  }

  async applyOps(
    userId: string,
    planId: string,
    ops: readonly PlanOp[],
    actor: ChangeActor = { userId },
    expectedRevision?: string,
  ): Promise<{ doc: PlanDoc; revision: string }> {
    await this.access.requirePlan(userId, planId, 'EDITOR');

    // Both writes below are one act, so they carry one batch: placing what was
    // just added is the tail of the same call, not a second thing that
    // happened, and the history should not report it as one.
    const batched: ChangeActor = { ...actor, batchId: actor.batchId ?? randomUUID() };
    // What the plan was before an agent's batch, so a person can take it back.
    let before: PlanDoc | null = null;

    const result = await this.refusingStale(() =>
      this.collab.session(planId, batched, async (write) => {
        const applied = await write((document) => {
          // Compared here and nowhere else. Read the revision before opening the
          // document and the check races the very thing it guards: the plan can
          // move between the comparison and the write. Inside the transaction the
          // two are one act, and a batch that loses writes nothing at all.
          if (expectedRevision !== undefined) {
            const current = planRevision(document);
            if (current !== expectedRevision)
              throw new StaleRevisionError(expectedRevision, current);
          }
          if (actor.apiKeyId != null) before = readPlanDoc(document).doc;
          applyOpsToDoc(document, ops, ORIGIN_AGENT);
          return this.documents.project(planId, document).doc;
        });

        // Agents declare structure and never coordinates, so everything they add
        // arrives unplaced. Placing it here is what keeps that promise: without it a
        // batch of new nodes piles up on the origin until somebody presses Arrange.
        // No revision check on this one: placing what was just added is the tail
        // of the same act, on the same open document.
        let doc = applied;
        if (applied.nodes.some((node) => node.position === null)) {
          const { positions, sizes, labels } = await layoutPlan(applied, { scope: 'unpinned' });
          doc = await write((document) => {
            commitLayout(document, positions, ORIGIN_LAYOUT, sizes, labels);
            return this.documents.project(planId, document).doc;
          });
        }
        return { doc, revision: await write((document) => planRevision(document)) };
      }),
    );

    if (before !== null) await recordVersion(this.prisma, planId, before, 'before-agent', actor);
    return result;
  }

  /**
   * Writes `target` back over the plan. The operations are worked out against
   * the plan as it stands inside the write, so nothing a collaborator adds just
   * before survives the restore unrecorded; what was replaced is returned, to be
   * kept as a version.
   */
  async restoreTo(
    userId: string,
    planId: string,
    target: PlanDoc,
  ): Promise<{ before: PlanDoc; after: PlanDoc }> {
    await this.access.requirePlan(userId, planId, 'EDITOR');
    let before: PlanDoc | null = null;
    const after = await this.collab.withDocument(
      planId,
      (document) => {
        const current = readPlanDoc(document).doc;
        before = current;
        applyOpsToDoc(document, restoreOps(current, target), ORIGIN_AGENT);
        return this.documents.project(planId, document).doc;
      },
      { userId, batchId: randomUUID() },
    );
    if (before === null) throw new NotFoundException('Plan not found');
    return { before, after };
  }

  async layout(
    userId: string,
    planId: string,
    input: LayoutInput,
    actor: ChangeActor = { userId },
  ): Promise<PlanDoc> {
    await this.access.requirePlan(userId, planId, 'EDITOR');

    const doc = await this.current(planId);
    if (isDocumentPlan(doc)) throw new BadRequestException('A document has nothing to arrange');
    if (actor.apiKeyId != null)
      await recordVersion(this.prisma, planId, doc, 'before-agent', actor);
    const { positions, sizes, labels } = await layoutPlan(doc, {
      direction: input.direction,
      scope: input.scope,
    });

    return this.collab.withDocument(
      planId,
      (document) => {
        commitLayout(document, positions, ORIGIN_AGENT, sizes, labels);
        return this.documents.project(planId, document).doc;
      },
      actor,
    );
  }

  async exportBundle(userId: string, planId: string): Promise<ExportBundle> {
    await this.access.requirePlan(userId, planId, 'VIEWER');
    return exportPlan(await this.current(planId), {
      vocabulary: await this.vocabulary.ofPlan(planId),
    });
  }

  async exportZip(userId: string, planId: string): Promise<{ doc: PlanDoc; zip: Uint8Array }> {
    await this.access.requirePlan(userId, planId, 'VIEWER');
    const doc = await this.current(planId);
    const vocabulary = await this.vocabulary.ofPlan(planId);
    const planRows = await this.chartPlanRows(userId, doc);
    return {
      doc,
      zip: await exportPlanToZip(doc, {
        vocabulary,
        chartImages: true,
        planRows: (source) => planRows.get(sourceKey(source)) ?? null,
      }),
    };
  }

  /**
   * The counts every chart in a plan draws from another plan, read now for an
   * export (which has no browser to read them later). Only plans this person
   * may see are read; a chart over any other plan is left as its fence.
   */
  private async chartPlanRows(userId: string, doc: PlanDoc): Promise<Map<string, Row[]>> {
    const texts = [doc.document ?? '', ...doc.nodes.map((node) => node.body)];
    const sources = new Map<string, PlanSource>();
    for (const text of texts) {
      for (const fence of chartFences(text)) {
        const parsed = parseChart(fence.source);
        if (parsed.ok && !Array.isArray(parsed.spec.data) && 'plan' in parsed.spec.data) {
          sources.set(sourceKey(parsed.spec.data), parsed.spec.data);
        }
      }
    }
    const rows = new Map<string, Row[]>();
    for (const [key, source] of sources) {
      try {
        await this.access.requirePlan(userId, source.plan, 'VIEWER');
        const [other, words] = await Promise.all([
          this.current(source.plan),
          this.vocabulary.ofPlan(source.plan),
        ]);
        const list =
          source.by === 'status' ? words.statuses : source.by === 'kind' ? words.kinds : [];
        const names = new Map(list.map((one) => [one.id, one.name]));
        const parent = new Map<string, string>();
        for (const edge of other.edges)
          if (edge.kind === 'contains') parent.set(edge.to, edge.from);
        rows.set(
          key,
          planCounts(
            other.nodes.map((node) => ({ ...node, parent: parent.get(node.slug) ?? null })),
            source,
            [...names.keys()],
            (id) => names.get(id) ?? id,
          ),
        );
      } catch {
        // Gone, or not theirs to read: the chart stays a fence in the export.
      }
    }
    return rows;
  }

  async share(userId: string, planId: string, input: ShareInput) {
    await this.access.requirePlan(userId, planId, 'EDITOR');

    // Stored as issued rather than hashed: unlike a session token this one has
    // to be shown again whenever someone reopens the share dialog, and it grants
    // read-only access to a plan its holder was deliberately given.
    const token = randomToken(18);
    await this.prisma.planShare.upsert({
      where: { planId },
      create: {
        planId,
        token,
        ...(input.expiresInDays !== undefined && {
          expiresAt: new Date(Date.now() + input.expiresInDays * 86_400_000),
        }),
      },
      update: {
        token,
        expiresAt:
          input.expiresInDays === undefined
            ? null
            : new Date(Date.now() + input.expiresInDays * 86_400_000),
      },
    });

    return { token };
  }

  async unshare(userId: string, planId: string) {
    // `includeTrashed`, because this is the one act that still has to work on a
    // plan in the trash. Trashing does not drop the share -- the trash is
    // reversible and a new token would not be the link people already have --
    // so a trashed plan goes on serving its link while every route that could
    // turn it off reports the plan as missing.
    await this.access.requirePlan(userId, planId, 'EDITOR', { includeTrashed: true });
    await this.prisma.planShare.deleteMany({ where: { planId } });
    return { ok: true };
  }

  /** Read-only access for anyone holding the link. No session required. */
  async readShared(token: string): Promise<PlanDoc> {
    const share = await this.prisma.planShare.findUnique({ where: { token } });
    if (share === null) throw new NotFoundException('That link is not valid');
    if (share.expiresAt !== null && share.expiresAt.getTime() < Date.now()) {
      throw new NotFoundException('That link has expired');
    }
    return this.current(share.planId);
  }

  /**
   * Turns a lost race into an answer a client can act on without asking again.
   *
   * The refusal names what the plan is at now, so the retry is read, reconcile,
   * resubmit — rather than read, guess, lose again. A conflict rather than a
   * validation failure, because nothing about the batch was wrong.
   */
  private async refusingStale<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof StaleRevisionError) {
        throw new ConflictException(
          `stale_revision: the plan is at ${error.current}, not ${error.expected}. ` +
            'Nothing was applied. Read it again and resubmit against the revision it is at now.',
        );
      }
      throw error;
    }
  }

  async current(planId: string): Promise<PlanDoc> {
    const live = this.collab.loaded(planId);
    if (live !== undefined) return this.documents.project(planId, live).doc;

    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (plan === null) throw new NotFoundException('Plan not found');

    // Repaired rather than replaced when it does not parse: one bad node used
    // to make the whole plan read as empty.
    const doc = planDocFromSnapshot(plan.snapshot, {
      id: plan.id,
      title: plan.title,
      description: plan.description,
    });
    return { ...doc, id: plan.id, updatedAt: plan.updatedAt.toISOString() };
  }

  /** Builds the first version of a plan, laying out anything the caller left unplaced. */
  private async seed(planId: string, input: CreatePlanInput): Promise<PlanDoc> {
    const base: PlanDoc = {
      ...emptyPlanDoc(planId, input.title),
      description: input.description,
      updatedAt: new Date().toISOString(),
      ...(input.type === 'document' && { type: 'document', document: input.document ?? '' }),
    };
    if (input.spec === undefined) return base;

    const withStructure = this.fromSpec(base, input.spec);
    const { positions, sizes, labels } = await layoutPlan(withStructure, { scope: 'unpinned' });

    return {
      ...withStructure,
      nodes: withStructure.nodes.map((node) => ({
        ...node,
        ...(positions.get(node.slug) !== undefined && {
          position: positions.get(node.slug) ?? null,
        }),
        ...(sizes.get(node.slug) !== undefined && { size: sizes.get(node.slug) ?? null }),
      })),
      edges: withStructure.edges.map((edge) => ({
        ...edge,
        ...(labels.get(edge.id) !== undefined && { labelPosition: labels.get(edge.id) ?? null }),
      })),
    };
  }

  private fromSpec(base: PlanDoc, spec: PlanSpec): PlanDoc {
    const ops: PlanOp[] = [
      ...spec.nodes.map((node) => ({ op: 'upsert_node' as const, node })),
      ...spec.edges
        .map((edge) => planEdgeInputSchema.parse(edge))
        .map((edge) => ({ op: 'upsert_edge' as const, edge: normalizeEdge(edge) })),
    ];
    const withMeta = { ...base, title: spec.title, description: spec.description };
    return ops.length === 0 ? withMeta : applyPlanOps(withMeta, ops);
  }
}

/** A plan-sourced chart's identity: the same counts are read once per export. */
function sourceKey(source: PlanSource): string {
  return `${source.plan}|${source.by}|${source.within ?? ''}`;
}

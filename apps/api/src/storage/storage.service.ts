import { Inject, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

import { fitsQuota } from '../attachments/storage.js';
import { PrismaService } from '../common/prisma.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { effectiveLimit } from './limits.js';

/** Bytes one workspace takes, split the way the Storage page shows it. */
export interface WorkspaceUsage {
  readonly id: string;
  readonly name: string;
  /** The plans themselves: their Yjs state and their stored projection. */
  readonly plans: number;
  /** Their saved versions and change log. */
  readonly history: number;
  /** Files put into them. */
  readonly files: number;
}

export interface StorageUsage {
  readonly used: number;
  readonly limit: number;
  readonly tier: { readonly id: string; readonly name: string } | null;
  readonly workspaces: WorkspaceUsage[];
}

interface Row {
  userId: string;
  id: string;
  name: string;
  plans: bigint;
  history: bigint;
  files: bigint;
}

/**
 * Who pays for what is stored, and whether there is room for more.
 *
 * Everything in a workspace counts against its owner, whoever made it: the
 * plans, their history and their files. A workspace with several owners counts
 * against the one who has owned it longest, so nothing is counted twice.
 */
@Injectable()
export class StorageService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async usage(userId: string): Promise<StorageUsage> {
    const [rows, user, defaultTier] = await Promise.all([
      this.measure(userId),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          storageLimitBytes: true,
          storageTier: { select: { id: true, name: true, limitBytes: true } },
        },
      }),
      this.defaultTier(),
    ]);
    if (user === null) throw new NotFoundException('No such account');
    const tier = user.storageTier ?? defaultTier;
    const workspaces = rows.map(({ id, name, plans, history, files }) => ({
      id,
      name,
      plans: Number(plans),
      history: Number(history),
      files: Number(files),
    }));
    return {
      used: workspaces.reduce((sum, w) => sum + w.plans + w.history + w.files, 0),
      limit: effectiveLimit({
        override: user.storageLimitBytes,
        tier: user.storageTier?.limitBytes ?? null,
        defaultTier: defaultTier?.limitBytes ?? null,
        fallback: this.config.uploads.defaultLimitBytes,
      }),
      tier: tier === null ? null : { id: tier.id, name: tier.name },
      workspaces,
    };
  }

  /** Every account's use, for the admin list, in one query. */
  async usedByAccount(): Promise<Map<string, number>> {
    const used = new Map<string, number>();
    for (const row of await this.measure(null)) {
      const bytes = Number(row.plans) + Number(row.history) + Number(row.files);
      used.set(row.userId, (used.get(row.userId) ?? 0) + bytes);
    }
    return used;
  }

  defaultTier() {
    return this.prisma.storageTier.findFirst({
      where: { isDefault: true },
      select: { id: true, name: true, limitBytes: true },
    });
  }

  /** The account a workspace's storage counts against: its longest-standing owner. */
  async billingOwner(workspaceId: string): Promise<string | null> {
    const owner = await this.prisma.membership.findFirst({
      where: { workspaceId, role: 'OWNER' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { userId: true },
    });
    return owner?.userId ?? null;
  }

  /**
   * Refuses `incoming` more bytes in a workspace when they would pass its
   * owner's limit, and says whose limit it is.
   */
  async requireRoom(
    actorId: string,
    workspaceId: string,
    incoming: number,
  ): Promise<{ owner: string; usage: StorageUsage }> {
    const owner = await this.billingOwner(workspaceId);
    // A workspace without an owner bills to nobody; whoever acts in it pays.
    const payer = owner ?? actorId;
    const usage = await this.usage(payer);
    if (!fitsQuota(usage.used, incoming, usage.limit)) throw overQuota(usage, payer === actorId);
    return { owner: payer, usage };
  }

  /** One row per workspace billed to `userId`, or to anyone when null. Trash included. */
  private measure(userId: string | null): Promise<Row[]> {
    const who = userId === null ? Prisma.empty : Prisma.sql`WHERE b."userId" = ${userId}`;
    return this.prisma.$queryRaw<Row[]>`
      WITH billed AS (
        SELECT DISTINCT ON (m."workspaceId") m."workspaceId", m."userId"
        FROM "Membership" m
        WHERE m."role" = 'OWNER'
        ORDER BY m."workspaceId", m."createdAt", m."id"
      ), plans AS (
        SELECT p."id", pr."workspaceId",
               COALESCE(pg_column_size(p."ydoc"), 0) + pg_column_size(p."snapshot") AS bytes
        FROM "Plan" p JOIN "Project" pr ON pr."id" = p."projectId"
      )
      SELECT b."userId", w."id", w."name",
        COALESCE((SELECT SUM(bytes) FROM plans WHERE plans."workspaceId" = w."id"), 0)::bigint AS plans,
        (COALESCE((SELECT SUM(pg_column_size(v."doc")) FROM "PlanVersion" v
                   JOIN plans ON plans."id" = v."planId" WHERE plans."workspaceId" = w."id"), 0)
         + COALESCE((SELECT SUM(pg_column_size(c.*)) FROM "PlanChange" c
                   JOIN plans ON plans."id" = c."planId" WHERE plans."workspaceId" = w."id"), 0))::bigint AS history,
        COALESCE((SELECT SUM(a."size") FROM "Attachment" a
                  JOIN plans ON plans."id" = a."planId" WHERE plans."workspaceId" = w."id"), 0)::bigint AS files
      FROM billed b JOIN "Workspace" w ON w."id" = b."workspaceId"
      ${who}
      ORDER BY w."name"`;
  }
}

export function overQuota(usage: StorageUsage, own: boolean): PayloadTooLargeException {
  return new PayloadTooLargeException({
    message: own
      ? 'That would pass your storage limit'
      : "That would pass the storage limit of this workspace's owner",
    // `quota` is the caller's own limit, `owner-quota` someone else's.
    reason: own ? 'quota' : 'owner-quota',
    used: usage.used,
    limit: usage.limit,
  });
}

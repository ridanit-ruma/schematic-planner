import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { createWriteStream } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

import { randomToken } from '../common/crypto.js';
import { PrismaService } from '../common/prisma.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { overQuota, StorageService } from '../storage/storage.service.js';
import { AccessService } from '../workspaces/access.service.js';
import { mimeOf, safeName, servedInline } from './storage.js';

/** What the client is told about one stored file. */
export interface AttachmentView {
  readonly token: string;
  readonly url: string;
  readonly name: string;
  readonly mime: string;
  readonly size: number;
  readonly image: boolean;
}

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Files put into plans. The bytes are on disk under their token, the row says
 * what they are and who put them there. They count against the owner of the
 * workspace they are in (see StorageService).
 */
@Injectable()
export class AttachmentsService {
  private readonly dir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly storage: StorageService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    this.dir = resolve(config.uploads.dir, 'attachments');
  }

  /**
   * Streams the request body to disk, refusing it while it is still arriving
   * once it passes the per-file size or what is left of the workspace owner's limit, so
   * nothing over the limit is ever held whole.
   */
  async upload(
    userId: string,
    planId: string,
    rawName: string,
    body: Readable,
    declaredLength: number | null,
  ): Promise<AttachmentView> {
    await this.access.requirePlan(userId, planId, 'EDITOR');
    const name = safeName(rawName);
    const max = this.config.uploads.attachmentMaxBytes;

    const workspaceId = await this.workspaceOf(planId);
    if (declaredLength !== null && declaredLength > max) throw tooLarge(max);
    const { owner, usage: before } = await this.storage.requireRoom(
      userId,
      workspaceId,
      declaredLength ?? 1,
    );
    const own = owner === userId;
    const room = Math.min(max, before.limit - before.used);

    await mkdir(this.dir, { recursive: true });
    const token = randomToken(24);
    const path = join(this.dir, token);
    const partial = `${path}.part`;

    let size = 0;
    const counter = new Transform({
      transform: (chunk: Buffer, _encoding, done) => {
        size += chunk.length;
        if (size > room) {
          done(size > max ? tooLarge(max) : overQuota(before, own));
          return;
        }
        done(null, chunk);
      },
    });

    try {
      await pipeline(body, counter, createWriteStream(partial));
      if (size === 0) throw new BadRequestException('No file was sent');
      await rename(partial, path);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }

    const mime = mimeOf(await head(path), name);
    await this.prisma.attachment.create({
      data: { token, planId, uploaderId: userId, name, mime, size },
    });

    // Two uploads at once can each fit alone and not together. Checked again
    // with both counted; whichever finds the total over gives its file back.
    const after = await this.storage.usage(owner);
    if (after.used > after.limit) {
      await this.discard(token);
      throw overQuota(after, own);
    }

    return view({ token, name, mime, size });
  }

  /** What the account uses, and the files in the workspaces it pays for. */
  async list(userId: string) {
    const usage = await this.storage.usage(userId);
    const rows = await this.prisma.attachment.findMany({
      where: { plan: { project: { workspaceId: { in: usage.workspaces.map((w) => w.id) } } } },
      orderBy: { createdAt: 'desc' },
      include: { plan: { select: { id: true, title: true, deletedAt: true } } },
    });
    return {
      ...usage,
      files: rows.map((row) => ({
        ...view(row),
        planId: row.plan.id,
        planTitle: row.plan.title,
        planTrashed: row.plan.deletedAt !== null,
        createdAt: row.createdAt,
      })),
    };
  }

  /** Whoever uploaded a file, or the account it counts against, can take it back. */
  async remove(userId: string, token: string): Promise<{ ok: true }> {
    const row = await this.prisma.attachment.findUnique({ where: { token } });
    if (row === null) throw new NotFoundException('No such file');
    if (
      row.uploaderId !== userId &&
      (await this.storage.billingOwner(await this.workspaceOf(row.planId))) !== userId
    )
      throw new ForbiddenException(
        "Only whoever uploaded it or the workspace's owner can delete it",
      );
    await this.discard(token);
    return { ok: true };
  }

  /** A stored file and what it is, or null. The token is checked rather than trusted. */
  async load(token: string): Promise<{ path: string; name: string; mime: string } | null> {
    if (!TOKEN.test(token)) return null;
    const row = await this.prisma.attachment.findUnique({ where: { token } });
    if (row === null) return null;
    return { path: join(this.dir, token), name: row.name, mime: row.mime };
  }

  /**
   * Removes files whose row is gone. A plan, a project, an emptied trash and a
   * deleted workspace all take their attachment rows with them by cascade; one
   * sweep afterwards frees the disk for every one of those paths.
   *
   * Only files older than an hour, so an upload between writing its file and
   * writing its row is never taken for an orphan.
   *
   * shortcut: lists the whole directory; move to a queue of deleted tokens if it
   * ever holds enough files for that to be slow.
   */
  async sweep(): Promise<number> {
    const names = await readdir(this.dir).catch(() => [] as string[]);
    const cutoff = Date.now() - 60 * 60_000;
    const candidates: string[] = [];
    for (const name of names) {
      const info = await stat(join(this.dir, name)).catch(() => null);
      if (info !== null && info.mtimeMs < cutoff) candidates.push(name);
    }
    if (candidates.length === 0) return 0;
    const kept = new Set(
      (
        await this.prisma.attachment.findMany({
          where: { token: { in: candidates.map((name) => name.replace(/\.part$/, '')) } },
          select: { token: true },
        })
      ).map((row) => row.token),
    );
    const orphans = candidates.filter((name) => !kept.has(name));
    await Promise.all(orphans.map((name) => rm(join(this.dir, name), { force: true })));
    return orphans.length;
  }

  private async workspaceOf(planId: string): Promise<string> {
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      select: { project: { select: { workspaceId: true } } },
    });
    if (plan === null) throw new NotFoundException('Plan not found');
    return plan.project.workspaceId;
  }

  private async discard(token: string): Promise<void> {
    await this.prisma.attachment.delete({ where: { token } });
    await rm(join(this.dir, token), { force: true });
  }
}

function view(row: { token: string; name: string; mime: string; size: number }): AttachmentView {
  return {
    token: row.token,
    url: `/api/files/${row.token}/${encodeURIComponent(row.name)}`,
    name: row.name,
    mime: row.mime,
    size: row.size,
    image: servedInline(row.mime),
  };
}

function tooLarge(max: number): PayloadTooLargeException {
  return new PayloadTooLargeException({ message: 'That file is too large', reason: 'file', max });
}

async function head(path: string): Promise<Buffer> {
  const file = await open(path);
  try {
    const buffer = Buffer.alloc(16);
    const { bytesRead } = await file.read(buffer, 0, 16, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

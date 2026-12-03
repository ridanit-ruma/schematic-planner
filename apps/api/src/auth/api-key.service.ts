import { Injectable } from '@nestjs/common';

import { hashToken } from '../common/crypto.js';
import { PrismaService } from '../common/prisma.service.js';

export interface McpIdentity {
  readonly userId: string;
  /** Whose key it is. A key acts as its owner, so this is the name shown. */
  readonly name: string;
  readonly keyId: string;
  /**
   * Set only on a key issued under the older model, which was tied to one
   * workspace. Null means the key acts as its owner everywhere they are a
   * member, which is what every key issued now does.
   */
  readonly workspaceId: string | null;
}

const LAST_USED_RESOLUTION_MS = 5 * 60_000;

@Injectable()
export class ApiKeyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves a Bearer credential, or null if it is unknown, revoked, or its
   * owner is suspended.
   *
   * The owner's standing is asked about here because this is the whole of the
   * gate: `/mcp` is a public route that calls this itself rather than passing
   * through `JwtAuthGuard`. A key is left alive rather than revoked when an
   * account is suspended, so that letting somebody back in restores what they
   * had instead of making them re-issue every key they hold.
   */
  async resolve(secret: string): Promise<McpIdentity | null> {
    const key = await this.prisma.apiKey.findUnique({
      where: { hash: hashToken(secret) },
      include: { user: { select: { name: true, suspendedAt: true } } },
    });
    if (key === null || key.revokedAt !== null) return null;
    if (key.user.suspendedAt !== null) return null;

    // A write on every call is a write on every tool an agent runs. The settings
    // page shows when a key was last used, which a few minutes do not change.
    const now = new Date();
    if (
      key.lastUsedAt == null ||
      now.getTime() - key.lastUsedAt.getTime() > LAST_USED_RESOLUTION_MS
    ) {
      await this.prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: now } });
    }

    return {
      userId: key.userId,
      name: key.user.name,
      keyId: key.id,
      workspaceId: key.workspaceId,
    };
  }
}

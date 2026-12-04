import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import type { CollabService } from '../collab/collab.service.js';
import type { PrismaService } from '../common/prisma.service.js';
import type { AppConfig } from '../config/env.js';
import type { StorageService } from '../storage/storage.service.js';
import { AdminService } from './admin.service.js';

function setup(tiers: { id: string; name: string; isDefault: boolean }[]) {
  const storageTier = {
    findUnique: vi.fn(
      async ({ where }: { where: { id: string } }) =>
        tiers.find((tier) => tier.id === where.id) ?? null,
    ),
    findFirst: vi.fn(
      async ({ where }: { where: { name: string; id?: { not: string } } }) =>
        tiers.find((tier) => tier.name === where.name && tier.id !== where.id?.not) ?? null,
    ),
    delete: vi.fn(async () => ({})),
    update: vi.fn(async () => ({})),
    updateMany: vi.fn(async () => ({})),
  };
  const prisma = {
    storageTier,
    $transaction: vi.fn(async (steps: unknown[]) => steps),
  } as unknown as PrismaService;
  const admin = new AdminService(
    prisma,
    {} as CollabService,
    {} as StorageService,
    {} as AppConfig,
  );
  return { admin, storageTier };
}

const tiers = [
  { id: 'free', name: 'Free', isDefault: true },
  { id: 'pro', name: 'Pro', isDefault: false },
];

describe('storage tiers', () => {
  it('refuses to delete the default tier', async () => {
    const { admin, storageTier } = setup(tiers);
    await expect(admin.deleteTier('free')).rejects.toBeInstanceOf(BadRequestException);
    expect(storageTier.delete).not.toHaveBeenCalled();
  });

  it('deletes any other tier', async () => {
    const { admin, storageTier } = setup(tiers);
    await admin.deleteTier('pro');
    expect(storageTier.delete).toHaveBeenCalledWith({ where: { id: 'pro' } });
  });

  it('refuses to leave the instance with no default', async () => {
    const { admin } = setup(tiers);
    await expect(admin.updateTier('free', { isDefault: false })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('unmarks the old default when another becomes the default', async () => {
    const { admin, storageTier } = setup(tiers);
    await admin.updateTier('pro', { isDefault: true });
    expect(storageTier.updateMany).toHaveBeenCalledWith({ data: { isDefault: false } });
    expect(storageTier.update).toHaveBeenCalledWith({
      where: { id: 'pro' },
      data: { isDefault: true },
    });
  });

  it('refuses a name another tier has', async () => {
    const { admin } = setup(tiers);
    await expect(admin.updateTier('pro', { name: 'Free' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

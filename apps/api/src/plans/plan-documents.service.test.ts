import { describe, expect, it, vi } from 'vitest';
import { initializePlan } from '@schematic/ydoc';
import { emptyPlanDoc } from '@schematic/schema';
import * as Y from 'yjs';

import type { PrismaService } from '../common/prisma.service.js';
import { PlanDocumentsService } from './plan-documents.service.js';

function setup() {
  const update = vi.fn().mockResolvedValue({});
  const prisma = {
    plan: { update },
    planChange: { createMany: vi.fn().mockResolvedValue({}) },
  } as unknown as PrismaService;
  const service = new PlanDocumentsService(prisma);
  const document = new Y.Doc();
  initializePlan(document, {
    ...emptyPlanDoc('p1', 'Plan'),
    nodes: [
      {
        slug: 'a',
        title: 'A',
        kind: 'task',
        status: 'todo',
        body: '',
        tags: [],
        position: null,
        size: null,
        meta: {},
        pinned: false,
      },
    ],
  } as never);
  return { service, document, update };
}

describe('storing a plan', () => {
  it('writes once when nothing changed between two stores', async () => {
    const { service, document, update } = setup();
    await service.persist('p1', document);
    await service.persist('p1', document);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('still writes a change that only deletes', async () => {
    const { service, document, update } = setup();
    await service.persist('p1', document);
    document.getMap('nodes').delete('a');
    await service.persist('p1', document);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('writes again once the plan has been forgotten and reloaded', async () => {
    const { service, document, update } = setup();
    await service.persist('p1', document);
    service.forget('p1');
    await service.persist('p1', document);
    expect(update).toHaveBeenCalledTimes(2);
  });
});

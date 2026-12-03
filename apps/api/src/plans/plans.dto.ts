import { DOCUMENT_MAX, planOpsSchema, planSpecSchema, planTypes } from '@schematic/schema';
import { z } from 'zod';

export const createPlanSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).default(''),
  /** Which drawer of the project to file it in. Omitted, the top level. */
  folderId: z.string().min(1).nullish(),
  /** Optional initial structure, as an agent would submit it. A diagram's only. */
  spec: planSpecSchema.optional(),
  /** A diagram of nodes and lines, or a document of Markdown. Fixed once made. */
  type: z.enum(planTypes).default('diagram'),
  /** A document's opening text. A document's only. */
  document: z.string().max(DOCUMENT_MAX).optional(),
});
export type CreatePlanInput = z.infer<typeof createPlanSchema> & {
  /** Plans this one is written from. Validated against the project, not the folder. */
  sourceSpecIds?: readonly string[];
};

export const updatePlanSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
});

export const movePlanSchema = z.object({
  /** Where it should live. May be a project in another workspace. */
  projectId: z.string().min(1),
  /**
   * Which drawer of that project, or null for its top level. Left out
   * altogether, a plan moving to another project lands at the top level,
   * because the folder it was in does not exist over there.
   */
  folderId: z.string().min(1).nullish(),
});
export type MovePlanInput = z.infer<typeof movePlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

export const applyOpsSchema = z.object({
  ops: planOpsSchema,
  /** What the caller read before writing. Given, a batch that lost the race applies nothing. */
  expectedRevision: z.string().max(4000).optional(),
});
export type ApplyOpsInput = z.infer<typeof applyOpsSchema>;

export const layoutSchema = z.object({
  direction: z.enum(['RIGHT', 'DOWN']).default('RIGHT'),
  scope: z.enum(['all', 'unpinned']).default('unpinned'),
});
export type LayoutInput = z.infer<typeof layoutSchema>;

export const shareSchema = z.object({
  expiresInDays: z.coerce.number().int().min(1).max(365).optional(),
});
export type ShareInput = z.infer<typeof shareSchema>;

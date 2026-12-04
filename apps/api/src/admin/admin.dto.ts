import { z } from 'zod';

export const createInviteSchema = z.object({
  /** What it is for, in the issuer's own words. Shown only to the issuer. */
  label: z.string().max(120).default(''),
  /** How many accounts it may make. Null is no limit. */
  maxUses: z.coerce.number().int().min(1).max(1000).nullable().default(1),
  /** How long it lasts, in days. Null is forever. */
  expiresInDays: z.coerce.number().int().min(1).max(365).nullable().default(14),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const updateAccountSchema = z.object({
  instanceRole: z.enum(['OWNER', 'MEMBER']).optional(),
  suspended: z.boolean().optional(),
  /** An override of the tier's limit, in bytes; null returns the account to its tier. */
  storageLimitBytes: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  /** Which tier the account is in; null puts it in the default tier. */
  storageTierId: z.string().min(1).nullable().optional(),
});
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

export const tierSchema = z.object({
  name: z.string().trim().min(1).max(60),
  limitBytes: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  isDefault: z.boolean().optional(),
});
export type TierInput = z.infer<typeof tierSchema>;
export const updateTierSchema = tierSchema.partial();
export type UpdateTierInput = z.infer<typeof updateTierSchema>;

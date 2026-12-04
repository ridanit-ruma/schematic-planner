/**
 * What an account may hold: its own override, else its tier, else the default
 * tier, else the instance's configured default (only before any tier exists).
 */
export function effectiveLimit(input: {
  override: bigint | null;
  tier: bigint | null;
  defaultTier: bigint | null;
  fallback: number;
}): number {
  const chosen = input.override ?? input.tier ?? input.defaultTier;
  return chosen === null ? input.fallback : Number(chosen);
}

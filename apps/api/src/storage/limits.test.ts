import { describe, expect, it } from 'vitest';

import { effectiveLimit } from './limits.js';

describe('an account’s storage limit', () => {
  const base = { override: null, tier: null, defaultTier: null, fallback: 500 };

  it('is its own override when it has one, even zero', () => {
    expect(effectiveLimit({ ...base, override: 0n, tier: 10n, defaultTier: 20n })).toBe(0);
  });

  it('is its tier’s when it has no override', () => {
    expect(effectiveLimit({ ...base, tier: 10n, defaultTier: 20n })).toBe(10);
  });

  it('is the default tier’s when it has no tier', () => {
    expect(effectiveLimit({ ...base, defaultTier: 20n })).toBe(20);
  });

  it('is the configured default when there are no tiers at all', () => {
    expect(effectiveLimit(base)).toBe(500);
  });
});

import { describe, expect, it } from 'vitest';

import { sameItems } from './same-items';

describe('sameItems', () => {
  it('compares item by item, by identity', () => {
    const part = { slug: 'a' };
    expect(sameItems([1, part, undefined], [1, part, undefined])).toBe(true);
    expect(sameItems([1, part], [1, { slug: 'a' }])).toBe(false);
    expect(sameItems([1, 2], [1, 2, 3])).toBe(false);
    expect(sameItems([Number.NaN], [Number.NaN])).toBe(true);
  });
});

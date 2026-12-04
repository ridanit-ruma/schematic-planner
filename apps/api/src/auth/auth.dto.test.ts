import { describe, expect, it } from 'vitest';

import { registerSchema } from './auth.dto.js';

describe('registerSchema', () => {
  it('takes a password of 8 to 20 characters', () => {
    const takes = (length: number): boolean =>
      registerSchema.safeParse({ email: 'a@example.com', name: 'A', password: 'x'.repeat(length) })
        .success;
    expect([7, 8, 20, 21].map(takes)).toEqual([false, true, true, false]);
  });
});

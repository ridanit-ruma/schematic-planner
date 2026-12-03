import { describe, expect, it } from 'vitest';

import { initialLock } from './canvas-lock';

describe('whether the canvas starts locked', () => {
  it('starts locked on a touch screen nobody has chosen for', () => {
    expect(initialLock(null, true)).toBe(true);
    expect(initialLock(null, false)).toBe(false);
  });

  it('keeps what was last chosen, whatever the screen', () => {
    expect(initialLock('0', true)).toBe(false);
    expect(initialLock('1', false)).toBe(true);
  });
});

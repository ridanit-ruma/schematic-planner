import { describe, expect, it } from 'vitest';

import { formatBytes, formatWhen } from './utils';

describe('formatWhen', () => {
  it('gives the time for something from today', () => {
    const today = new Date();
    today.setHours(9, 23, 0, 0);
    expect(formatWhen(today)).toMatch(/9|09/);
  });

  it('gives a date for last night, not a time', () => {
    // Under twenty-four hours old, and still a different day: showing only a
    // clock time here reads as today.
    const lastNight = new Date();
    lastNight.setDate(lastNight.getDate() - 1);
    lastNight.setHours(23, 0, 0, 0);
    expect(formatWhen(lastNight)).not.toMatch(/AM|PM|:\d\d/);
  });

  it('carries the year once it is no longer this one', () => {
    const older = new Date();
    older.setFullYear(older.getFullYear() - 2);
    expect(formatWhen(older)).toMatch(String(new Date().getFullYear() - 2));
  });
});

describe('formatBytes', () => {
  it('says a size the way people read one', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(524_288_000)).toBe('500 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.0 GB');
  });
});

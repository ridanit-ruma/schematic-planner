import { describe, expect, it } from 'vitest';

import { parseMotion } from './motion';

const ON = { all: true, documents: true, plan: true };

describe('parseMotion', () => {
  it('turns everything on when nothing is stored', () => {
    expect(parseMotion(null)).toEqual(ON);
  });

  it('turns everything on when the stored value is garbage', () => {
    expect(parseMotion('{not json')).toEqual(ON);
    expect(parseMotion('42')).toEqual(ON);
    expect(parseMotion('null')).toEqual(ON);
    expect(parseMotion('{"all":"no","plan":0}')).toEqual(ON);
  });

  it('keeps what a partial object says and fills the rest with on', () => {
    expect(parseMotion('{"documents":false}')).toEqual({ ...ON, documents: false });
    expect(parseMotion('{"all":false,"extra":1}')).toEqual({ ...ON, all: false });
  });

  it('reads a full object as stored', () => {
    const off = { all: false, documents: false, plan: false };
    expect(parseMotion(JSON.stringify(off))).toEqual(off);
  });
});

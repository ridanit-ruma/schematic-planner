import { markdownToDoc } from '@schematic/body';
import { describe, expect, it } from 'vitest';

import { blockEdge } from './extensions';

describe('where a dropped file goes', () => {
  // "One." is positions 1..5, the paragraph ends at 6; "Two." starts at 7.
  const doc = markdownToDoc('One.\n\nTwo.');

  it('goes after the paragraph when let go of inside it', () => {
    expect(blockEdge(doc, 3)).toBe(6);
  });

  it('goes before the paragraph when let go of at its start', () => {
    expect(blockEdge(doc, 7)).toBe(6);
  });

  it('stays put between blocks', () => {
    expect(blockEdge(doc, 6)).toBe(6);
  });

  it('never goes past the end', () => {
    expect(blockEdge(doc, 999)).toBe(doc.content.size);
  });
});

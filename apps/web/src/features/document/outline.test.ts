import { applyMarkdown } from '@schematic/body';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';

import { readOutline } from './outline';

function fragmentOf(markdown: string): Y.XmlFragment {
  const fragment = new Y.Doc().getXmlFragment('document');
  applyMarkdown(fragment, markdown);
  return fragment;
}

describe('the outline of a document', () => {
  it('lists its headings in order, by level, without their marks', () => {
    const { headings } = readOutline(
      fragmentOf('# Plan\n\nIntro.\n\n## The **first** step\n\nText.\n\n### Detail'),
    );
    expect(headings).toEqual([
      { level: 1, text: 'Plan', index: 0 },
      { level: 2, text: 'The first step', index: 2 },
      { level: 3, text: 'Detail', index: 4 },
    ]);
  });

  it('counts its tasks, nested ones included', () => {
    const { tasks } = readOutline(
      fragmentOf('- [x] Draft\n- [ ] Review\n  - [x] Ask Kim\n\n## Later\n\n- [ ] Ship'),
    );
    expect(tasks).toEqual({ done: 2, total: 4 });
  });
});

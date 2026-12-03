import { jsonToMarkdown, markdownToJSON } from '@schematic/body';
import { describe, expect, it } from 'vitest';

import { nodeHref, nodeLinkContent } from './node-links';

const target = { planId: 'p1', planTitle: 'Checkout', slug: 'pay/card', title: 'Pay by card' };

describe('a link to a diagram node', () => {
  it('opens its diagram with the node selected', () => {
    expect(nodeHref(target)).toBe('/plan/p1?node=pay%2Fcard');
  });

  it('is written as an ordinary Markdown link', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: nodeLinkContent(target) }] };
    expect(jsonToMarkdown(doc).trim()).toBe('[Pay by card](/plan/p1?node=pay%2Fcard)');
    expect(
      markdownToJSON('[Pay by card](/plan/p1?node=pay%2Fcard)').content?.[0]?.content?.[0]?.marks,
    ).toEqual([
      { type: 'link', attrs: expect.objectContaining({ href: '/plan/p1?node=pay%2Fcard' }) },
    ]);
  });
});

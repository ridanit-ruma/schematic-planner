import { jsonToMarkdown, markdownToJSON } from '@schematic/body';
import { describe, expect, it } from 'vitest';

import { isInAppLink, linkContent, linkHref } from './links';

const node = {
  planId: 'p1',
  planTitle: 'Checkout',
  planType: 'diagram' as const,
  slug: 'pay/card',
  title: 'Pay by card',
};
const plan = { ...node, slug: null, title: 'Checkout' };

describe('a link to a plan or a node', () => {
  it('opens a node in its diagram with the node selected', () => {
    expect(linkHref(node)).toBe('/plan/p1?node=pay%2Fcard');
  });

  it('opens a plan as itself', () => {
    expect(linkHref(plan)).toBe('/plan/p1');
  });

  it('is written as an ordinary Markdown link', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: linkContent(node) }] };
    expect(jsonToMarkdown(doc).trim()).toBe('[Pay by card](/plan/p1?node=pay%2Fcard)');
    expect(
      markdownToJSON('[Pay by card](/plan/p1?node=pay%2Fcard)').content?.[0]?.content?.[0]?.marks,
    ).toEqual([
      { type: 'link', attrs: expect.objectContaining({ href: '/plan/p1?node=pay%2Fcard' }) },
    ]);
  });
});

describe('where a clicked link opens', () => {
  it('stays in the app for a path, and leaves it for anything else', () => {
    expect(isInAppLink('/plan/p1')).toBe(true);
    expect(isInAppLink('//evil.example/x')).toBe(false);
    expect(isInAppLink('https://example.com')).toBe(false);
  });
});

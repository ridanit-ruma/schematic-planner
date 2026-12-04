import type { JSONContent } from '@tiptap/core';
import { Box, FileText, Workflow } from 'lucide-react';

import type { LinkTarget } from '@/lib/api';

import type { MenuItem } from './extensions';

export type { LinkTarget };

/** Where a link opens: the plan, or its diagram with the node selected. */
export function linkHref(target: Pick<LinkTarget, 'planId' | 'slug'>): string {
  return target.slug === null
    ? `/plan/${target.planId}`
    : `/plan/${target.planId}?node=${encodeURIComponent(target.slug)}`;
}

/** The link itself, named for what it points at. */
export function linkContent(target: LinkTarget): JSONContent[] {
  return [
    {
      type: 'text',
      text: target.title,
      marks: [{ type: 'link', attrs: { href: linkHref(target) } }],
    },
  ];
}

export function linkItem(target: LinkTarget): MenuItem {
  return {
    key: `${target.planId}/${target.slug ?? ''}`,
    icon: target.slug !== null ? Box : target.planType === 'document' ? FileText : Workflow,
    label: target.title,
    // A node is told apart by the diagram it is in; a plan stands on its own.
    ...(target.slug !== null && { hint: target.planTitle }),
    run: (editor, range) =>
      // What is typed next is not part of the link.
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent(linkContent(target))
        .unsetMark('link')
        .run(),
  };
}

/** A plan, embedded: drawn in place, as Obsidian's `![[…]]` draws a canvas. */
export function embedItem(target: LinkTarget): MenuItem {
  return {
    ...linkItem(target),
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: 'image', attrs: { src: linkHref(target), alt: target.title } })
        .run(),
  };
}

/** A link inside the app, opened in place; anything else opens in a new tab. */
export function isInAppLink(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//');
}

import type { JSONContent } from '@tiptap/core';
import { Box } from 'lucide-react';

import type { NodeTarget } from '@/lib/api';

import type { MenuItem } from './extensions';

export type { NodeTarget };

/** Where a node is opened: its diagram, with it selected. */
export function nodeHref(target: Pick<NodeTarget, 'planId' | 'slug'>): string {
  return `/plan/${target.planId}?node=${encodeURIComponent(target.slug)}`;
}

/** The link itself, named for the node. */
export function nodeLinkContent(target: NodeTarget): JSONContent[] {
  return [
    {
      type: 'text',
      text: target.title,
      marks: [{ type: 'link', attrs: { href: nodeHref(target) } }],
    },
  ];
}

export function nodeLinkItem(target: NodeTarget): MenuItem {
  return {
    key: `${target.planId}/${target.slug}`,
    icon: Box,
    label: target.title,
    hint: target.planTitle,
    run: (editor, range) =>
      // What is typed next is not part of the link.
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent(nodeLinkContent(target))
        .unsetMark('link')
        .run(),
  };
}

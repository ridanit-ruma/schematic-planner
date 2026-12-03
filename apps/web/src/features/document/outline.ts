import * as Y from 'yjs';

export interface Heading {
  level: number;
  text: string;
  /** Which top-level block it is, to find it in the editor again. */
  index: number;
}

export interface Outline {
  headings: Heading[];
  tasks: { done: number; total: number };
}

/** The plain text of a block, marks and all left out. */
function textOf(element: Y.XmlElement | Y.XmlText): string {
  if (element instanceof Y.XmlText) {
    return (element.toDelta() as { insert: unknown }[])
      .map((part) => (typeof part.insert === 'string' ? part.insert : ''))
      .join('');
  }
  return element
    .toArray()
    .map((child) => (child instanceof Y.XmlHook ? '' : textOf(child)))
    .join('');
}

/**
 * The headings a document is organised by and how many of its tasks are done,
 * read from the blocks the editor is bound to rather than from Markdown, so it
 * costs a walk and no conversion on every keystroke.
 */
export function readOutline(fragment: Y.XmlFragment): Outline {
  const headings: Heading[] = [];
  const tasks = { done: 0, total: 0 };
  fragment.toArray().forEach((block, index) => {
    if (block instanceof Y.XmlElement && block.nodeName === 'heading') {
      const text = textOf(block).trim();
      if (text !== '')
        headings.push({ level: Number(block.getAttribute('level')) || 1, text, index });
    }
  });
  for (const element of fragment.createTreeWalker(
    (node) => node instanceof Y.XmlElement && node.nodeName === 'taskItem',
  )) {
    tasks.total += 1;
    const checked: unknown = (element as Y.XmlElement).getAttribute('checked');
    if (checked === true || checked === 'true') tasks.done += 1;
  }
  return { headings, tasks };
}

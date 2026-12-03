import { applyMarkdown, fragmentToMarkdown } from '@schematic/body';
import type * as Y from 'yjs';

import { DOCUMENT_KEY } from './keys.js';

/*
 * A document plan's text: one Y.XmlFragment at the top of the document, the
 * same kind of thing a node's body is, so the same editor binds to it and the
 * same Markdown reads and writes it.
 */

/** The fragment the document editor is bound to. Only asked of a document plan. */
export function documentFragment(doc: Y.Doc): Y.XmlFragment {
  return doc.getXmlFragment(DOCUMENT_KEY);
}

export function readDocumentText(doc: Y.Doc): string {
  return fragmentToMarkdown(documentFragment(doc));
}

/**
 * Make the document say `markdown`, as the smallest change to its blocks, so a
 * person typing elsewhere in it keeps their words and their place.
 */
export function setDocumentText(doc: Y.Doc, markdown: string): void {
  if (readDocumentText(doc) === markdown) return;
  applyMarkdown(documentFragment(doc), markdown);
}

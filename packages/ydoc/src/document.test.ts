import { emptyPlanDoc } from '@schematic/schema';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';

import { applyOps, initializePlan, readPlanDoc } from './bind.js';
import { documentFragment } from './document.js';

function documentPlan(text: string): Y.Doc {
  const doc = new Y.Doc();
  initializePlan(doc, { ...emptyPlanDoc('d1', 'Notes'), type: 'document', document: text });
  return doc;
}

describe('a document plan in the shared document', () => {
  it('reads back as the document it was written as', () => {
    const read = readPlanDoc(documentPlan('# Notes\n\nFirst.')).doc;
    expect(read.type).toBe('document');
    expect(read.document).toBe('# Notes\n\nFirst.');
  });

  it('takes a new text through set_document', () => {
    const doc = documentPlan('# Notes');
    applyOps(doc, [{ op: 'set_document', markdown: '# Notes\n\nSecond.' }]);
    expect(readPlanDoc(doc).doc.document).toBe('# Notes\n\nSecond.');
  });

  it('writes nothing when the text is already that', () => {
    const doc = documentPlan('# Notes\n\nSame.');
    let changes = 0;
    documentFragment(doc).observeDeep(() => (changes += 1));
    applyOps(doc, [{ op: 'set_document', markdown: '# Notes\n\nSame.' }]);
    expect(changes).toBe(0);
  });

  it('is never a document by accident', () => {
    const doc = new Y.Doc();
    initializePlan(doc, emptyPlanDoc('p1', 'Plan'));
    const read = readPlanDoc(doc).doc;
    expect(read.type).toBeUndefined();
    expect(read.document).toBeUndefined();
  });
});

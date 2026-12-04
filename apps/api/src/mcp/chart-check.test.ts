import { describe, expect, it } from 'vitest';

import { chartProblem, textChartProblem } from './chart-check.js';

const good = '```chart\n{"kind":"pie","x":"k","series":[{"key":"v"}],"data":[{"k":"a","v":1}]}\n```';
const bad = '```chart\n{"kind":"pie","x":"k","series":[{"key":"value"}],"data":[{"k":"a","v":1}]}\n```';

describe('chartProblem', () => {
  it('lets a batch through when every chart can be drawn', () => {
    expect(chartProblem([{ op: 'set_document', markdown: `# A\n\n${good}` }])).toBeNull();
    expect(chartProblem([{ op: 'set_plan', title: 'x' }])).toBeNull();
  });

  it('refuses a batch with a chart that cannot be drawn, saying which and why', () => {
    expect(chartProblem([{ op: 'set_document', markdown: `${good}\n\n${bad}` }])).toBe(
      'Chart 2 in the document cannot be drawn: series[0].key: "value" is not a column of data ' +
        '(columns: k, v). Nothing was written; fix the ```chart fence and send the batch again.',
    );
    expect(
      chartProblem([{ op: 'upsert_node', node: { slug: 'menu', body: bad } }]),
    ).toMatch(/^Chart 1 in the body of "menu" cannot be drawn/);
  });

  it('checks a new document the same way', () => {
    expect(textChartProblem('```chart\nnot json\n```', 'the document')).toMatch(/not JSON/);
  });
});

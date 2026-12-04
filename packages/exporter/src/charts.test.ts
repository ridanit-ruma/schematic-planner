import { describe, expect, it } from 'vitest';

import { exportPlan } from './bundle.js';
import { withChartImages } from './charts.js';

const CHART =
  '```chart\n{"kind":"bar","title":"Cups","x":"day","series":[{"key":"cups"}],"data":[{"day":"Mon","cups":40},{"day":"Tue","cups":55}]}\n```';

describe('withChartImages', () => {
  it('writes each chart as an SVG beside the text and keeps its fence', () => {
    const { markdown, files } = withChartImages(
      `Intro\n\n${CHART}\n\nAfter`,
      'notes/day.md',
      'day',
    );
    expect(files.map((file) => file.path)).toEqual(['charts/day-1.svg']);
    expect(files[0]?.content).toMatch(/^<svg [^>]*viewBox/);
    expect(markdown).toBe(`Intro\n\n![Cups](../charts/day-1.svg)\n\n${CHART}\n\nAfter`);
  });

  it('reads a table of the same text, and leaves what it cannot draw', () => {
    const text = [
      '| Day | Cups |',
      '| --- | ---: |',
      '| Mon | 40 |',
      '| Tue | 1,055 |',
      '',
      '```chart\n{"kind":"line","x":"Day","series":[{"key":"Cups"}],"data":{"table":1}}\n```',
      '',
      '```chart\n{"kind":"pie","data":{"plan":"p1","by":"status"}}\n```',
      '',
      '```chart\n{"kind":"nope"}\n```',
    ].join('\n');
    const { files, markdown } = withChartImages(text, 'doc.md', 'document');
    expect(files.map((file) => file.path)).toEqual(['charts/document-1.svg']);
    expect(files[0]?.content).toContain('1,055');
    expect(markdown.match(/!\[/g)).toHaveLength(1);
  });

  it('draws a plan-sourced chart from rows the caller read', () => {
    const { files } = withChartImages(
      '```chart\n{"kind":"pie","data":{"plan":"p1","by":"status"}}\n```',
      'a.md',
      'a',
      () => [
        { name: 'Done', count: 3 },
        { name: 'Idea', count: 1 },
      ],
    );
    expect(files[0]?.content).toContain('Done');
  });

  it('turns an embedded plan into a link, since the export does not hold it', () => {
    expect(withChartImages('See:\n![Opening day](/plan/abc123)\n', 'a.md', 'a').markdown).toBe(
      'See:\n[Opening day](/plan/abc123)\n',
    );
  });
});

describe('exportPlan with chart images', () => {
  it('adds the pictures to a document export only when asked', () => {
    const doc = {
      version: 1 as const,
      id: 'd1',
      title: 'Report',
      description: '',
      type: 'document' as const,
      document: CHART,
      nodes: [],
      edges: [],
      comments: [],
      updatedAt: '2026-12-05T00:00:00.000Z',
    };
    expect(exportPlan(doc, { planJson: false }).files.map((f) => f.path)).toEqual(['Report.md']);
    expect(
      exportPlan(doc, { planJson: false, chartImages: true }).files.map((f) => f.path),
    ).toEqual(['Report.md', 'charts/document-1.svg']);
  });
});

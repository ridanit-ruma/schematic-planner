import { describe, expect, it } from 'vitest';

import {
  chartFences,
  layoutChart,
  parseChart,
  planCounts,
  sceneToSvg,
  tableRows,
  toNumber,
  withPlanDefaults,
  type ChartSpec,
  type Row,
} from './index.js';

/** The two fences an agent wrote in a real document, verbatim. */
const BAR = `{
  "kind": "bar",
  "x": "name",
  "title": "작업별 받을 금액과 남는 돈",
  "legend": true,
  "format": { "style": "currency", "currency": "KRW" },
  "axis": { "y": { "label": "원", "format": { "style": "currency", "currency": "KRW" } } },
  "series": [
    { "key": "revenue", "label": "받을 금액" },
    { "key": "profit", "label": "남는 돈" }
  ],
  "data": [
    { "name": "강지훈", "revenue": 35000, "profit": 30435 },
    { "name": "유은경", "revenue": 100000, "profit": 59119 },
    { "name": "정규진", "revenue": 38000, "profit": 33236 },
    { "name": "박소은", "revenue": 53000, "profit": 31499 }
  ]
}`;
const PIE = `{
  "kind": "pie",
  "x": "name",
  "title": "출력 시간 배분 (총 46.3시간)",
  "hole": 0.45,
  "series": [{ "key": "hours", "label": "출력 시간" }],
  "data": [
    { "name": "유은경", "hours": 29.2 },
    { "name": "박소은", "hours": 16.2 },
    { "name": "정규진", "hours": 0.6 },
    { "name": "강지훈", "hours": 0.3 }
  ]
}`;

const spec = (source: string): ChartSpec => {
  const result = parseChart(source);
  if (!result.ok) throw new Error(result.error);
  return result.spec;
};
const rowsOf = (s: ChartSpec): Row[] => (Array.isArray(s.data) ? s.data : []);

/** Every number a scene writes must be a number: NaN draws nothing and says nothing. */
function expectFinite(svg: string): void {
  expect(svg).not.toMatch(/NaN|Infinity|undefined/);
}

describe('parseChart', () => {
  it('reads the fences already written in production', () => {
    expect(spec(BAR).kind).toBe('bar');
    expect(spec(PIE).hole).toBe(0.45);
  });

  it('says what is wrong, where', () => {
    expect(parseChart('{ nope')).toMatchObject({ ok: false });
    expect(
      parseChart('{"kind":"bar","x":"a","series":[{"key":"b"}],"data":[],"colour":"red"}'),
    ).toEqual({
      ok: false,
      error: expect.stringContaining('unknown key "colour"'),
    });
    expect(parseChart('{"kind":"donut","data":[]}')).toEqual({
      ok: false,
      error: expect.stringMatching(/^kind: /),
    });
    expect(
      parseChart(
        '{"kind":"bar","x":"name","series":[{"key":"revenue"}],"data":[{"name":"a","sales":1}]}',
      ),
    ).toEqual({
      ok: false,
      error: 'series[0].key: "revenue" is not a column of data (columns: name, sales)',
    });
    expect(parseChart('{"kind":"scatter","x":"a","data":[{"a":1}]}')).toEqual({
      ok: false,
      error: expect.stringMatching(/^y: /),
    });
    expect(parseChart('{"kind":"heatmap","x":"a","y":"b","data":[]}')).toEqual({
      ok: false,
      error: expect.stringContaining('value'),
    });
  });

  it('takes a table or a plan as the data', () => {
    expect(
      spec('{"kind":"line","x":"Month","series":[{"key":"Cost"}],"data":{"table":2}}').data,
    ).toEqual({ table: 2 });
    const live = spec('{"kind":"pie","data":{"plan":"cmx1","by":"status"}}');
    expect(withPlanDefaults(live)).toMatchObject({ x: 'name', series: [{ key: 'count' }] });
  });
});

describe('data', () => {
  it('reads numbers people write', () => {
    expect(toNumber('226,000원')).toBe(226000);
    expect(toNumber('$1,200.50')).toBe(1200.5);
    expect(toNumber('32.9%')).toBe(32.9);
    expect(toNumber('-4')).toBe(-4);
    expect(toNumber('n/a')).toBeNull();
    expect(toNumber('')).toBeNull();
  });

  it('turns a table into rows by header', () => {
    expect(
      tableRows(
        ['항목', '값', ''],
        [
          ['매출', '226,000원', 'x'],
          ['작업 수', '4건 (전부 완료)'],
        ],
      ),
    ).toEqual([
      { 항목: '매출', 값: 226000 },
      { 항목: '작업 수', 값: '4건 (전부 완료)' },
    ]);
  });

  it('counts a plan by status inside a group, in the order given', () => {
    const parts = [
      { slug: 'g', kind: 'group', status: 'planned' },
      { slug: 'a', kind: 'task', status: 'done', parent: 'g', tags: ['x'] },
      { slug: 'b', kind: 'task', status: 'idea', parent: 'g', tags: ['x', 'y'] },
      { slug: 'c', kind: 'task', status: 'done', parent: 'a' },
      { slug: 'd', kind: 'task', status: 'done' },
    ];
    expect(planCounts(parts, { by: 'status', within: 'g' }, ['idea', 'done'])).toEqual([
      { name: 'idea', count: 1 },
      { name: 'done', count: 2 },
    ]);
    expect(planCounts(parts, { by: 'tag' })).toEqual([
      { name: 'x', count: 2 },
      { name: 'y', count: 1 },
    ]);
  });
});

describe('chartFences', () => {
  it('finds chart fences and skips other code', () => {
    const md = `# T\n\n\`\`\`chart\n${PIE}\n\`\`\`\n\n\`\`\`\`md\n\`\`\`chart\n{}\n\`\`\`\n\`\`\`\`\n\n~~~chart\n{"a":1}\n~~~\n`;
    const fences = chartFences(md);
    expect(fences.map((f) => f.index)).toEqual([1, 2]);
    expect(fences[0]?.source).toBe(PIE);
    expect(fences[1]?.source).toBe('{"a":1}');
    expect(md.slice(fences[1]?.start, fences[1]?.end)).toBe('~~~chart\n{"a":1}\n~~~');
  });
});

describe('layoutChart', () => {
  const cases: [string, string][] = [
    ['bar', BAR],
    ['pie', PIE],
    [
      'stacked horizontal bar',
      BAR.replace('"legend": true', '"legend": true, "stack": true, "horizontal": true'),
    ],
    [
      'line over dates',
      '{"kind":"line","x":"m","series":[{"key":"a"},{"key":"b"}],"data":[{"m":"2026-01","a":1,"b":3},{"m":"2026-02","a":4,"b":2},{"m":"2026-03","a":2,"b":5}]}',
    ],
    [
      'stacked area over numbers',
      '{"kind":"area","stack":true,"x":"t","series":[{"key":"a"},{"key":"b"}],"data":[{"t":0,"a":1,"b":3},{"t":5,"a":4,"b":2},{"t":9,"a":2,"b":5}]}',
    ],
    [
      'bubble',
      '{"kind":"scatter","x":"x","y":"y","size":"s","data":[{"x":1,"y":2,"s":10},{"x":3,"y":1,"s":40},{"x":2,"y":5,"s":5}]}',
    ],
    [
      'histogram',
      `{"kind":"histogram","value":"v","bins":5,"data":[${Array.from({ length: 40 }, (_, i) => `{"v":${(i * 7) % 23}}`).join(',')}]}`,
    ],
    [
      'heatmap',
      '{"kind":"heatmap","x":"d","y":"h","value":"n","data":[{"d":"Mon","h":"9","n":1},{"d":"Tue","h":"9","n":4},{"d":"Mon","h":"10","n":7},{"d":"Tue","h":"10","n":0}]}',
    ],
    ['a single point', '{"kind":"line","x":"m","series":[{"key":"a"}],"data":[{"m":"x","a":1}]}'],
    ['no rows', '{"kind":"bar","x":"m","series":[{"key":"a"}],"data":[]}'],
  ];
  it.each(cases)(
    'draws %s with finite numbers and an entrance for every data mark',
    (_, source) => {
      const s = spec(source);
      const scene = layoutChart(s, rowsOf(s), { locale: 'ko-KR' });
      expectFinite(sceneToSvg(scene));
      const data = scene.layers.find((layer) => layer.role === 'data');
      expect(data).toBeDefined();
      if (s.kind !== 'pie' && s.kind !== 'area') {
        for (const mark of data?.marks ?? []) expect('enter' in mark && mark.enter).toBeTruthy();
      } else {
        expect(data?.reveal?.type).toBe(s.kind === 'pie' ? 'sweep' : 'wipe');
      }
    },
  );

  it('raises bars in order along the axis', () => {
    const s = spec(BAR);
    const scene = layoutChart(s, rowsOf(s));
    const delays = scene.layers
      .find((layer) => layer.role === 'data')
      ?.marks.map((mark) => (mark.type === 'rect' && mark.enter ? mark.enter.delay : -1));
    expect(delays).toEqual([...(delays ?? [])].sort((a, b) => a - b));
    expect(delays?.[0]).toBe(0);
  });

  it('writes currency the way the chart asks', () => {
    const s = spec(BAR);
    const svg = sceneToSvg(layoutChart(s, rowsOf(s), { locale: 'ko-KR' }));
    expect(svg).toContain('₩100,000');
    expect(svg).toContain('받을 금액');
  });

  it('escapes what it is given', () => {
    const s = spec(
      '{"kind":"bar","title":"<b>&","x":"n","series":[{"key":"v"}],"data":[{"n":"<i>","v":1}]}',
    );
    const svg = sceneToSvg(layoutChart(s, rowsOf(s)));
    expect(svg).not.toContain('<b>');
    expect(svg).not.toContain('<i>');
    expect(svg).toContain('&lt;b&gt;&amp;');
  });
});

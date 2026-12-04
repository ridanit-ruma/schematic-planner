import { z } from 'zod';

/** One row of chart data: column name to value. */
export type Row = Record<string, string | number | boolean | null>;

export const CHART_KINDS = [
  'bar',
  'line',
  'area',
  'scatter',
  'pie',
  'histogram',
  'heatmap',
] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

/** The plan counts a chart can draw live: one row per status, kind or tag. */
export const PLAN_GROUPINGS = ['status', 'kind', 'tag'] as const;

const formatSchema = z
  .object({
    style: z.enum(['decimal', 'percent', 'currency', 'unit']).optional(),
    currency: z
      .string()
      .regex(/^[A-Za-z]{3}$/, 'a three-letter ISO code such as KRW or USD')
      .optional(),
    unit: z.string().max(40).optional(),
    maximumFractionDigits: z.number().int().min(0).max(10).optional(),
    minimumFractionDigits: z.number().int().min(0).max(10).optional(),
    notation: z.enum(['standard', 'compact']).optional(),
  })
  .strict();
export type ChartFormat = z.infer<typeof formatSchema>;

const axisSchema = z
  .object({
    label: z.string().max(80).optional(),
    format: formatSchema.optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .strict();
export type ChartAxis = z.infer<typeof axisSchema>;

const seriesSchema = z
  .object({
    key: z.string().min(1).max(80),
    label: z.string().max(80).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'a colour as #rrggbb')
      .optional(),
  })
  .strict();
export type ChartSeries = z.infer<typeof seriesSchema>;

const cell = z.union([z.string().max(200), z.number(), z.boolean(), z.null()]);

const dataSchema = z.union([
  z.array(z.record(z.string().max(80), cell)).max(5000),
  z.object({ table: z.number().int().min(1).max(100) }).strict(),
  z
    .object({
      plan: z.string().min(1).max(64),
      by: z.enum(PLAN_GROUPINGS),
      within: z.string().min(1).max(200).optional(),
    })
    .strict(),
]);

export const chartSchema = z
  .object({
    kind: z.enum(CHART_KINDS),
    title: z.string().max(200).optional(),
    note: z.string().max(400).optional(),
    x: z.string().min(1).max(80).optional(),
    y: z.string().min(1).max(80).optional(),
    size: z.string().min(1).max(80).optional(),
    value: z.string().min(1).max(80).optional(),
    series: z.array(seriesSchema).max(12).optional(),
    stack: z.boolean().optional(),
    horizontal: z.boolean().optional(),
    hole: z.number().min(0).max(0.9).optional(),
    bins: z.number().int().min(2).max(100).optional(),
    legend: z.boolean().optional(),
    format: formatSchema.optional(),
    axis: z.object({ x: axisSchema.optional(), y: axisSchema.optional() }).strict().optional(),
    data: dataSchema,
  })
  .strict();

export type ChartSpec = z.infer<typeof chartSchema>;
export type TableSource = { table: number };
export type PlanSource = { plan: string; by: (typeof PLAN_GROUPINGS)[number]; within?: string };

export type ParseResult = { ok: true; spec: ChartSpec } | { ok: false; error: string };

/**
 * Reads a ```chart fence. The error says where and what, in words an agent can
 * act on without seeing this file: `series[0].key: …`, not a stack of unions.
 */
export function parseChart(source: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(source);
  } catch (cause) {
    return { ok: false, error: `not JSON: ${(cause as Error).message}` };
  }
  const parsed = chartSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? `${pathText(issue.path)}: ` : '';
    const message =
      issue?.code === 'unrecognized_keys'
        ? `unknown key ${issue.keys.map((k) => `"${k}"`).join(', ')}; allowed keys are listed in the chart grammar`
        : (issue?.message ?? 'invalid chart');
    return { ok: false, error: `${where}${message}` };
  }
  const spec = parsed.data;
  const problem = shapeProblem(spec);
  return problem === null ? { ok: true, spec } : { ok: false, error: problem };
}

function pathText(path: readonly PropertyKey[]): string {
  return path
    .map((part, index) =>
      typeof part === 'number' ? `[${part}]` : `${index === 0 ? '' : '.'}${String(part)}`,
    )
    .join('');
}

/** What each kind needs beyond the shape every chart shares. */
function shapeProblem(spec: ChartSpec): string | null {
  const fromPlan = !Array.isArray(spec.data) && 'plan' in spec.data;
  const measures = measureKeys(spec);
  switch (spec.kind) {
    case 'bar':
    case 'line':
    case 'area':
    case 'pie':
      if (!fromPlan && spec.x === undefined)
        return `x: a ${spec.kind} chart needs the column it is drawn along`;
      if (!fromPlan && measures.length === 0)
        return `series: a ${spec.kind} chart needs at least one series`;
      break;
    case 'scatter':
      if (spec.x === undefined) return 'x: a scatter chart needs an x column';
      if (measures.length === 0) return 'y: a scatter chart needs a y column (or series)';
      break;
    case 'histogram':
      if (spec.value === undefined && measures.length === 0)
        return 'value: a histogram needs the column whose values it counts';
      if (fromPlan) return 'data: a histogram counts values, not plan parts';
      break;
    case 'heatmap':
      if (spec.x === undefined || spec.y === undefined || spec.value === undefined)
        return 'a heatmap needs x, y and value columns';
      if (fromPlan) return 'data: a heatmap needs x, y and value columns, not plan counts';
      break;
  }
  if (Array.isArray(spec.data)) {
    const columns = new Set(spec.data.flatMap((row) => Object.keys(row)));
    if (spec.data.length > 0) {
      const named: [string, string | undefined][] = [
        ['x', spec.x],
        ['y', spec.y],
        ['size', spec.size],
        ['value', spec.value],
        ...(spec.series ?? []).map((s, i): [string, string] => [`series[${i}].key`, s.key]),
      ];
      for (const [where, key] of named) {
        if (key !== undefined && !columns.has(key)) {
          return `${where}: "${key}" is not a column of data (columns: ${[...columns].join(', ')})`;
        }
      }
    }
  }
  return null;
}

/** The columns whose numbers are drawn: `series`, or `y` standing in for one. */
export function measureKeys(spec: ChartSpec): ChartSeries[] {
  if (spec.series !== undefined && spec.series.length > 0) return spec.series;
  if (spec.y !== undefined && spec.kind !== 'heatmap') return [{ key: spec.y }];
  return [];
}

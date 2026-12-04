import {
  chartFences,
  layoutChart,
  markdownTables,
  NEUTRAL_THEME,
  parseChart,
  sceneToSvg,
  tableRows,
  withPlanDefaults,
  type PlanSource,
  type Row,
} from '@schematic/charts';

import type { ExportFile } from './bundle.js';

/** Rows for a chart that reads a plan, when the caller could read that plan. */
export type PlanRows = (source: PlanSource) => Row[] | null;

const EMBED_LINE = /^!\[([^\]\n]*)\]\((\/plan\/[^)\s]+)\)[ \t]*$/gm;

/**
 * A Markdown text ready to leave the app: every chart that can be drawn gets
 * an SVG file and an image link above its fence (the fence stays, so the data
 * does too), and an embedded plan — which the export does not hold — becomes
 * a link to it.
 *
 * `file` is where the text is written, so the image link can find `charts/`
 * from inside any folder; `stem` keeps two files' charts apart.
 */
export function withChartImages(
  markdown: string,
  file: string,
  stem: string,
  planRows?: PlanRows,
): { markdown: string; files: ExportFile[] } {
  const files: ExportFile[] = [];
  const up = '../'.repeat(file.split('/').length - 1);
  let tables: ReturnType<typeof markdownTables> | null = null;
  let out = markdown;
  // From the end, so splicing one fence does not move the next.
  for (const fence of chartFences(markdown).reverse()) {
    const parsed = parseChart(fence.source);
    if (!parsed.ok) continue;
    const spec = parsed.spec;
    let rows: Row[] | null;
    if (Array.isArray(spec.data)) rows = spec.data;
    else if ('table' in spec.data) {
      tables ??= markdownTables(markdown);
      const table = tables[spec.data.table - 1];
      rows = table === undefined ? null : tableRows(table.header, table.body);
    } else rows = planRows?.(spec.data) ?? null;
    if (rows === null) continue;
    const path = `charts/${stem}-${fence.index}.svg`;
    files.unshift({
      path,
      content: sceneToSvg(
        layoutChart(withPlanDefaults(spec), rows, { theme: NEUTRAL_THEME, locale: 'en-US' }),
      ),
    });
    const alt = (spec.title ?? `Chart ${fence.index}`).replace(/[[\]\n]/g, ' ');
    out = `${out.slice(0, fence.start)}![${alt}](${up}${path})\n\n${out.slice(fence.start)}`;
  }
  return { markdown: out.replace(EMBED_LINE, '[$1]($2)'), files };
}

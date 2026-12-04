import type { ChartSpec, PlanSource, Row } from './spec.js';

/**
 * A cell as a number, or null. Table cells are written for people — "226,000원",
 * "$1,200", "32.9%", "1.5k" is not attempted — so separators, currency marks and
 * a trailing unit are dropped before reading.
 */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value
    .trim()
    .replace(/^[^\d+\-.]+/, '')
    .replace(/[^\d.]+$/, '')
    .replace(/[,\s_]/g, '');
  if (cleaned === '' || !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** A Markdown table's cells as rows, keyed by the header text. */
export function tableRows(header: readonly string[], body: readonly (readonly string[])[]): Row[] {
  const keys = header.map((cell) => cell.trim());
  return body.map((cells) => {
    const row: Row = {};
    keys.forEach((key, index) => {
      if (key === '') return;
      const text = (cells[index] ?? '').trim();
      const number = toNumber(text);
      // A cell that is only a number is one; "2 / 3 done" stays words.
      row[key] =
        number !== null && /^[^A-Za-z가-힣]*$/.test(text.replace(/원|円|元|%/g, ''))
          ? number
          : text;
    });
    return row;
  });
}

/** The parts of a plan, as much of them as a count needs. */
export interface PlanPart {
  slug: string;
  kind: string;
  status: string;
  tags?: readonly string[];
  parent?: string | null;
}

/**
 * Counts of a plan's parts by status, kind or tag: rows of `name` and `count`.
 * `within` keeps the parts inside one group (at any depth). `order` puts the
 * names in the plan's own order — its statuses as the project lists them —
 * rather than by size, so the same chart reads the same way every time.
 */
export function planCounts(
  parts: readonly PlanPart[],
  source: Pick<PlanSource, 'by' | 'within'>,
  order: readonly string[] = [],
  label: (name: string) => string = (name) => name,
): Row[] {
  const parentOf = new Map(parts.map((part) => [part.slug, part.parent ?? null]));
  const inside = (slug: string): boolean => {
    if (source.within === undefined) return true;
    const seen = new Set<string>();
    for (
      let at = parentOf.get(slug) ?? null;
      at !== null && !seen.has(at);
      at = parentOf.get(at) ?? null
    ) {
      if (at === source.within) return true;
      seen.add(at);
    }
    return false;
  };
  const counts = new Map<string, number>();
  for (const part of parts) {
    if (part.kind === 'group' && source.by !== 'kind') continue;
    if (!inside(part.slug)) continue;
    const names =
      source.by === 'tag' ? (part.tags ?? []) : [source.by === 'kind' ? part.kind : part.status];
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const rank = (name: string): number => {
    const at = order.indexOf(name);
    return at === -1 ? order.length : at;
  };
  return [...counts.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name: label(name), count }));
}

/**
 * The spec a plan-sourced chart is drawn with: `name` along x and `count` as
 * its one series, unless the author named them.
 */
export function withPlanDefaults(spec: ChartSpec): ChartSpec {
  if (Array.isArray(spec.data) || !('plan' in spec.data)) return spec;
  return {
    ...spec,
    x: spec.x ?? 'name',
    series: spec.series?.length ? spec.series : [{ key: 'count' }],
  };
}

/**
 * The GFM pipe tables in a Markdown text, in order, as header and body cells.
 * Enough for a chart to read `{"table": n}` where there is no editor to ask —
 * the export, on the server.
 */
export function markdownTables(markdown: string): { header: string[]; body: string[][] }[] {
  const lines = markdown.split('\n');
  const tables: { header: string[]; body: string[][] }[] = [];
  const cells = (line: string): string[] =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/(?<!\\)\|$/, '')
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim().replace(/\\\|/g, '|'));
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^\s{0,3}(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced || !line.includes('|')) continue;
    const delimiter = lines[i + 1] ?? '';
    if (!/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(delimiter)) continue;
    const table = { header: cells(line), body: [] as string[][] };
    i += 2;
    while (i < lines.length && (lines[i] ?? '').includes('|') && (lines[i] ?? '').trim() !== '') {
      table.body.push(cells(lines[i] ?? ''));
      i += 1;
    }
    i -= 1;
    tables.push(table);
  }
  return tables;
}

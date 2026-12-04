/** A ```chart fence found in Markdown: its source and where it sits. */
export interface ChartFence {
  /** 1-based, in the order the fences appear. */
  index: number;
  source: string;
  /** Offsets of the whole fence, opening line to closing line, in the Markdown. */
  start: number;
  end: number;
}

/**
 * Every ```chart (or ~~~chart) fence in a Markdown text, by CommonMark's fence
 * rules: a closing fence is the same character, at least as long, on its own
 * line. Fences inside other fences are code, and are skipped with them.
 */
export function chartFences(markdown: string): ChartFence[] {
  const fences: ChartFence[] = [];
  const lines = markdown.split('\n');
  let offset = 0;
  let open: {
    marker: string;
    length: number;
    chart: boolean;
    start: number;
    body: string[];
  } | null = null;
  for (const line of lines) {
    const lineStart = offset;
    offset += line.length + 1;
    const stripped = line.replace(/^ {0,3}/, '');
    if (open === null) {
      const match = /^(`{3,}|~{3,})\s*([^\s`]*)/.exec(stripped);
      if (match && match[1] !== undefined) {
        open = {
          marker: match[1][0] ?? '`',
          length: match[1].length,
          chart: (match[2] ?? '').toLowerCase() === 'chart',
          start: lineStart,
          body: [],
        };
      }
      continue;
    }
    const close = new RegExp(`^\\${open.marker}{${open.length},}\\s*$`);
    if (close.test(stripped)) {
      if (open.chart) {
        fences.push({
          index: fences.length + 1,
          source: open.body.join('\n'),
          start: open.start,
          end: Math.min(markdown.length, offset - 1),
        });
      }
      open = null;
      continue;
    }
    open.body.push(line);
  }
  return fences;
}

/**
 * The chart grammar in the words an agent reads in a tool description. Kept
 * next to the schema so the two are changed together.
 */
export const CHART_GRAMMAR = [
  'A ```chart fence holds one JSON object: {"kind", "title"?, "note"?, "x"?, "y"?, "size"?, "value"?, "series"?, "stack"?, "horizontal"?, "hole"?, "bins"?, "legend"?, "format"?, "axis"?, "data"}.',
  'kind: bar | line | area | scatter | pie | histogram | heatmap.',
  'bar/line/area/pie: "x" names the category (or number, or ISO date) column, "series": [{"key", "label"?, "color"? "#rrggbb"}] the numeric columns; "stack": true stacks bars or areas; "horizontal": true lays bars sideways; "hole": 0–0.9 makes a pie a donut.',
  'scatter: "x" and "y" columns ("size" makes it a bubble chart; several "series" draw several y columns). histogram: "value" column, "bins" 2–100. heatmap: "x", "y" and "value" columns.',
  '"format" (and axis.x/axis.y.format) is Intl.NumberFormat: {"style": decimal|percent|currency|unit, "currency": "KRW", "unit", "maximumFractionDigits", "minimumFractionDigits", "notation": standard|compact}. "axis": {"x"|"y": {"label", "format", "min", "max"}}.',
  '"data" is an array of row objects; or {"table": n} for the document\'s n-th Markdown table (columns are its header cells); or {"plan": "<planId>", "by": "status"|"kind"|"tag", "within"?: "<group slug>"} for live counts of that plan\'s parts (columns "name" and "count").',
  'Unknown keys and columns that are not in the data are refused with the reason.',
].join(' ');

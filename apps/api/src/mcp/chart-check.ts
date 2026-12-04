import { chartFences, parseChart } from '@schematic/charts';

/** The Markdown an op writes, and what to call it in a refusal. */
function writtenText(op: unknown): { text: string; where: string } | null {
  if (typeof op !== 'object' || op === null) return null;
  const record = op as Record<string, unknown>;
  if (record['op'] === 'set_document' && typeof record['markdown'] === 'string') {
    return { text: record['markdown'], where: 'the document' };
  }
  if (record['op'] === 'upsert_node') {
    const node = record['node'] as Record<string, unknown> | undefined;
    if (typeof node?.['body'] === 'string') {
      return { text: node['body'], where: `the body of "${String(node['slug'] ?? '')}"` };
    }
  }
  return null;
}

/**
 * The first ```chart fence in a batch that cannot be drawn, said so an agent
 * can fix it; null when every chart reads. A chart a person would open to an
 * error box is refused here instead, before anything is written.
 */
export function chartProblem(ops: readonly unknown[]): string | null {
  for (const op of ops) {
    const written = writtenText(op);
    if (written === null) continue;
    const problem = textChartProblem(written.text, written.where);
    if (problem !== null) return problem;
  }
  return null;
}

/** The same check for Markdown that does not arrive as an op: a new document's text. */
export function textChartProblem(text: string, where: string): string | null {
  for (const fence of chartFences(text)) {
    const parsed = parseChart(fence.source);
    if (!parsed.ok) {
      return (
        `Chart ${fence.index} in ${where} cannot be drawn: ${parsed.error}. ` +
        'Nothing was written; fix the ```chart fence and send the batch again.'
      );
    }
  }
  return null;
}

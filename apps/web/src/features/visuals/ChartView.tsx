import {
  layoutChart,
  parseChart,
  planCounts,
  withPlanDefaults,
  type ChartSpec,
  type PlanSource,
  type Row,
} from '@schematic/charts';
import type { PlanDoc } from '@schematic/schema';
import { useEffect, useMemo, useState } from 'react';

import { formatLocale, useT } from '@/i18n';
import { currentAccessToken, plans } from '@/lib/api';
import { useDocumentMotion } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { vocabularies } from '@/lib/vocabulary';

import { ChartSvg } from './ChartSvg';
import { useShown, useWidth } from './use-shown';
import './visuals.css';

/** A document's tables, counted from 1, as rows by header; null when there is no such table. */
export type TableLookup = (index: number) => Row[] | null;

const MAX_WIDTH = 760;

/**
 * A ```chart fence, drawn. What it cannot draw it says, with the reason the
 * grammar gave, so whoever wrote it — a person or an agent — can fix it.
 */
export function ChartView({ source, tables }: { source: string; tables?: TableLookup }) {
  const t = useT();
  const parsed = useMemo(() => parseChart(source), [source]);
  if (!parsed.ok)
    return <FigureProblem title={t.editor.visuals.chartError} detail={parsed.error} />;
  return <ResolvedChart spec={parsed.spec} tables={tables} />;
}

function ResolvedChart({ spec, tables }: { spec: ChartSpec; tables?: TableLookup }) {
  const t = useT();
  const planSource = !Array.isArray(spec.data) && 'plan' in spec.data ? spec.data : null;
  const live = usePlanRows(planSource);

  let rows: Row[] | null = null;
  let problem: string | null = null;
  if (Array.isArray(spec.data)) rows = spec.data;
  else if ('table' in spec.data) {
    rows = tables?.(spec.data.table) ?? null;
    if (rows === null) problem = t.editor.visuals.tableMissing(spec.data.table);
  } else if (live.state === 'locked') problem = t.editor.visuals.locked;
  else if (live.state === 'missing') problem = t.editor.visuals.planMissing;
  else if (live.state === 'ready') rows = live.rows;

  if (problem !== null) {
    return (
      <FigureProblem
        title={spec.title ?? t.editor.visuals.chartError}
        detail={problem}
        // Not shared is not broken: said quietly, as the embed says it.
        quiet={live.state === 'locked'}
      />
    );
  }
  if (rows === null) {
    return <p className="my-3 text-xs text-ink-faint">{t.editor.visuals.loading}</p>;
  }
  return <ChartFigure spec={planSource === null ? spec : withPlanDefaults(spec)} rows={rows} />;
}

function ChartFigure({ spec, rows }: { spec: ChartSpec; rows: Row[] }) {
  const [ref, shown] = useShown<HTMLElement>();
  const width = useWidth(ref);
  const animate = useDocumentMotion();
  const scene = useMemo(
    () =>
      width === null
        ? null
        : layoutChart(spec, rows, {
            width: Math.max(240, Math.min(MAX_WIDTH, Math.floor(width))),
            locale: formatLocale(),
          }),
    [spec, rows, width],
  );
  return (
    <figure
      ref={ref}
      className={cn('visual-figure doc-motion my-4 select-none', shown && 'is-shown')}
      contentEditable={false}
    >
      {scene === null ? (
        <div style={{ height: spec.kind === 'pie' ? 300 : 320 }} />
      ) : (
        <ChartSvg scene={scene} animate={animate} />
      )}
      {spec.note ? (
        <figcaption className="mt-2 text-xs text-ink-muted">{spec.note}</figcaption>
      ) : null}
    </figure>
  );
}

export function FigureProblem({
  title,
  detail,
  quiet = false,
}: {
  title: string;
  detail: string;
  quiet?: boolean;
}) {
  return (
    <div
      className={cn(
        'my-3 rounded-md border px-3 py-2 text-xs',
        quiet ? 'border-rule bg-surface' : 'border-danger/30 bg-danger/5',
      )}
      contentEditable={false}
    >
      <p className="font-medium text-ink">{title}</p>
      <p className={cn('mt-1 break-words text-ink-muted', !quiet && 'font-mono')}>{detail}</p>
    </div>
  );
}

type Live = { state: 'idle' | 'loading' | 'locked' | 'missing' } | { state: 'ready'; rows: Row[] };

/**
 * Counts of a plan's parts, read when the chart is drawn. A shared link has no
 * session, and a share must never show another plan, so it does not ask.
 */
function usePlanRows(source: PlanSource | null): Live {
  const [live, setLive] = useState<Live>({ state: 'idle' });
  const key = source === null ? null : `${source.plan}|${source.by}|${source.within ?? ''}`;
  useEffect(() => {
    if (source === null) return;
    if (currentAccessToken() === null) {
      setLive({ state: 'locked' });
      return;
    }
    let current = true;
    setLive({ state: 'loading' });
    Promise.all([plans.read(source.plan), vocabularies.forPlan(source.plan).catch(() => null)])
      .then(([doc, words]) => {
        if (!current) return;
        const vocabulary = words?.vocabulary;
        const list =
          source.by === 'status'
            ? vocabulary?.statuses
            : source.by === 'kind'
              ? vocabulary?.kinds
              : undefined;
        const names = new Map((list ?? []).map((one) => [one.id, one.name]));
        setLive({
          state: 'ready',
          rows: planCounts(partsOf(doc), source, [...names.keys()], (id) => names.get(id) ?? id),
        });
      })
      .catch(() => current && setLive({ state: 'missing' }));
    return () => {
      current = false;
    };
    // `key` is the source, by value.
  }, [key]);
  return live;
}

function partsOf(doc: PlanDoc) {
  const parent = new Map<string, string>();
  for (const edge of doc.edges) if (edge.kind === 'contains') parent.set(edge.to, edge.from);
  return doc.nodes.map((node) => ({
    slug: node.slug,
    kind: node.kind,
    status: node.status,
    tags: node.tags,
    parent: parent.get(node.slug) ?? null,
  }));
}

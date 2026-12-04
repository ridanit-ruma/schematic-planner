import { bin, extent, max, min } from 'd3-array';
import {
  scaleBand,
  scaleLinear,
  scalePoint,
  scaleSqrt,
  scaleUtc,
  type ScaleBand,
  type ScaleLinear,
  type ScalePoint,
  type ScaleTime,
} from 'd3-scale';
import { arc as d3arc, area as d3area, line as d3line, pie as d3pie } from 'd3-shape';

import { toNumber } from './data.js';
import { fitText, numberFormat, textWidth } from './format.js';
import { measureKeys, type ChartSeries, type ChartSpec, type Row } from './spec.js';

/**
 * How a mark enters. `delay` is in milliseconds from the moment the chart is
 * shown; how long each kind of entrance lasts is the renderer's business.
 * `ox`/`oy` is the point a mark grows from: the baseline under a bar, the
 * centre of a dot.
 */
export type Entrance =
  | { type: 'rise' | 'grow' | 'pop'; delay: number; ox: number; oy: number }
  | { type: 'draw' | 'fade'; delay: number };

export type Mark =
  | {
      type: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
      rx?: number;
      enter?: Entrance;
      tip?: string;
    }
  | {
      type: 'path';
      d: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      enter?: Entrance;
      tip?: string;
    }
  | {
      type: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill: string;
      stroke?: string;
      enter?: Entrance;
      tip?: string;
    }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; dash?: string }
  | {
      type: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      fill: string;
      anchor: 'start' | 'middle' | 'end';
      weight?: number;
      baseline?: 'middle' | 'hanging' | 'alphabetic';
      rotate?: number;
      enter?: Entrance;
    };

/** A whole layer revealed at once: a pie swept round, an area wiped across. */
export type Reveal =
  | { type: 'sweep'; cx: number; cy: number; r: number; duration: number }
  | { type: 'wipe'; x: number; y: number; width: number; height: number; duration: number };

export interface Layer {
  role: 'grid' | 'axis' | 'data' | 'labels' | 'legend' | 'title';
  marks: Mark[];
  reveal?: Reveal;
}

export interface Scene {
  kind: ChartSpec['kind'];
  width: number;
  height: number;
  title?: string;
  layers: Layer[];
}

export interface Theme {
  text: string;
  muted: string;
  grid: string;
  axis: string;
  surface: string;
  palette: readonly string[];
  /** The two ends of a heatmap's scale, low to high. */
  heat: readonly [string, string];
}

/** Colours that read on the app's dark surfaces. */
export const DARK_THEME: Theme = {
  text: '#e6e7eb',
  muted: '#8a8f98',
  grid: '#2a2c33',
  axis: '#3a3d46',
  surface: '#16171b',
  palette: ['#7c86e8', '#3fb8a8', '#e3a33b', '#e06c8a', '#5aa9e6', '#9ccc65', '#b18ae8', '#ef8a5a'],
  heat: ['#1f2233', '#8b93f0'],
};

/** Colours that read on white or black, for SVG files that leave the app. */
export const NEUTRAL_THEME: Theme = {
  ...DARK_THEME,
  text: '#5f6470',
  muted: '#7d828c',
  grid: '#c9ccd3',
  axis: '#9aa0aa',
  surface: '#ffffff',
  heat: ['#dfe2f7', '#4b56c9'],
};

export interface SceneOptions {
  width?: number;
  height?: number;
  locale?: string;
  theme?: Theme;
}

const FONT = 11;
const TITLE = 13;

/**
 * Lays a chart out as plain shapes. Pure: no DOM and no clock, so the browser
 * draws the scene (and animates it) and the export writes it to an SVG file
 * from the same numbers.
 */
export function layoutChart(
  spec: ChartSpec,
  rows: readonly Row[],
  options: SceneOptions = {},
): Scene {
  const theme = options.theme ?? DARK_THEME;
  const width = options.width ?? 640;
  const height = options.height ?? (spec.kind === 'pie' ? 300 : 320);
  const ctx: Ctx = {
    spec,
    rows,
    theme,
    width,
    height,
    locale: options.locale,
    series: measureKeys(spec),
    top: spec.title ? 30 : 8,
  };
  const layers: Layer[] = [];
  if (spec.title) {
    layers.push({
      role: 'title',
      marks: [
        {
          type: 'text',
          x: 0,
          y: 14,
          text: fitText(spec.title, TITLE, width),
          size: TITLE,
          fill: theme.text,
          anchor: 'start',
          weight: 600,
        },
      ],
    });
  }
  switch (spec.kind) {
    case 'bar':
      layers.push(...bars(ctx));
      break;
    case 'line':
    case 'area':
      layers.push(...lines(ctx));
      break;
    case 'scatter':
      layers.push(...scatter(ctx));
      break;
    case 'pie':
      layers.push(...pie(ctx));
      break;
    case 'histogram':
      layers.push(...histogram(ctx));
      break;
    case 'heatmap':
      layers.push(...heatmap(ctx));
      break;
  }
  return { kind: spec.kind, width, height, title: spec.title, layers };
}

interface Ctx {
  spec: ChartSpec;
  rows: readonly Row[];
  theme: Theme;
  width: number;
  height: number;
  locale: string | undefined;
  series: ChartSeries[];
  top: number;
}

const color = (ctx: Ctx, index: number): string =>
  ctx.series[index]?.color ?? ctx.theme.palette[index % ctx.theme.palette.length] ?? '#7c86e8';
const label = (s: ChartSeries): string => s.label ?? s.key;
const text = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value);

/** Spreads `count` entrances over at most `total` ms, `step` apart at most. */
const stagger = (count: number, step: number, total = 900): number =>
  count <= 1 ? 0 : Math.min(step, total / (count - 1));

function legend(ctx: Ctx, items: { name: string; color: string }[]): Layer | null {
  const show = ctx.spec.legend ?? items.length > 1;
  if (!show || items.length === 0) return null;
  const marks: Mark[] = [];
  let x = 0;
  let y = ctx.height - 6;
  for (const item of items) {
    const w = 14 + textWidth(item.name, FONT) + 16;
    if (x > 0 && x + w > ctx.width) {
      x = 0;
      y += 16;
    }
    marks.push({ type: 'rect', x, y: y - 9, width: 10, height: 10, rx: 2, fill: item.color });
    marks.push({
      type: 'text',
      x: x + 14,
      y,
      text: item.name,
      size: FONT,
      fill: ctx.theme.muted,
      anchor: 'start',
    });
    x += w;
  }
  return { role: 'legend', marks };
}

/** Rows a legend takes at the foot, so the plot can stop above it. */
function legendHeight(ctx: Ctx, names: string[]): number {
  const show = ctx.spec.legend ?? names.length > 1;
  if (!show || names.length === 0) return 0;
  let lines = 1;
  let x = 0;
  for (const name of names) {
    const w = 14 + textWidth(name, FONT) + 16;
    if (x > 0 && x + w > ctx.width) {
      lines += 1;
      x = 0;
    }
    x += w;
  }
  return lines * 16 + 6;
}

interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function valueTicks(scale: ScaleLinear<number, number>, count: number): number[] {
  return scale.ticks(count);
}

/** The value axis: grid lines across the plot and labels beside them. */
function valueAxis(
  ctx: Ctx,
  scale: ScaleLinear<number, number>,
  frame: Frame,
  horizontal: boolean,
  fmt: (n: number) => string,
): Layer[] {
  const grid: Mark[] = [];
  const labels: Mark[] = [];
  const ticks = valueTicks(
    scale,
    horizontal ? Math.max(2, Math.floor((frame.right - frame.left) / 90)) : 5,
  );
  for (const tick of ticks) {
    const at = scale(tick);
    if (horizontal) {
      grid.push({
        type: 'line',
        x1: at,
        y1: frame.top,
        x2: at,
        y2: frame.bottom,
        stroke: ctx.theme.grid,
      });
      labels.push({
        type: 'text',
        x: at,
        y: frame.bottom + 14,
        text: fmt(tick),
        size: FONT,
        fill: ctx.theme.muted,
        anchor: 'middle',
      });
    } else {
      grid.push({
        type: 'line',
        x1: frame.left,
        y1: at,
        x2: frame.right,
        y2: at,
        stroke: ctx.theme.grid,
      });
      labels.push({
        type: 'text',
        x: frame.left - 6,
        y: at,
        text: fmt(tick),
        size: FONT,
        fill: ctx.theme.muted,
        anchor: 'end',
        baseline: 'middle',
      });
    }
  }
  return [
    { role: 'grid', marks: grid },
    { role: 'axis', marks: labels },
  ];
}

function axisTitles(ctx: Ctx, frame: Frame, horizontal: boolean): Mark[] {
  const marks: Mark[] = [];
  const xLabel = ctx.spec.axis?.x?.label;
  const yLabel = ctx.spec.axis?.y?.label;
  const valueLabel = horizontal ? xLabel : yLabel;
  const categoryLabel = horizontal ? yLabel : xLabel;
  if (valueLabel) {
    marks.push(
      horizontal
        ? {
            type: 'text',
            x: frame.right,
            y: frame.bottom + 30,
            text: valueLabel,
            size: FONT,
            fill: ctx.theme.muted,
            anchor: 'end',
          }
        : {
            type: 'text',
            x: 0,
            y: frame.top - 8,
            text: valueLabel,
            size: FONT,
            fill: ctx.theme.muted,
            anchor: 'start',
          },
    );
  }
  if (categoryLabel) {
    marks.push(
      horizontal
        ? {
            type: 'text',
            x: 0,
            y: frame.top - 8,
            text: categoryLabel,
            size: FONT,
            fill: ctx.theme.muted,
            anchor: 'start',
          }
        : {
            type: 'text',
            x: frame.right,
            y: frame.bottom + 30,
            text: categoryLabel,
            size: FONT,
            fill: ctx.theme.muted,
            anchor: 'end',
          },
    );
  }
  return marks;
}

function valueFormat(ctx: Ctx, axis: 'x' | 'y', compact: boolean): (n: number) => string {
  return numberFormat(ctx.spec.axis?.[axis]?.format ?? ctx.spec.format, ctx.locale, compact);
}

function domainOf(
  ctx: Ctx,
  axis: 'x' | 'y',
  values: number[],
  zero: boolean,
  pad = 0,
): [number, number] {
  const lo0 = min(values) ?? 0;
  const hi0 = max(values) ?? 1;
  // Points drawn on the frame's edge read as cut off; give them a margin.
  const lo = lo0 - (hi0 - lo0) * pad;
  const hi = hi0 + (hi0 - lo0) * pad;
  let from = ctx.spec.axis?.[axis]?.min ?? (zero ? Math.min(0, lo) : lo);
  let to = ctx.spec.axis?.[axis]?.max ?? (zero ? Math.max(0, hi) : hi);
  if (from === to) {
    from -= 1;
    to += 1;
  }
  return [from, to];
}

// ---------------------------------------------------------------- bar

function bars(ctx: Ctx): Layer[] {
  const { spec, rows, series } = ctx;
  const horizontal = spec.horizontal === true;
  const categories = rows.map((row) => text(row[spec.x ?? '']));
  const values = rows.map((row) => series.map((s) => toNumber(row[s.key]) ?? 0));
  const stacked = spec.stack === true && series.length > 1;

  const totals = stacked
    ? values.flatMap((vs) => [
        vs.filter((v) => v > 0).reduce((a, b) => a + b, 0),
        vs.filter((v) => v < 0).reduce((a, b) => a + b, 0),
      ])
    : values.flat();
  const fmt = valueFormat(ctx, horizontal ? 'x' : 'y', true);
  const domain = domainOf(ctx, horizontal ? 'x' : 'y', totals, true);
  const probe = scaleLinear().domain(domain).nice(5);
  const tickWidth = max(probe.ticks(5).map((t) => textWidth(fmt(t), FONT))) ?? 20;
  const categoryWidth = Math.min(160, (max(categories.map((c) => textWidth(c, FONT))) ?? 20) + 4);
  const legendH = legendHeight(ctx, series.map(label));
  const frame: Frame = {
    left: (horizontal ? categoryWidth : tickWidth) + 10,
    right: ctx.width - 4,
    top: ctx.top + (spec.axis?.y?.label || (horizontal && spec.axis?.y?.label) ? 16 : 6),
    bottom: ctx.height - legendH - 20 - (spec.axis?.x?.label ? 14 : 0),
  };
  const band = scaleBand<string>()
    .domain(categories.map((c, i) => `${i}`))
    .range(horizontal ? [frame.top, frame.bottom] : [frame.left, frame.right])
    .paddingInner(0.25)
    .paddingOuter(0.15);
  const inner = scaleBand<number>()
    .domain(series.map((_, i) => i))
    .range([0, band.bandwidth()])
    .paddingInner(0.08);
  const value = scaleLinear()
    .domain(domain)
    .nice(5)
    .range(horizontal ? [frame.left, frame.right] : [frame.bottom, frame.top]);
  const base = value(Math.max(domain[0], Math.min(0, domain[1])));
  const step = stagger(categories.length, 90);
  const tipFmt = numberFormat(spec.format, ctx.locale);

  const marks: Mark[] = [];
  values.forEach((vs, ci) => {
    const at = band(`${ci}`) ?? 0;
    let up = 0;
    let down = 0;
    vs.forEach((v, si) => {
      const s = series[si];
      if (s === undefined) return;
      let from: number;
      let to: number;
      let offset: number;
      let thickness: number;
      if (stacked) {
        const start = v >= 0 ? up : down;
        from = value(start);
        to = value(start + v);
        if (v >= 0) up += v;
        else down += v;
        offset = at;
        thickness = band.bandwidth();
      } else {
        from = base;
        to = value(v);
        offset = at + (inner(si) ?? 0);
        thickness = inner.bandwidth();
      }
      const lo = Math.min(from, to);
      const size = Math.abs(to - from);
      const delay = Math.round(ci * step + si * (stacked ? 120 : 30));
      const tip = `${categories[ci] ?? ''} · ${label(s)}: ${tipFmt(v)}`;
      marks.push(
        horizontal
          ? {
              type: 'rect',
              x: lo,
              y: offset,
              width: size,
              height: thickness,
              rx: 2,
              fill: color(ctx, si),
              enter: { type: 'grow', delay, ox: from, oy: offset },
              tip,
            }
          : {
              type: 'rect',
              x: offset,
              y: lo,
              width: thickness,
              height: size,
              rx: 2,
              fill: color(ctx, si),
              enter: { type: 'rise', delay, ox: offset, oy: from },
              tip,
            },
      );
    });
  });

  const categoryMarks: Mark[] = categories.map((c, i) => {
    const mid = (band(`${i}`) ?? 0) + band.bandwidth() / 2;
    return horizontal
      ? {
          type: 'text',
          x: frame.left - 6,
          y: mid,
          text: fitText(c, FONT, categoryWidth),
          size: FONT,
          fill: ctx.theme.muted,
          anchor: 'end',
          baseline: 'middle',
        }
      : {
          type: 'text',
          x: mid,
          y: frame.bottom + 14,
          text: fitText(c, FONT, band.step()),
          size: FONT,
          fill: ctx.theme.muted,
          anchor: 'middle',
        };
  });
  const baseline: Mark = horizontal
    ? { type: 'line', x1: base, y1: frame.top, x2: base, y2: frame.bottom, stroke: ctx.theme.axis }
    : { type: 'line', x1: frame.left, y1: base, x2: frame.right, y2: base, stroke: ctx.theme.axis };

  const layers = valueAxis(ctx, value, frame, horizontal, fmt);
  layers.push({
    role: 'axis',
    marks: [...categoryMarks, baseline, ...axisTitles(ctx, frame, horizontal)],
  });
  layers.push({ role: 'data', marks });
  const key = legend(
    ctx,
    series.map((s, i) => ({ name: label(s), color: color(ctx, i) })),
  );
  if (key) layers.push(key);
  return layers;
}

// ---------------------------------------------------------------- line, area

type XScale =
  | { type: 'linear'; scale: ScaleLinear<number, number>; at: (row: Row) => number | null }
  | { type: 'time'; scale: ScaleTime<number, number>; at: (row: Row) => number | null }
  | { type: 'point'; scale: ScalePoint<string>; at: (row: Row) => number | null };

const ISO_DATE = /^\d{4}-\d{2}(-\d{2}([T ][\d:.]+Z?)?)?$/;

/** Numbers along x if every x is one, dates if every x is an ISO date, else categories. */
function xScale(ctx: Ctx, frame: Frame): XScale {
  const key = ctx.spec.x ?? '';
  const raw = ctx.rows.map((row) => row[key]);
  if (
    raw.length > 0 &&
    raw.every(
      (v) =>
        typeof v === 'number' ||
        (typeof v === 'string' && toNumber(v) !== null && !ISO_DATE.test(v)),
    )
  ) {
    const values = raw.map((v) => toNumber(v) ?? 0);
    const scale = scaleLinear()
      .domain(domainOf(ctx, 'x', values, false, ctx.spec.kind === 'scatter' ? 0.04 : 0))
      .range([frame.left, frame.right]);
    // A line runs edge to edge over its own range; only points want room around them.
    const free = ctx.spec.axis?.x?.min === undefined && ctx.spec.axis?.x?.max === undefined;
    if (ctx.spec.kind === 'scatter' && free) scale.nice(5);
    return {
      type: 'linear',
      scale,
      at: (row) => {
        const n = toNumber(row[key]);
        return n === null ? null : scale(n);
      },
    };
  }
  if (raw.length > 0 && raw.every((v) => typeof v === 'string' && ISO_DATE.test(v))) {
    const time = (v: unknown): number =>
      Date.parse(String(v).length === 7 ? `${String(v)}-01` : String(v));
    const [lo, hi] = extent(raw.map(time)) as [number, number];
    const scale = scaleUtc()
      .domain([new Date(lo), new Date(hi === lo ? lo + 86_400_000 : hi)])
      .range([frame.left, frame.right]);
    return {
      type: 'time',
      scale,
      at: (row) => {
        const t = time(row[key]);
        return Number.isNaN(t) ? null : scale(new Date(t));
      },
    };
  }
  const names = raw.map(text);
  const scale = scalePoint<string>()
    .domain(names.map((_, i) => `${i}`))
    .range([frame.left, frame.right])
    .padding(0.3);
  const index = new Map<Row, number>(ctx.rows.map((row, i) => [row, i]));
  return { type: 'point', scale, at: (row) => scale(`${index.get(row) ?? 0}`) ?? null };
}

function xAxis(ctx: Ctx, x: XScale, frame: Frame): Mark[] {
  const marks: Mark[] = [];
  const room = frame.right - frame.left;
  if (x.type === 'point') {
    const names = ctx.rows.map((row) => text(row[ctx.spec.x ?? '']));
    const step = x.scale.step();
    const every = Math.max(
      1,
      Math.ceil((max(names.map((n) => textWidth(n, FONT))) ?? 20) / Math.max(step, 1)),
    );
    names.forEach((name, i) => {
      if (i % every !== 0) return;
      marks.push({
        type: 'text',
        x: x.scale(`${i}`) ?? 0,
        y: frame.bottom + 14,
        text: fitText(name, FONT, step * every),
        size: FONT,
        fill: ctx.theme.muted,
        anchor: 'middle',
      });
    });
    return marks;
  }
  const count = Math.max(2, Math.floor(room / 90));
  if (x.type === 'time') {
    const fmt = x.scale.tickFormat(count);
    for (const tick of x.scale.ticks(count)) {
      marks.push({
        type: 'text',
        x: x.scale(tick),
        y: frame.bottom + 14,
        text: fmt(tick),
        size: FONT,
        fill: ctx.theme.muted,
        anchor: edgeAnchor(x.scale(tick), frame),
      });
    }
    return marks;
  }
  const fmt = valueFormat(ctx, 'x', true);
  for (const tick of x.scale.ticks(count)) {
    marks.push({
      type: 'text',
      x: x.scale(tick),
      y: frame.bottom + 14,
      text: fmt(tick),
      size: FONT,
      fill: ctx.theme.muted,
      anchor: edgeAnchor(x.scale(tick), frame),
    });
  }
  return marks;
}

/** A label at either end of the axis leans inward, clear of the value axis and the edge. */
function edgeAnchor(at: number, frame: Frame): 'start' | 'middle' | 'end' {
  if (at < frame.left + 16) return 'start';
  if (at > frame.right - 16) return 'end';
  return 'middle';
}

function lines(ctx: Ctx): Layer[] {
  const { spec, series } = ctx;
  const isArea = spec.kind === 'area';
  const stacked = isArea && spec.stack === true && series.length > 1;
  const valuesOf = (row: Row): number[] => series.map((s) => toNumber(row[s.key]) ?? 0);
  const all = stacked
    ? ctx.rows.map((row) => valuesOf(row).reduce((a, b) => a + Math.max(0, b), 0))
    : ctx.rows.flatMap((row) =>
        series.map((s) => toNumber(row[s.key])).filter((v): v is number => v !== null),
      );
  const fmt = valueFormat(ctx, 'y', true);
  const domain = domainOf(ctx, 'y', all, isArea);
  const probe = scaleLinear().domain(domain).nice(5);
  const tickWidth = max(probe.ticks(5).map((t) => textWidth(fmt(t), FONT))) ?? 20;
  const legendH = legendHeight(ctx, series.map(label));
  const frame: Frame = {
    left: tickWidth + 10,
    right: ctx.width - 12,
    top: ctx.top + (spec.axis?.y?.label ? 16 : 6),
    bottom: ctx.height - legendH - 20 - (spec.axis?.x?.label ? 14 : 0),
  };
  const y = scaleLinear().domain(domain).nice(5).range([frame.bottom, frame.top]);
  const x = xScale(ctx, frame);
  const rows = [...ctx.rows]
    .filter((row) => x.at(row) !== null)
    .sort((a, b) => (x.at(a) ?? 0) - (x.at(b) ?? 0));
  const tipFmt = numberFormat(spec.format, ctx.locale);
  const DRAW = 900;
  const span = Math.max(1, frame.right - frame.left);

  const data: Mark[] = [];
  const points: Mark[] = [];
  const floor = rows.map(() => 0);
  series.forEach((s, si) => {
    const pts = rows
      .map((row, ri) => {
        const v = toNumber(row[s.key]);
        if (v === null) return null;
        const lo = stacked ? (floor[ri] ?? 0) : Math.min(0, Math.max(domain[0], 0));
        const hi = stacked ? lo + Math.max(0, v) : v;
        if (stacked) floor[ri] = hi;
        return {
          row,
          x: x.at(row) ?? 0,
          y0: y(stacked ? lo : Math.max(domain[0], Math.min(0, domain[1]))),
          y1: y(hi),
          v,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
    if (isArea) {
      const shape = d3area<(typeof pts)[number]>()
        .x((p) => p.x)
        .y0((p) => p.y0)
        .y1((p) => p.y1);
      data.push({ type: 'path', d: shape(pts) ?? '', fill: color(ctx, si), opacity: 0.28 });
    }
    const path = d3line<(typeof pts)[number]>()
      .x((p) => p.x)
      .y((p) => p.y1);
    data.push({
      type: 'path',
      d: path(pts) ?? '',
      stroke: color(ctx, si),
      strokeWidth: 2,
      fill: 'none',
      enter: isArea ? undefined : { type: 'draw', delay: si * 120 },
    });
    if (pts.length <= 60) {
      for (const p of pts) {
        points.push({
          type: 'circle',
          cx: p.x,
          cy: p.y1,
          r: 3,
          fill: color(ctx, si),
          stroke: ctx.theme.surface,
          enter: {
            type: 'pop',
            delay: Math.round(si * 120 + ((p.x - frame.left) / span) * DRAW),
            ox: p.x,
            oy: p.y1,
          },
          tip: `${text(p.row[spec.x ?? ''])} · ${label(s)}: ${tipFmt(p.v)}`,
        });
      }
    }
  });

  const layers = valueAxis(ctx, y, frame, false, fmt);
  layers.push({
    role: 'axis',
    marks: [
      ...xAxis(ctx, x, frame),
      {
        type: 'line',
        x1: frame.left,
        y1: frame.bottom,
        x2: frame.right,
        y2: frame.bottom,
        stroke: ctx.theme.axis,
      },
      ...axisTitles(ctx, frame, false),
    ],
  });
  layers.push({
    role: 'data',
    marks: data,
    reveal: isArea
      ? {
          type: 'wipe',
          x: frame.left - 4,
          y: frame.top - 4,
          width: frame.right - frame.left + 8,
          height: frame.bottom - frame.top + 8,
          duration: DRAW,
        }
      : undefined,
  });
  layers.push({ role: 'labels', marks: points });
  const key = legend(
    ctx,
    series.map((s, i) => ({ name: label(s), color: color(ctx, i) })),
  );
  if (key) layers.push(key);
  return layers;
}

// ---------------------------------------------------------------- scatter

function scatter(ctx: Ctx): Layer[] {
  const { spec, series } = ctx;
  const ys = ctx.rows.flatMap((row) =>
    series.map((s) => toNumber(row[s.key])).filter((v): v is number => v !== null),
  );
  const fmt = valueFormat(ctx, 'y', true);
  const domain = domainOf(ctx, 'y', ys, false, 0.06);
  const yScale = scaleLinear().domain(domain);
  if (spec.axis?.y?.min === undefined && spec.axis?.y?.max === undefined) yScale.nice(5);
  const tickWidth = max(yScale.ticks(5).map((t) => textWidth(fmt(t), FONT))) ?? 20;
  const legendH = legendHeight(ctx, series.map(label));
  const frame: Frame = {
    left: tickWidth + 10,
    right: ctx.width - 12,
    top: ctx.top + (spec.axis?.y?.label ? 16 : 10),
    bottom: ctx.height - legendH - 20 - (spec.axis?.x?.label ? 14 : 0),
  };
  yScale.range([frame.bottom, frame.top]);
  const x = xScale(ctx, frame);
  const sizes =
    spec.size === undefined
      ? []
      : ctx.rows
          .map((row) => toNumber(row[spec.size ?? '']))
          .filter((v): v is number => v !== null);
  const radius = scaleSqrt()
    .domain([0, max(sizes) ?? 1])
    .range([3, 18]);
  const tipFmt = numberFormat(spec.format, ctx.locale);

  const dots: { mark: Extract<Mark, { type: 'circle' }>; x: number }[] = [];
  series.forEach((s, si) => {
    for (const row of ctx.rows) {
      const cx = x.at(row);
      const v = toNumber(row[s.key]);
      if (cx === null || v === null) continue;
      const cy = yScale(v);
      const sz = spec.size === undefined ? null : toNumber(row[spec.size]);
      const r = sz === null ? 4 : radius(Math.max(0, sz));
      const name = text(row[spec.x ?? '']);
      dots.push({
        x: cx,
        mark: {
          type: 'circle',
          cx,
          cy,
          r,
          fill: color(ctx, si),
          stroke: ctx.theme.surface,
          tip: `${series.length > 1 ? `${label(s)} · ` : ''}${name}, ${tipFmt(v)}${sz === null ? '' : ` (${tipFmt(sz)})`}`,
        },
      });
    }
  });
  const step = stagger(dots.length, 30, 800);
  dots
    .sort((a, b) => a.x - b.x)
    .forEach((dot, i) => {
      dot.mark.enter = {
        type: 'pop',
        delay: Math.round(i * step),
        ox: dot.mark.cx,
        oy: dot.mark.cy,
      };
    });

  const layers = valueAxis(ctx, yScale, frame, false, fmt);
  layers.push({
    role: 'axis',
    marks: [
      ...xAxis(ctx, x, frame),
      {
        type: 'line',
        x1: frame.left,
        y1: frame.bottom,
        x2: frame.right,
        y2: frame.bottom,
        stroke: ctx.theme.axis,
      },
      ...axisTitles(ctx, frame, false),
    ],
  });
  layers.push({
    role: 'data',
    marks: dots.map((d) => ({ ...d.mark, fill: withAlpha(d.mark.fill, spec.size ? 0.75 : 1) })),
  });
  const key = legend(
    ctx,
    series.map((s, i) => ({ name: label(s), color: color(ctx, i) })),
  );
  if (key && series.length > 1) layers.push(key);
  return layers;
}

function withAlpha(hex: string, alpha: number): string {
  if (alpha >= 1 || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`;
}

// ---------------------------------------------------------------- pie

function pie(ctx: Ctx): Layer[] {
  const { spec, theme } = ctx;
  const s = ctx.series[0];
  const key = s?.key ?? '';
  const slices = ctx.rows
    .map((row, i) => ({
      name: text(row[spec.x ?? '']),
      value: Math.max(0, toNumber(row[key]) ?? 0),
      i,
    }))
    .filter((slice) => slice.value > 0);
  const total = slices.reduce((a, b) => a + b.value, 0);
  const fmt = numberFormat(spec.format, ctx.locale);
  const pct = numberFormat({ style: 'percent', maximumFractionDigits: 1 }, ctx.locale);

  const plotH = ctx.height - ctx.top - 8;
  const r = Math.max(20, Math.min(plotH / 2, ctx.width / 4));
  const cx = r + 4;
  const cy = ctx.top + plotH / 2 + 4;
  const inner = (spec.hole ?? 0) * r;
  const arcs = d3pie<(typeof slices)[number]>()
    .sort(null)
    .value((slice) => slice.value)(slices);
  const shape = d3arc<(typeof arcs)[number]>()
    .innerRadius(inner)
    .outerRadius(r)
    .padAngle(slices.length > 1 ? 0.012 : 0);
  const sliceColor = (i: number): string => theme.palette[i % theme.palette.length] ?? '#7c86e8';

  const data: Mark[] = arcs.map((a) => ({
    type: 'path',
    d: shape(a) ?? '',
    fill: sliceColor(a.data.i),
    tip: `${a.data.name}: ${fmt(a.data.value)} (${pct(a.data.value / (total || 1))})`,
  }));
  const labels: Mark[] = [];
  const mid = (inner + r) / 2;
  for (const a of arcs) {
    if (a.endAngle - a.startAngle < 0.35) continue;
    const angle = (a.startAngle + a.endAngle) / 2;
    labels.push({
      type: 'text',
      x: cx + Math.sin(angle) * mid,
      y: cy - Math.cos(angle) * mid,
      text: pct(a.data.value / (total || 1)),
      size: FONT,
      fill: '#ffffff',
      anchor: 'middle',
      baseline: 'middle',
      weight: 600,
      enter: { type: 'fade', delay: 750 },
    });
  }
  if (inner > 30) {
    labels.push({
      type: 'text',
      x: cx,
      y: cy - 2,
      text: fmt(total),
      size: TITLE,
      fill: theme.text,
      anchor: 'middle',
      baseline: 'middle',
      weight: 600,
      enter: { type: 'fade', delay: 750 },
    });
    if (s?.label) {
      labels.push({
        type: 'text',
        x: cx,
        y: cy + 15,
        text: fitText(s.label, FONT, inner * 1.6),
        size: FONT,
        fill: theme.muted,
        anchor: 'middle',
        baseline: 'middle',
        enter: { type: 'fade', delay: 750 },
      });
    }
  }

  // The legend beside the pie: every slice by name, its value and its share.
  const legendMarks: Mark[] = [];
  if (spec.legend !== false) {
    const lx = cx + r + 28;
    const room = Math.min(ctx.width - lx, 300);
    const right = lx + room;
    const lineH = 18;
    const shown = slices.slice(0, Math.max(1, Math.floor(plotH / lineH)));
    let ly = cy - ((shown.length - 1) * lineH) / 2;
    shown.forEach((slice, n) => {
      legendMarks.push({
        type: 'rect',
        x: lx,
        y: ly - 5,
        width: 10,
        height: 10,
        rx: 2,
        fill: sliceColor(slice.i),
        enter: { type: 'fade', delay: 120 + n * 60 },
      });
      const value = `${fmt(slice.value)} · ${pct(slice.value / (total || 1))}`;
      const valueW = textWidth(value, FONT);
      legendMarks.push({
        type: 'text',
        x: lx + 16,
        y: ly,
        text: fitText(slice.name, FONT, Math.max(30, room - valueW - 30)),
        size: FONT,
        fill: theme.text,
        anchor: 'start',
        baseline: 'middle',
        enter: { type: 'fade', delay: 120 + n * 60 },
      });
      legendMarks.push({
        type: 'text',
        x: right - 2,
        y: ly,
        text: value,
        size: FONT,
        fill: theme.muted,
        anchor: 'end',
        baseline: 'middle',
        enter: { type: 'fade', delay: 120 + n * 60 },
      });
      ly += lineH;
    });
  }
  return [
    {
      role: 'data',
      marks: data.map((m) => (m.type === 'path' ? { ...m, d: translate(m.d, cx, cy) } : m)),
      reveal: { type: 'sweep', cx, cy, r: r + 2, duration: 900 },
    },
    { role: 'labels', marks: labels },
    { role: 'legend', marks: legendMarks },
  ];
}

/** d3-shape draws arcs about the origin; the scene has no groups to move them. */
function translate(d: string, dx: number, dy: number): string {
  // Arc paths from d3 use M, L, A and Z with absolute coordinates.
  return d.replace(/([MLA])([^MLAZ]*)/g, (_, cmd: string, args: string) => {
    const n = args
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (cmd === 'A') {
      const out: number[] = [];
      for (let i = 0; i + 6 < n.length + 1; i += 7) {
        out.push(
          n[i] ?? 0,
          n[i + 1] ?? 0,
          n[i + 2] ?? 0,
          n[i + 3] ?? 0,
          n[i + 4] ?? 0,
          (n[i + 5] ?? 0) + dx,
          (n[i + 6] ?? 0) + dy,
        );
      }
      return `A${out.map(round).join(',')}`;
    }
    const out: number[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push((n[i] ?? 0) + dx, (n[i + 1] ?? 0) + dy);
    return `${cmd}${out.map(round).join(',')}`;
  });
}

const round = (n: number): number => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- histogram

function histogram(ctx: Ctx): Layer[] {
  const { spec } = ctx;
  const key = spec.value ?? ctx.series[0]?.key ?? '';
  const values = ctx.rows.map((row) => toNumber(row[key])).filter((v): v is number => v !== null);
  const [lo, hi] = extent(values) as [number | undefined, number | undefined];
  const domainX = scaleLinear()
    .domain([lo ?? 0, hi === lo ? (hi ?? 0) + 1 : (hi ?? 1)])
    .nice(5);
  const binner = bin()
    .domain(domainX.domain() as [number, number])
    .thresholds(spec.bins ?? Math.max(2, Math.ceil(Math.log2(Math.max(1, values.length)) + 1)));
  const buckets = binner(values);
  const fmtCount = numberFormat(undefined, ctx.locale, true);
  const top = max(buckets, (b) => b.length) ?? 1;
  const y = scaleLinear().domain([0, top]).nice(5);
  const tickWidth = max(y.ticks(5).map((t) => textWidth(fmtCount(t), FONT))) ?? 20;
  const frame: Frame = {
    left: tickWidth + 10,
    right: ctx.width - 12,
    top: ctx.top + (spec.axis?.y?.label ? 16 : 6),
    bottom: ctx.height - 20 - (spec.axis?.x?.label ? 14 : 0),
  };
  y.range([frame.bottom, frame.top]);
  const x = domainX.range([frame.left, frame.right]);
  const step = stagger(buckets.length, 70);
  const fmtX = valueFormat(ctx, 'x', true);
  const marks: Mark[] = buckets.map((b, i) => {
    const x0 = x(b.x0 ?? 0) + 1;
    const x1 = x(b.x1 ?? 0) - 1;
    return {
      type: 'rect',
      x: x0,
      y: y(b.length),
      width: Math.max(0, x1 - x0),
      height: frame.bottom - y(b.length),
      rx: 1,
      fill: color(ctx, 0),
      enter: { type: 'rise', delay: Math.round(i * step), ox: x0, oy: frame.bottom },
      tip: `${fmtX(b.x0 ?? 0)} – ${fmtX(b.x1 ?? 0)}: ${b.length}`,
    };
  });
  const xTicks: Mark[] = x
    .ticks(Math.max(2, Math.floor((frame.right - frame.left) / 80)))
    .map((t) => ({
      type: 'text',
      x: x(t),
      y: frame.bottom + 14,
      text: fmtX(t),
      size: FONT,
      fill: ctx.theme.muted,
      anchor: 'middle',
    }));
  const layers = valueAxis(ctx, y, frame, false, fmtCount);
  layers.push({
    role: 'axis',
    marks: [
      ...xTicks,
      {
        type: 'line',
        x1: frame.left,
        y1: frame.bottom,
        x2: frame.right,
        y2: frame.bottom,
        stroke: ctx.theme.axis,
      },
      ...axisTitles(ctx, frame, false),
    ],
  });
  layers.push({ role: 'data', marks });
  return layers;
}

// ---------------------------------------------------------------- heatmap

function heatmap(ctx: Ctx): Layer[] {
  const { spec, theme } = ctx;
  const xs = unique(ctx.rows.map((row) => text(row[spec.x ?? ''])));
  const ys = unique(ctx.rows.map((row) => text(row[spec.y ?? ''])));
  const values = ctx.rows
    .map((row) => toNumber(row[spec.value ?? '']))
    .filter((v): v is number => v !== null);
  const [lo, hi] = extent(values) as [number | undefined, number | undefined];
  const rowWidth = Math.min(140, (max(ys.map((y) => textWidth(y, FONT))) ?? 20) + 4);
  const frame: Frame = {
    left: rowWidth + 10,
    right: ctx.width - 4,
    top: ctx.top + 6,
    bottom: ctx.height - 46,
  };
  const bx: ScaleBand<string> = scaleBand<string>()
    .domain(xs)
    .range([frame.left, frame.right])
    .padding(0.06);
  const by: ScaleBand<string> = scaleBand<string>()
    .domain(ys)
    .range([frame.top, frame.bottom])
    .padding(0.06);
  const heat = scaleLinear<string>()
    .domain([lo ?? 0, hi === lo ? (hi ?? 0) + 1 : (hi ?? 1)])
    .range([theme.heat[0], theme.heat[1]]);
  const fmt = numberFormat(spec.format, ctx.locale);
  const fmtShort = numberFormat(spec.format, ctx.locale, true);
  const step = stagger(xs.length + ys.length, 45, 800);
  const cells: Mark[] = [];
  const labels: Mark[] = [];
  for (const row of ctx.rows) {
    const cx = text(row[spec.x ?? '']);
    const cy = text(row[spec.y ?? '']);
    const v = toNumber(row[spec.value ?? '']);
    const x = bx(cx);
    const y = by(cy);
    if (x === undefined || y === undefined || v === null) continue;
    const delay = Math.round((xs.indexOf(cx) + ys.indexOf(cy)) * step);
    cells.push({
      type: 'rect',
      x,
      y,
      width: bx.bandwidth(),
      height: by.bandwidth(),
      rx: 2,
      fill: heat(v),
      enter: { type: 'fade', delay },
      tip: `${cy} · ${cx}: ${fmt(v)}`,
    });
    const label = fmtShort(v);
    if (bx.bandwidth() > textWidth(label, FONT) + 6 && by.bandwidth() > FONT + 4) {
      const strong = (v - (lo ?? 0)) / ((hi ?? 1) - (lo ?? 0) || 1) > 0.55;
      labels.push({
        type: 'text',
        x: x + bx.bandwidth() / 2,
        y: y + by.bandwidth() / 2,
        text: label,
        size: FONT,
        fill: strong ? '#ffffff' : theme.muted,
        anchor: 'middle',
        baseline: 'middle',
        enter: { type: 'fade', delay: delay + 150 },
      });
    }
  }
  const axis: Mark[] = [
    ...xs.map((x): Mark => ({
      type: 'text',
      x: (bx(x) ?? 0) + bx.bandwidth() / 2,
      y: frame.bottom + 14,
      text: fitText(x, FONT, bx.step()),
      size: FONT,
      fill: theme.muted,
      anchor: 'middle',
    })),
    ...ys.map((y): Mark => ({
      type: 'text',
      x: frame.left - 6,
      y: (by(y) ?? 0) + by.bandwidth() / 2,
      text: fitText(y, FONT, rowWidth),
      size: FONT,
      fill: theme.muted,
      anchor: 'end',
      baseline: 'middle',
    })),
  ];
  // The scale: low to high, with its two ends written out.
  const scaleMarks: Mark[] = [];
  const stops = 24;
  const sw = Math.min(160, (frame.right - frame.left) / 2);
  const sx = frame.right - sw;
  const sy = ctx.height - 4;
  for (let i = 0; i < stops; i++) {
    const v = (lo ?? 0) + (((hi ?? 1) - (lo ?? 0)) * i) / (stops - 1);
    scaleMarks.push({
      type: 'rect',
      x: sx + (sw / stops) * i,
      y: sy - 8,
      width: sw / stops + 0.5,
      height: 8,
      fill: heat(v),
    });
  }
  scaleMarks.push({
    type: 'text',
    x: sx - 6,
    y: sy,
    text: fmtShort(lo ?? 0),
    size: FONT,
    fill: theme.muted,
    anchor: 'end',
  });
  scaleMarks.push({
    type: 'text',
    x: frame.left,
    y: sy,
    text: spec.axis?.x?.label ?? '',
    size: FONT,
    fill: theme.muted,
    anchor: 'start',
  });
  scaleMarks.push({
    type: 'text',
    x: frame.right,
    y: sy - 12,
    text: fmtShort(hi ?? 0),
    size: FONT,
    fill: theme.muted,
    anchor: 'end',
  });
  return [
    { role: 'axis', marks: axis },
    { role: 'data', marks: cells },
    { role: 'labels', marks: labels },
    { role: 'legend', marks: scaleMarks },
  ];
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

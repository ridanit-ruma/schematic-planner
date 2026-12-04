import { DARK_THEME } from '@schematic/charts';
import type MermaidModule from 'mermaid';
import { useEffect, useId, useRef, useState } from 'react';

import { useT } from '@/i18n';
import { useDocumentMotion } from '@/lib/motion';
import { cn } from '@/lib/utils';

import { FigureProblem } from './ChartView';
import { useShown } from './use-shown';
import './visuals.css';

type Mermaid = typeof MermaidModule;

let loading: Promise<Mermaid> | null = null;

/**
 * Mermaid, loaded the first time a diagram is drawn: it is larger than the
 * rest of the editor together, and most documents never use it.
 */
function loadMermaid(): Promise<Mermaid> {
  loading ??= import('mermaid').then(({ default: mermaid }) => {
    const [p1, p2, p3, p4, p5, p6, p7, p8] = DARK_THEME.palette;
    mermaid.initialize({
      startOnLoad: false,
      // Labels are text, never HTML: a diagram reaches readers through share links.
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: 'inherit',
      themeVariables: {
        darkMode: true,
        background: 'transparent',
        fontSize: '14px',
        primaryColor: '#232532',
        primaryTextColor: DARK_THEME.text,
        primaryBorderColor: '#5e6ad2',
        secondaryColor: '#1f2a2b',
        secondaryTextColor: DARK_THEME.text,
        secondaryBorderColor: '#3fb8a8',
        tertiaryColor: '#2a2333',
        tertiaryTextColor: DARK_THEME.text,
        tertiaryBorderColor: '#b18ae8',
        lineColor: DARK_THEME.muted,
        textColor: DARK_THEME.text,
        mainBkg: '#232532',
        nodeBorder: '#5e6ad2',
        clusterBkg: '#1a1b22',
        clusterBorder: DARK_THEME.axis,
        edgeLabelBackground: '#16171b',
        noteBkgColor: '#2b2a1f',
        noteTextColor: DARK_THEME.text,
        noteBorderColor: '#e3a33b',
        actorBkg: '#232532',
        actorBorder: '#5e6ad2',
        actorTextColor: DARK_THEME.text,
        signalColor: DARK_THEME.muted,
        signalTextColor: DARK_THEME.text,
        pie1: p1,
        pie2: p2,
        pie3: p3,
        pie4: p4,
        pie5: p5,
        pie6: p6,
        pie7: p7,
        pie8: p8,
        pieStrokeColor: '#16171b',
        pieTitleTextColor: DARK_THEME.text,
        pieSectionTextColor: '#ffffff',
        pieLegendTextColor: DARK_THEME.text,
        xyChart: {
          backgroundColor: 'transparent',
          titleColor: DARK_THEME.text,
          xAxisLabelColor: DARK_THEME.muted,
          yAxisLabelColor: DARK_THEME.muted,
          xAxisLineColor: DARK_THEME.axis,
          yAxisLineColor: DARK_THEME.axis,
          xAxisTickColor: DARK_THEME.axis,
          yAxisTickColor: DARK_THEME.axis,
          plotColorPalette: DARK_THEME.palette.join(','),
        },
      },
    });
    return mermaid;
  });
  return loading;
}

// Mermaid keeps state while it renders; two renders at once trample each other.
let queue: Promise<unknown> = Promise.resolve();
function renderSerially(id: string, source: string): Promise<string> {
  const run = queue.then(async () => {
    const mermaid = await loadMermaid();
    const { svg } = await mermaid.render(id, source);
    return svg;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** The parts a diagram is made of, and its lines, by the classes Mermaid gives them. */
const PARTS =
  '.node, .cluster, .actor, .note, .task, .pieCircle, .mindmap-node, .section, .quadrant-point, .label-container';
const LINES =
  'path.flowchart-link, .edgePath path, .messageLine0, .messageLine1, .relation, .transition, path.link, .loopLine';

/**
 * Gives each part of a drawn diagram its turn: top to bottom, left to right,
 * the parts settle in, and each line is drawn once the parts have begun to.
 * The marks come off when each is done, so a dashed line is dashed again.
 */
function stage(svg: SVGSVGElement): void {
  const parts = [...svg.querySelectorAll<SVGGraphicsElement>(PARTS)];
  const placed = parts.map((part) => {
    let box = { x: 0, y: 0 };
    try {
      box = part.getBBox();
    } catch {
      // Not laid out (inside a hidden branch); it goes first.
    }
    const ctm = part.getCTM();
    return { part, x: box.x + (ctm?.e ?? 0), y: box.y + (ctm?.f ?? 0) };
  });
  placed.sort((a, b) => a.y - b.y || a.x - b.x);
  const step = parts.length <= 1 ? 0 : Math.min(70, 900 / (parts.length - 1));
  placed.forEach(({ part }, index) => mark(part, 'settle', index * step));
  const lines = [...svg.querySelectorAll<SVGGeometryElement>(LINES)];
  const start = Math.min(450, parts.length * step * 0.4);
  const lineStep = lines.length <= 1 ? 0 : Math.min(60, 700 / (lines.length - 1));
  lines.forEach((line, index) => {
    line.setAttribute('pathLength', '1');
    mark(line, 'draw', start + index * lineStep, () => line.removeAttribute('pathLength'));
  });
}

function mark(element: Element, enter: string, delay: number, done?: () => void): void {
  element.setAttribute('data-enter', enter);
  (element as SVGElement).style.animationDelay = `${Math.round(delay)}ms`;
  element.addEventListener(
    'animationend',
    (event) => {
      if (event.target !== element) return;
      element.removeAttribute('data-enter');
      done?.();
    },
    { once: false },
  );
}

/** A ```mermaid fence, drawn. A diagram Mermaid cannot read shows why. */
export function MermaidView({ source }: { source: string }) {
  const t = useT();
  const id = `mermaid-${useId().replace(/:/g, '')}`;
  const [ref, shown] = useShown<HTMLElement>();
  const animate = useDocumentMotion();
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(0);

  useEffect(() => {
    let current = true;
    // While someone types, wait for a pause rather than redrawing every key.
    const timer = setTimeout(() => {
      renderSerially(`${id}-${Date.now()}`, source)
        .then((svg) => {
          if (!current || host.current === null) return;
          host.current.innerHTML = svg;
          setError(null);
          setDrawn((count) => count + 1);
        })
        .catch((cause: unknown) => {
          if (!current) return;
          setError(cause instanceof Error ? cause.message : String(cause));
        });
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, source]);

  // Staged once, on the first drawing: an edit redraws without replaying.
  const staged = useRef(false);
  useEffect(() => {
    const svg = host.current?.querySelector('svg');
    if (!svg || staged.current || drawn === 0) return;
    staged.current = true;
    if (animate) stage(svg);
  }, [drawn, animate]);

  return (
    <figure
      ref={ref}
      className={cn('visual-figure mermaid-figure doc-motion my-4', shown && 'is-shown')}
      contentEditable={false}
    >
      {error !== null ? (
        <FigureProblem title={t.editor.visuals.diagramError} detail={error} />
      ) : null}
      <div ref={host} className={error !== null ? 'hidden' : undefined} />
    </figure>
  );
}

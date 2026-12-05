import {
  BaseEdge,
  EdgeLabelRenderer,
  useStore,
  useStoreApi,
  type EdgeProps,
  type InternalNode,
} from '@xyflow/react';
import { edgeNote, type Position } from '@schematic/schema';
import { memo, useRef, useState } from 'react';

import { sameItems, useSameItems } from '@/lib/same-items';
import { cn } from '@/lib/utils';

import {
  dragSegment,
  labelAt,
  movableSegments,
  pathOf,
  routeOf,
  sidePoint,
  sideRoute,
  type Side,
} from './edge-path';
import { snapValue } from './snap';
import { usePlanStore } from './store-context';
import type { PlanFlowEdge } from './types';
import { readGrid } from './use-grid';

/**
 * Line style is the relation. A reader can tell dependency from containment
 * without a legend lookup, the same way a schematic distinguishes a signal line
 * from a boundary.
 */
const STYLE: Record<string, { dash?: string; marker: boolean }> = {
  // The system's own movement, so it is the plainest, most legible line there
  // is. A dependency is drawn faintly dashed beside it: it says what must exist
  // first, which is a different claim from what calls what.
  flows_to: { marker: true },
  depends_on: { dash: '5 3', marker: true },
  contains: { dash: '6 4', marker: false },
  // Denser than a true dot: at 1.5px on a dark ground a sparse pattern reads as
  // a line that stops rather than one that continues.
  relates_to: { dash: '2 4', marker: false },
};

/**
 * When the note on a line is drawn, and when it is not.
 *
 * A card looks the same at every zoom and so does the writing on a line, so
 * what decides whether a note is drawn is room rather than taste: below this
 * much of it the letters are a smudge and the run is too short to hold them.
 *
 * A line too short to hold one keeps quiet and says what it carries in the
 * inspector instead, because the writing would be wider than the run it sits on.
 */
const NOTE_ZOOM = 0.55;
const NOTE_ROOM = 130;

/**
 * The note sits above the line rather than on it.
 *
 * Centred on the path, an opaque chip cuts the wire in two and the reader has
 * to reassemble it; a drawing annotates a wire beside it, not across it. Half
 * the chip's height plus a hair is enough to clear it.
 */
/** Pointer travel, in canvas units, before a grab on a line counts as a drag. */
const GRAB_SLOP = 3;

const NOTE_LIFT = 13;

const leavingCache = new WeakMap<
  readonly { id: string; source: string }[],
  Map<string, string[]>
>();
const NONE: readonly string[] = [];

/**
 * The ids of the lines leaving a node, sorted, worked out once per edge list.
 * Each line used to filter and sort the whole list itself, in a selector that
 * runs on every change to the store: a plan of a few hundred lines did that a
 * few hundred times over, every frame.
 */
function leaving(
  edges: readonly { id: string; source: string }[],
  from: string | undefined,
): readonly string[] {
  let bySource = leavingCache.get(edges);
  if (bySource === undefined) {
    bySource = new Map();
    for (const edge of edges) {
      const ids = bySource.get(edge.source);
      if (ids === undefined) bySource.set(edge.source, [edge.id]);
      else ids.push(edge.id);
    }
    for (const ids of bySource.values()) ids.sort();
    leavingCache.set(edges, bySource);
  }
  return (from === undefined ? undefined : bySource.get(from)) ?? NONE;
}

/** A node's box on the canvas, for a line that meets a side somebody chose. */
function boxOf(node: InternalNode | undefined) {
  // Unmeasured, it has no sides yet: the handle React Flow gives stands in until it does.
  const { width, height } = node?.measured ?? {};
  if (node === undefined || width === undefined || height === undefined) return null;
  const { x, y } = node.internals.positionAbsolute;
  return { x, y, width, height };
}

function Line({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<PlanFlowEdge>) {
  const from = data?.edge.from;
  // Everything a line reads from the plan, in one subscription and compared
  // item by item: the plan's store changes with every step of a drag, and a
  // large plan draws well over a hundred lines.
  const [arrivedAt, lit, alongside, amongThem, editable, selectEdge, routeEdge, hover] =
    usePlanStore(
      useSameItems(
        (state) =>
          [
            state.arrivals.get(id),
            state.related?.has(id) === true,
            leaving(state.edges, from).length,
            leaving(state.edges, from).indexOf(id),
            state.editable,
            state.selectEdge,
            state.routeEdge,
            state.hover,
          ] as const,
      ),
    );
  const room = Math.abs(targetX - sourceX) + Math.abs(targetY - sourceY);
  // A yes or no rather than the zoom itself: every step of a zoom would
  // otherwise draw every line again, when only the few crossing the threshold change.
  // One subscription for all a line reads from React Flow: a large plan draws
  // a hundred and more lines, and React Flow asks every subscriber again on
  // every change — each step of a drag included.
  const [legible, sourceNode, targetNode] = useStore(
    (state) =>
      [
        state.transform[2] >= NOTE_ZOOM && room * state.transform[2] >= NOTE_ROOM,
        state.nodeLookup.get(source),
        state.nodeLookup.get(target),
      ] as const,
    sameItems,
  );
  const flow = useStoreApi();
  // The shape while it is being dragged. The document hears once, at the end —
  // the same bargain as a node's position and a note's.
  const [held, setHeld] = useState<Position[] | null>(null);
  // One drag, one place to keep it. The old arrangement had three hit areas
  // overlapping and two refs kept apart so that a bend being moved was not also
  // read as the line being grabbed underneath it.
  const drag = useRef<{
    index: number;
    axis: 'x' | 'y';
    origin: number;
    /** Where the pointer was taken hold at, in screen pixels. */
    pointer: Position;
    route: Position[];
    moved: boolean;
  } | null>(null);

  const edgeData = data?.edge;
  // A dependency is drawn from what it needs, so its chosen sides swap ends with it.
  const reversed = edgeData?.kind === 'depends_on';
  const sourceChosen = (reversed ? edgeData?.toSide : edgeData?.fromSide) ?? null;
  const targetChosen = (reversed ? edgeData?.fromSide : edgeData?.toSide) ?? null;
  const sided = sourceChosen !== null || targetChosen !== null;
  const sourceBox = boxOf(sourceNode);
  const targetBox = boxOf(targetNode);
  const ends = {
    source:
      sourceChosen !== null && sourceBox !== null
        ? sidePoint(sourceBox, sourceChosen)
        : { x: sourceX, y: sourceY },
    target:
      targetChosen !== null && targetBox !== null
        ? sidePoint(targetBox, targetChosen)
        : { x: targetX, y: targetY },
    sourceSide: sourceChosen ?? (sourcePosition as Side),
    targetSide: targetChosen ?? (targetPosition as Side),
  };

  // One router, always. Drawing an untouched line with React Flow's smooth-step
  // and a touched one with this meant the shape changed the instant a line was
  // grabbed, for no reason the person dragging it could see. A line whose sides
  // somebody chose is the exception: it is drawn square between them, unbent.
  const chain: readonly Position[] = held ?? edgeData?.waypoints ?? [];
  const route = sided
    ? sideRoute(ends.source, ends.sourceSide, ends.target, ends.targetSide, [sourceBox, targetBox])
    : routeOf(ends.source, ends.sourceSide, ends.target, ends.targetSide, chain);
  const path = pathOf(route);

  /*
   * How many flows leave this node, and which of them this is.
   *
   * By the terminal they leave and not by the pair they join: three flows out
   * of one node into three different ones still share the corridor beside it,
   * and counting pairs left all three notes at the same fraction of their own
   * runs — which the gate caught as three notes, three overlapping. Ordered by
   * edge id so that two people looking at the same plan put them in the same
   * places.
   *
   * Read above as two numbers, compared one by one. A selector returning
   * `{ of, index }` is a fresh object every call, and zustand compares with
   * `Object.is` — so the component re-rendered for ever and the canvas drew
   * nothing at all. The gate's first section said so: `nodes render  0 nodes`.
   */
  const corridor = { of: Math.max(1, alongside), index: Math.max(0, amongThem) };

  const kind = data?.edge.kind ?? 'depends_on';
  const style = STYLE[kind] ?? STYLE['depends_on']!;
  const edge = data?.edge;

  // What sets a flow off and what it carries are the flow. Drawn on the line
  // rather than hidden in the inspector: reading the picture is the point, and
  // an arrow with nothing written on it says only that two things touch.
  const note = edge === undefined ? '' : edgeNote(edge);

  /*
   * On the line, worked out from the route that is drawn, every render.
   *
   * It used to be drawn at `edge.labelPosition` — a point ELK recorded when it
   * laid the plan out, through ELK's own channels and ports, and not the line
   * this file draws. Nothing reconciled the two, so on a freshly arranged
   * canvas every note floated clear of the flow it belonged to: it was sitting
   * on a line in a picture nobody sees. The guard against staleness could not
   * catch it either, because nothing had moved — the point was wrong the moment
   * it was written.
   *
   * Moving a run therefore moves the writing on it, with nothing carrying it:
   * the route changes and the answer changes with it.
   */
  const at = labelAt(route, corridor);
  const show = note !== '' && legible;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        className={cn('plan-dimmable', lit && 'plan-kin')}
        style={{
          // Accent still wins: "you are here" outranks what the line reports.
          stroke:
            selected === true || lit
              ? 'var(--accent)'
              : data?.stopped === true
                ? 'var(--status-blocked)'
                : 'var(--edge)',
          strokeWidth: selected === true ? 2 : lit ? 2 : 1.5,
          ...(style.dash !== undefined && { strokeDasharray: style.dash }),
        }}
        markerEnd={style.marker ? 'url(#schematic-arrow)' : undefined}
      />
      {/*
        One invisible hit area per run of the line that can actually be moved.

        Not the whole path: the runs that touch a card are pinned to their
        handles, and a hit area over them would be a control that does nothing.
        Leaving them bare is also how the cursor tells a reader which parts of a
        line move, before anything is clicked.

        `stroke` rather than `all` so only the run itself takes the pointer and
        not the box around it.
      */}
      {!editable || sided
        ? null
        : movableSegments(route).map((run) => (
            <path
              key={`run-${run.index}`}
              d={`M ${run.a.x},${run.a.y} L ${run.b.x},${run.b.y}`}
              fill="none"
              stroke="transparent"
              strokeWidth={16}
              className="plan-line-grip"
              style={{
                cursor: run.axis === 'x' ? 'col-resize' : 'row-resize',
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                // Panning the canvas and moving the run are the same gesture
                // otherwise, and the pane wins.
                event.stopPropagation();
                const committed = routeOf(
                  ends.source,
                  ends.sourceSide,
                  ends.target,
                  ends.targetSide,
                  edgeData?.waypoints ?? [],
                );
                drag.current = {
                  index: run.index,
                  axis: run.axis,
                  origin: run.axis === 'x' ? run.a.x : run.a.y,
                  pointer: { x: event.clientX, y: event.clientY },
                  route: committed,
                  moved: false,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const start = drag.current;
                if (start === null) return;
                const travelled =
                  (start.axis === 'x'
                    ? event.clientX - start.pointer.x
                    : event.clientY - start.pointer.y) / flow.getState().transform[2];
                // A click is a drag of no distance. Without this, taking hold of
                // a line to select it would also move it.
                if (!start.moved && Math.abs(travelled) < GRAB_SLOP) return;
                start.moved = true;

                const grid = readGrid();
                const loose = start.origin + travelled;
                const to = grid.on ? snapValue(loose, grid.step) : loose;
                // The writing is worked out from the route, so moving the
                // route moves it. Carrying it by hand was the old arrangement's
                // answer to a point that was stored somewhere else.
                setHeld(dragSegment(start.route, start.index, to));
              }}
              onPointerUp={() => {
                const start = drag.current;
                const shape = held;
                drag.current = null;
                setHeld(null);
                if (start === null) return;
                if (start.moved && shape !== null) {
                  routeEdge(id, shape);
                  return;
                }
                // A grab that never moved was a click. This surface swallows the
                // one React Flow would have turned into onEdgeClick, so the
                // selection it was going to make is made here instead.
                selectEdge(id);
              }}
            />
          ))}
      {/* Drawn over the line for as long as it takes to appear, then gone. The
          line itself keeps its own colour and dash pattern underneath. */}
      {arrivedAt === undefined ? null : (
        <path
          d={path}
          pathLength={1}
          className="plan-line-arrive"
          style={{ animationDelay: `${arrivedAt}ms` }}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
        />
      )}

      {!show ? null : (
        <EdgeLabelRenderer>
          <div
            role="button"
            tabIndex={0}
            data-edge={id}
            onClick={(event) => {
              // Otherwise the click reaches the pane behind and puts down what
              // it has just picked up.
              event.stopPropagation();
              selectEdge(id);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') selectEdge(id);
            }}
            onMouseEnter={() => hover(id, 'edge')}
            onMouseLeave={() => hover(null)}
            className={
              cn(
                'pointer-events-auto absolute cursor-pointer truncate rounded-sm border border-rule-strong',
                'plan-dimmable',
                lit && 'plan-kin',
                // Pointing at a line is asking what it carries, so it stops
                // being an excerpt.
                lit ? 'max-w-none border-accent text-ink' : 'max-w-52',
              ) +
              ' ' +
              // Level 4 rather than 3, and with a ground-coloured shadow: the
              // chip has to read as a plate laid over the drawing even where a
              // line runs directly behind it.
              'bg-surface-4 px-1.5 py-px text-2xs text-ink shadow-[0_0_0_2px_var(--ground)]'
            }
            style={{
              transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y - NOTE_LIFT}px)`,
            }}
          >
            {note}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const PlanEdgeLine = memo(Line);

/** One marker definition shared by every dependency edge. */
export function EdgeMarkers() {
  return (
    <svg className="pointer-events-none absolute size-0">
      <defs>
        <marker
          id="schematic-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--edge)" />
        </marker>
      </defs>
    </svg>
  );
}

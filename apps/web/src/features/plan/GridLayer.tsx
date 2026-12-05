import { useStore } from '@xyflow/react';
import { useEffect, useId, useState } from 'react';

/** How far the drawn grid is stretched or shrunk before it is drawn again at once. */
const STRETCH = 2;
/** How long a zoom has to rest before the grid is drawn again, crisp, at its new size. */
const SETTLE_MS = 150;

/**
 * The drafting grid: a fine division inside a coarse one, lines at whole
 * multiples of `step` in plan coordinates.
 *
 * React Flow's own background is a screen-sized pattern whose offset changes
 * as the canvas moves, so every frame of a pan painted the whole grid again —
 * a third of what panning a large plan cost. This one is its own layer, a
 * coarse cell larger than the screen: a pan only slides it by less than one
 * cell, and a zoom only stretches it, both of which the compositor does
 * without painting anything. Once a zoom rests, or has stretched the grid
 * more than twice over, it is drawn again at the new size.
 */
export function GridLayer({ step, coarse }: { step: number; coarse: number }) {
  // Per canvas: a page can hold several, each at its own zoom.
  const id = useId();
  const zoom = useStore((state) => state.transform[2]);
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);

  const [drawnAt, setDrawnAt] = useState(zoom);
  let drawn = drawnAt;
  if (zoom / drawn > STRETCH || zoom / drawn < 1 / STRETCH) {
    // Too far to stretch: drawn again in this same render, not a frame later.
    drawn = zoom;
    setDrawnAt(zoom);
  }
  useEffect(() => {
    if (zoom === drawnAt) return;
    const settle = setTimeout(() => setDrawnAt(zoom), SETTLE_MS);
    return () => clearTimeout(settle);
  }, [zoom, drawnAt]);

  const fine = step * drawn;
  const cell = fine * coarse;
  // Where the first coarse line left of and above the screen falls, so the
  // layer only ever moves by a fraction of a cell.
  const offset = useStore((state) => {
    const span = step * coarse * state.transform[2];
    const wrap = (at: number): number => (((at % span) + span) % span) - span;
    return `translate(${wrap(state.transform[0])}px, ${wrap(state.transform[1])}px)`;
  });

  return (
    <svg
      className="react-flow__background"
      // Large enough to cover the screen however far it is shrunk before it is drawn again.
      width={width * STRETCH + cell}
      height={height * STRETCH + cell}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        transform: `${offset} scale(${zoom / drawn})`,
        transformOrigin: '0 0',
        willChange: 'transform',
      }}
      aria-hidden
    >
      <defs>
        <Lines id={`${id}-fine`} gap={fine} color="var(--grid-fine)" />
        <Lines id={`${id}-coarse`} gap={cell} color="var(--grid-coarse)" />
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}-fine)`} />
      <rect width="100%" height="100%" fill={`url(#${id}-coarse)`} />
    </svg>
  );
}

/** One line on the left and one on the top of every cell, drawn mid-tile so neither is cut in half. */
function Lines({ id, gap, color }: { id: string; gap: number; color: string }) {
  return (
    <pattern
      id={id}
      width={gap}
      height={gap}
      patternUnits="userSpaceOnUse"
      patternTransform={`translate(${-gap / 2},${-gap / 2})`}
    >
      <path
        d={`M${gap / 2} 0 V${gap} M0 ${gap / 2} H${gap}`}
        stroke={color}
        strokeWidth={1}
        fill="none"
      />
    </pattern>
  );
}

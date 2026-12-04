import type { Entrance, Layer, Mark, Scene } from '@schematic/charts';
import { useId, type CSSProperties, type ReactNode } from 'react';

/** How a mark enters, as the attributes `visuals.css` animates by. */
function entrance(
  enter: Entrance | undefined,
  animate: boolean,
): {
  'data-enter'?: string;
  style?: CSSProperties;
} {
  if (!animate || enter === undefined) return {};
  const style: CSSProperties = { animationDelay: `${enter.delay}ms` };
  if (enter.type === 'rise' || enter.type === 'grow' || enter.type === 'pop') {
    style.transformOrigin = `${enter.ox}px ${enter.oy}px`;
  }
  return { 'data-enter': enter.type, style };
}

function MarkSvg({ mark, animate }: { mark: Mark; animate: boolean }) {
  const tip = 'tip' in mark && mark.tip ? <title>{mark.tip}</title> : null;
  switch (mark.type) {
    case 'rect':
      return (
        <rect
          x={mark.x}
          y={mark.y}
          width={Math.max(0, mark.width)}
          height={Math.max(0, mark.height)}
          rx={mark.rx}
          fill={mark.fill}
          {...entrance(mark.enter, animate)}
        >
          {tip}
        </rect>
      );
    case 'path':
      return (
        <path
          d={mark.d}
          fill={mark.fill ?? 'none'}
          fillOpacity={mark.opacity}
          stroke={mark.stroke}
          strokeWidth={mark.strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
          // A line is drawn along its own length, whatever that is.
          pathLength={animate && mark.enter?.type === 'draw' ? 1 : undefined}
          {...entrance(mark.enter, animate)}
        >
          {tip}
        </path>
      );
    case 'circle':
      return (
        <circle
          cx={mark.cx}
          cy={mark.cy}
          r={mark.r}
          fill={mark.fill}
          stroke={mark.stroke}
          {...entrance(mark.enter, animate)}
        >
          {tip}
        </circle>
      );
    case 'line':
      return (
        <line
          x1={mark.x1}
          y1={mark.y1}
          x2={mark.x2}
          y2={mark.y2}
          stroke={mark.stroke}
          strokeDasharray={mark.dash}
        />
      );
    case 'text':
      return (
        <text
          x={mark.x}
          y={mark.y}
          fontSize={mark.size}
          fontWeight={mark.weight}
          fill={mark.fill}
          textAnchor={mark.anchor}
          dominantBaseline={mark.baseline === 'middle' ? 'central' : mark.baseline}
          transform={mark.rotate ? `rotate(${mark.rotate} ${mark.x} ${mark.y})` : undefined}
          {...entrance(mark.enter, animate)}
        >
          {mark.text}
        </text>
      );
  }
}

function LayerSvg({ layer, animate, id }: { layer: Layer; animate: boolean; id: string }) {
  const marks = layer.marks.map((mark, index) => (
    <MarkSvg key={index} mark={mark} animate={animate} />
  ));
  const reveal = animate ? layer.reveal : undefined;
  if (reveal === undefined) return <g data-role={layer.role}>{marks}</g>;
  let defs: ReactNode;
  let wrap: Record<string, string>;
  if (reveal.type === 'sweep') {
    // A circle whose stroke is as wide as the pie, drawn round from twelve
    // o'clock: the mask it makes uncovers the slices as it goes.
    defs = (
      <mask id={id}>
        <circle
          cx={reveal.cx}
          cy={reveal.cy}
          r={reveal.r / 2}
          fill="none"
          stroke="#fff"
          strokeWidth={reveal.r}
          pathLength={1}
          transform={`rotate(-90 ${reveal.cx} ${reveal.cy})`}
          data-enter="sweep"
          style={{ animationDuration: `${reveal.duration}ms` }}
        />
      </mask>
    );
    wrap = { mask: `url(#${id})` };
  } else {
    defs = (
      <clipPath id={id}>
        <rect
          x={reveal.x}
          y={reveal.y}
          width={reveal.width}
          height={reveal.height}
          data-enter="wipe"
          style={{
            animationDuration: `${reveal.duration}ms`,
            transformOrigin: `${reveal.x}px ${reveal.y}px`,
          }}
        />
      </clipPath>
    );
    wrap = { clipPath: `url(#${id})` };
  }
  return (
    <>
      <defs>{defs}</defs>
      <g data-role={layer.role} {...wrap}>
        {marks}
      </g>
    </>
  );
}

/** A laid-out chart, drawn; its entrances run when `shown` is set on the figure. */
export function ChartSvg({ scene, animate }: { scene: Scene; animate: boolean }) {
  const base = useId().replace(/:/g, '');
  return (
    <svg
      viewBox={`0 0 ${scene.width} ${scene.height}`}
      width={scene.width}
      height={scene.height}
      role="img"
      aria-label={scene.title}
      className="block max-w-full overflow-visible"
    >
      {scene.layers.map((layer, index) => (
        <LayerSvg key={index} layer={layer} animate={animate} id={`${base}-${index}`} />
      ))}
    </svg>
  );
}

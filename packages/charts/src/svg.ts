import type { Mark, Scene } from './scene.js';

const FONT_FAMILY =
  'system-ui, -apple-system, "Segoe UI", "Noto Sans KR", "Noto Sans JP", "Noto Sans SC", sans-serif';

/** XML text and attribute values, escaped. */
export function escapeXml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot', "'": 'apos' }[c] ?? 'amp'};`,
  );
}

const n = (value: number): string => String(Math.round(value * 100) / 100);

function attrs(pairs: Record<string, string | number | undefined>): string {
  return Object.entries(pairs)
    .filter((pair): pair is [string, string | number] => pair[1] !== undefined)
    .map(([key, value]) => ` ${key}="${typeof value === 'number' ? n(value) : escapeXml(value)}"`)
    .join('');
}

function markSvg(mark: Mark): string {
  const tip = 'tip' in mark && mark.tip ? `<title>${escapeXml(mark.tip)}</title>` : '';
  switch (mark.type) {
    case 'rect':
      return `<rect${attrs({ x: mark.x, y: mark.y, width: Math.max(0, mark.width), height: Math.max(0, mark.height), rx: mark.rx, fill: mark.fill })}>${tip}</rect>`;
    case 'path':
      return `<path${attrs({
        d: mark.d,
        fill: mark.fill ?? 'none',
        stroke: mark.stroke,
        'stroke-width': mark.strokeWidth,
        'fill-opacity': mark.opacity,
        'stroke-linejoin': mark.stroke ? 'round' : undefined,
        'stroke-linecap': mark.stroke ? 'round' : undefined,
      })}>${tip}</path>`;
    case 'circle':
      return `<circle${attrs({ cx: mark.cx, cy: mark.cy, r: mark.r, fill: mark.fill, stroke: mark.stroke })}>${tip}</circle>`;
    case 'line':
      return `<line${attrs({ x1: mark.x1, y1: mark.y1, x2: mark.x2, y2: mark.y2, stroke: mark.stroke, 'stroke-dasharray': mark.dash })}/>`;
    case 'text':
      return `<text${attrs({
        x: mark.x,
        y: mark.y,
        'font-size': mark.size,
        'font-weight': mark.weight,
        fill: mark.fill,
        'text-anchor': mark.anchor,
        'dominant-baseline': mark.baseline === 'middle' ? 'central' : mark.baseline,
        transform: mark.rotate ? `rotate(${mark.rotate} ${n(mark.x)} ${n(mark.y)})` : undefined,
      })}>${escapeXml(mark.text)}</text>`;
  }
}

/**
 * A scene as a standalone SVG file, drawn in its final state: the file is for
 * places that will never run the entrance (an export, a README).
 */
export function sceneToSvg(scene: Scene): string {
  const body = scene.layers
    .map((layer) => `<g data-role="${layer.role}">${layer.marks.map(markSvg).join('')}</g>`)
    .join('');
  const label = scene.title ? `<title>${escapeXml(scene.title)}</title>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(scene.width)} ${n(scene.height)}" width="${n(scene.width)}" height="${n(scene.height)}" font-family="${escapeXml(FONT_FAMILY)}" role="img">` +
    `${label}${body}</svg>\n`
  );
}

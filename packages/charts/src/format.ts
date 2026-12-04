import type { ChartFormat } from './spec.js';

/**
 * A number formatter from the chart's `format`. Intl refuses some combinations
 * (a currency style with no currency, an unknown unit); those fall back to plain
 * numbers rather than taking the chart down.
 */
export function numberFormat(
  format: ChartFormat | undefined,
  locale: string | undefined,
  compact = false,
): (value: number) => string {
  const options: Intl.NumberFormatOptions = { ...format };
  if (options.style === 'currency' && options.currency === undefined) delete options.style;
  if (options.style === 'unit' && options.unit === undefined) delete options.style;
  if (options.style !== 'unit') delete options.unit;
  if (options.style !== 'currency') delete options.currency;
  if (compact && options.notation === undefined) {
    options.notation = 'compact';
    options.maximumFractionDigits ??= 1;
  }
  if (
    options.minimumFractionDigits !== undefined &&
    options.maximumFractionDigits !== undefined &&
    options.minimumFractionDigits > options.maximumFractionDigits
  ) {
    options.maximumFractionDigits = options.minimumFractionDigits;
  }
  let intl: Intl.NumberFormat;
  try {
    intl = new Intl.NumberFormat(locale, options);
  } catch {
    intl = new Intl.NumberFormat(locale, compact ? { notation: 'compact' } : {});
  }
  return (value) => intl.format(value);
}

/**
 * Roughly how wide text is drawn at `size` px, with no DOM to measure in: wide
 * scripts (Hangul, kana, CJK) take about a full em, Latin about half.
 */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    em += code >= 0x1100 && (code <= 0x115f || code >= 0x2e80) ? 1 : 0.58;
  }
  return em * size;
}

/** Text cut to fit `width`, with an ellipsis when it had to be. */
export function fitText(text: string, size: number, width: number): string {
  if (textWidth(text, size) <= width) return text;
  let out = '';
  for (const char of text) {
    if (textWidth(`${out}${char}…`, size) > width) break;
    out += char;
  }
  return `${out}…`;
}

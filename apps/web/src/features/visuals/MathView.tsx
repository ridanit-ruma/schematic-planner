import type KatexModule from 'katex';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

import './visuals.css';

type Katex = typeof KatexModule;

let loading: Promise<Katex> | null = null;

/** KaTeX and its stylesheet, loaded the first time a formula is drawn. */
function loadKatex(): Promise<Katex> {
  loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(
    ([{ default: katex }]) => katex,
  );
  return loading;
}

/**
 * A formula, typeset. KaTeX never runs what it reads (`trust` is off) and
 * draws a formula it cannot parse in red, as written, rather than throwing.
 */
export function MathView({
  latex,
  display,
  className,
}: {
  latex: string;
  display: boolean;
  className?: string;
}) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    loadKatex()
      .then((katex) => {
        if (!current) return;
        setHtml(
          katex.renderToString(latex, {
            displayMode: display,
            throwOnError: false,
            trust: false,
            strict: 'ignore',
            output: 'htmlAndMathml',
          }),
        );
      })
      .catch(() => current && setHtml(null));
    return () => {
      current = false;
    };
  }, [latex, display]);

  const Tag = display ? 'div' : 'span';
  if (html === null) {
    return <Tag className={cn('math-figure font-mono text-ink-muted', className)}>{latex}</Tag>;
  }
  // KaTeX's own output, built from the formula with `trust` off: no links, no
  // raw HTML, nothing that runs.
  return (
    <Tag className={cn('math-figure', className)} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

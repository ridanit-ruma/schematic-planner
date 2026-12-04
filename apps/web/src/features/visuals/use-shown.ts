import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Whether an element has been on screen, once. A figure's entrance starts the
 * first time a third of it is visible and is not replayed by scrolling back.
 */
export function useShown<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (element === null || shown) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [shown]);
  return [ref, shown];
}

/** The width an element is laid out at, kept current as it changes. */
export function useWidth<T extends Element>(ref: RefObject<T | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    setWidth(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      // Whole pixels: a chart re-laid out for a fraction of one is wasted work.
      if (next !== undefined)
        setWidth((was) => (was !== null && Math.abs(was - next) < 1 ? was : next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

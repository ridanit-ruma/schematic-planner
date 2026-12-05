import { useRef } from 'react';

/**
 * Whether two lists hold the same things in the same places. zustand's own
 * `shallow` builds two Maps for every pair of arrays it compares, which a
 * selector asked again on every step of a drag, once per line, cannot afford.
 */
export function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => Object.is(item, b[index]));
}

/**
 * `selector`, answering with the list it answered last time while the items
 * are the same, so a store hook that compares with `Object.is` sees no change.
 */
export function useSameItems<S, T extends readonly unknown[]>(
  selector: (state: S) => T,
): (state: S) => T {
  const last = useRef<T | null>(null);
  return (state) => {
    const next = selector(state);
    if (last.current !== null && sameItems(last.current, next)) return last.current;
    return (last.current = next);
  };
}

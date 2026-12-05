import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * A function that is the same on every render and always calls the latest
 * `fn`. For handlers handed to React Flow: each new one it is given is a store
 * update that every node and line on the canvas is asked about.
 */
export function useLatestCallback<A extends unknown[], R>(
  fn: (...args: A) => R,
): (...args: A) => R {
  const latest = useRef(fn);
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}

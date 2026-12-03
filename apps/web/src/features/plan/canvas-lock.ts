import { useCallback, useState } from 'react';

const KEY = 'schematic.canvas.locked';

/**
 * Whether the canvas starts locked: as last chosen, or, before anyone has
 * chosen, locked on a touch screen — where a finger dragging the canvas should
 * move the view, not draw a selection box or drag a card by accident.
 */
export function initialLock(stored: string | null, coarsePointer: boolean): boolean {
  return stored === null ? coarsePointer : stored === '1';
}

/** The canvas lock: looking only, no moving or changing. Kept across plans. */
export function useCanvasLock(): [locked: boolean, toggle: () => void] {
  const [locked, setLocked] = useState(() =>
    initialLock(
      localStorage.getItem(KEY),
      window.matchMedia?.('(pointer: coarse)').matches ?? false,
    ),
  );
  const toggle = useCallback(() => {
    setLocked((was) => {
      localStorage.setItem(KEY, was ? '0' : '1');
      return !was;
    });
  }, []);
  return [locked, toggle];
}

import { useSyncExternalStore } from 'react';
import { create } from 'zustand';

/** Which of the app's animations a person has left on. */
export interface MotionPrefs {
  all: boolean;
  documents: boolean;
  plan: boolean;
}

const STORAGE_KEY = 'schematic.motion';
const DEFAULTS: MotionPrefs = { all: true, documents: true, plan: true };
const REDUCED = '(prefers-reduced-motion: reduce)';

/** Parses what was stored; anything missing or malformed falls back to on. */
export function parseMotion(raw: string | null): MotionPrefs {
  let stored: unknown = null;
  try {
    stored = raw === null ? null : JSON.parse(raw);
  } catch {
    // Garbage in storage reads as nothing stored.
  }
  const record =
    typeof stored === 'object' && stored !== null ? (stored as Record<string, unknown>) : {};
  const pick = (key: keyof MotionPrefs): boolean =>
    typeof record[key] === 'boolean' ? record[key] : DEFAULTS[key];
  return { all: pick('all'), documents: pick('documents'), plan: pick('plan') };
}

function recall(): MotionPrefs {
  try {
    return parseMotion(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Storage can be refused outright (private modes, blocked cookies).
    return DEFAULTS;
  }
}

function remember(prefs: MotionPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // See recall().
  }
}

/** Mirrors the preferences onto <html>, where the stylesheet reads them. */
export function applyMotion(prefs: MotionPrefs): void {
  const root = document.documentElement;
  const flag = (name: string, on: boolean): void => {
    if (on) root.removeAttribute(name);
    else root.setAttribute(name, 'off');
  };
  flag('data-motion', prefs.all);
  flag('data-motion-docs', prefs.all && prefs.documents);
  flag('data-motion-plan', prefs.all && prefs.plan);
}

interface MotionState {
  prefs: MotionPrefs;
  setMotion: (patch: Partial<MotionPrefs>) => void;
}

export const useMotion = create<MotionState>((set, get) => ({
  prefs: recall(),
  setMotion: (patch) => {
    const prefs = { ...get().prefs, ...patch };
    remember(prefs);
    applyMotion(prefs);
    set({ prefs });
  },
}));

/** Applies the stored preferences; called once before the first render. */
export function initMotion(): void {
  applyMotion(useMotion.getState().prefs);
}

function subscribeReduced(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(REDUCED);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the operating system asks for reduced motion, kept current. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/** Whether charts and diagrams should animate. */
export function useDocumentMotion(): boolean {
  const { all, documents } = useMotion((state) => state.prefs);
  return all && documents && !useReducedMotion();
}

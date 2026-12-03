import { COMMENTS_KEY, EDGES_KEY, META_KEY, NODES_KEY, ORIGIN_LOCAL } from '@schematic/ydoc';
import { useEffect, useState } from 'react';
import * as Y from 'yjs';

export interface Undo {
  readonly undo: () => void;
  readonly redo: () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /**
   * The history itself, for the few gestures that are one step made of two
   * writes some seconds apart: a node dropped and then named is one thing to
   * take back, not two. Null until the document is open.
   */
  readonly manager: Y.UndoManager | null;
}

/**
 * Taking back your own last edit, and putting it back again.
 *
 * Scoped to this end's own writes. In a document several people and an agent
 * share, an undo that reached across and reverted somebody else's work would
 * not be an undo — it would be an edit nobody asked for, arriving on their
 * screen with no explanation. So only `ORIGIN_LOCAL` is tracked: your drags,
 * your typing, your deletions. What arrives over the socket, what an agent
 * draws and what the server places stay where they are.
 */
export function usePlanUndo(doc: Y.Doc): Undo {
  const [manager, setManager] = useState<Y.UndoManager | null>(null);
  const [state, setState] = useState({ canUndo: false, canRedo: false });

  useEffect(() => {
    const tracked = new Y.UndoManager(
      [
        doc.getMap(META_KEY),
        doc.getMap(NODES_KEY),
        doc.getMap(EDGES_KEY),
        doc.getMap(COMMENTS_KEY),
      ],
      { trackedOrigins: new Set([ORIGIN_LOCAL]) },
    );
    const report = (): void =>
      setState({
        canUndo: tracked.undoStack.length > 0,
        canRedo: tracked.redoStack.length > 0,
      });

    tracked.on('stack-item-added', report);
    tracked.on('stack-item-popped', report);
    tracked.on('stack-cleared', report);
    setManager(tracked);
    report();

    return () => {
      tracked.destroy();
      setManager(null);
      setState({ canUndo: false, canRedo: false });
    };
  }, [doc]);

  return {
    undo: () => manager?.undo(),
    redo: () => manager?.redo(),
    canUndo: state.canUndo,
    canRedo: state.canRedo,
    manager,
  };
}

/**
 * The keyboard, except where it already means something.
 *
 * A field has its own undo stack and it is the one a person expects while their
 * cursor is in it — taking that over to revert a node they moved five minutes
 * ago would be startling. So the shortcut is left alone wherever text is being
 * edited.
 *
 * Both spellings of redo are taken. Ctrl+Y is what Windows has meant by it for
 * thirty years, and Shift+Ctrl+Z is what everything else means; a person who
 * reaches for the one their hands know should not have to find out which half
 * of the world this was written in.
 */
export function useUndoKeys({ undo, redo }: Undo, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      if (isEditingText(event.target)) return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, enabled]);
}

function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  );
}

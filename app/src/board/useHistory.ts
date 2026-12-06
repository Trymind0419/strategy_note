import { useCallback, useReducer } from 'react';

/** Undo/redo — at least 50 levels */
export const HISTORY_LIMIT = 50;

interface State<T> {
  past: T[];
  present: T;
  future: T[];
  /** Consecutive commits with the same key are merged into one step (e.g. typing) */
  lastKey: string | null;
}

type Action<T> =
  | { type: 'commit'; value: T; key?: string }
  | { type: 'replace'; value: T }
  | { type: 'checkpoint'; base: T }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; value: T };

function reducer<T>(s: State<T>, a: Action<T>): State<T> {
  switch (a.type) {
    case 'commit': {
      if (a.value === s.present) return s;
      if (a.key && a.key === s.lastKey) return { ...s, present: a.value, future: [] };
      return { past: [...s.past, s.present].slice(-HISTORY_LIMIT), present: a.value, future: [], lastKey: a.key ?? null };
    }
    case 'replace':
      return { ...s, present: a.value };
    case 'checkpoint':
      // Record the drag start (base) as one step — during the drag we only replace
      if (a.base === s.present) return s;
      return { past: [...s.past, a.base].slice(-HISTORY_LIMIT), present: s.present, future: [], lastKey: null };
    case 'undo': {
      const prev = s.past[s.past.length - 1];
      if (prev === undefined) return s;
      return { past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future], lastKey: null };
    }
    case 'redo': {
      const next = s.future[0];
      if (next === undefined) return s;
      return { past: [...s.past, s.present].slice(-HISTORY_LIMIT), present: next, future: s.future.slice(1), lastKey: null };
    }
    case 'reset':
      return { past: [], present: a.value, future: [], lastKey: null };
  }
}

export function useHistory<T>(initial: T) {
  const [state, dispatch] = useReducer(reducer<T>, { past: [], present: initial, future: [], lastKey: null });
  return {
    value: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit: useCallback((value: T, key?: string) => dispatch({ type: 'commit', value, key }), []),
    replace: useCallback((value: T) => dispatch({ type: 'replace', value }), []),
    checkpoint: useCallback((base: T) => dispatch({ type: 'checkpoint', base }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    reset: useCallback((value: T) => dispatch({ type: 'reset', value }), []),
  };
}

'use client';

import {
  isGridError,
  type SerializedLayout,
  type UseGridReturn,
} from '@noir-ui/grid-react';
import { useEffect, useRef } from 'react';

export interface UseLayoutPersistOptions {
  grid: UseGridReturn;
  key?: string;
  storage?: 'local' | 'session';
  onSave?: (layout: SerializedLayout) => void;
  onLoad?: (layout: SerializedLayout) => void;
  debounceMs?: number;
}

export function useLayoutPersist({
  grid: { engine },
  key = 'noir-grid-layout',
  storage = 'local',
  onSave,
  onLoad,
  debounceMs = 300,
}: UseLayoutPersistOptions) {
  const callbacks = useRef({ onSave, onLoad });

  useEffect(() => {
    callbacks.current = { onSave, onLoad };
  }, [onSave, onLoad]);

  useEffect(() => {
    let store: Storage;
    let saved: string | null;
    try {
      store =
        storage === 'session' ? window.sessionStorage : window.localStorage;
      saved = store.getItem(key);
    } catch {
      return;
    }

    if (saved !== null) {
      let restored = false;
      try {
        engine.restore(JSON.parse(saved));
        restored = true;
      } catch (error) {
        if (!(
          error instanceof SyntaxError ||
          (isGridError(error) &&
            (error.code === 'INVALID_SERIALIZED' ||
              error.code === 'DUPLICATE_ID' ||
              error.code === 'UNSUPPORTED_VERSION'))
        ))
          throw error;
      }
      if (restored) callbacks.current.onLoad?.(engine.serialize());
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    function save() {
      timer = undefined;
      const value = engine.serialize();
      try {
        store.setItem(key, JSON.stringify(value));
      } catch {
        return;
      }
      callbacks.current.onSave?.(value);
    }

    const unsubscribe = engine.subscribe((event) => {
      if (event.type !== 'layoutChange') return;
      clearTimeout(timer);
      timer = setTimeout(save, debounceMs);
    });
    return () => {
      unsubscribe();
      if (timer !== undefined) {
        clearTimeout(timer);
        save();
      }
    };
  }, [engine, key, storage, debounceMs]);
}

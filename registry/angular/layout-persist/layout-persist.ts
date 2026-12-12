import { DestroyRef, NgZone, afterNextRender, inject } from '@angular/core';
import { isGridError } from '@noir-ui/grid-angular';
import type {
  NoirGridDirective,
  SerializedLayout,
} from '@noir-ui/grid-angular';

export interface LayoutPersistOptions {
  key?: string;
  storage?: 'local' | 'session';
  debounceMs?: number;
  onSave?: (layout: SerializedLayout) => void;
  onLoad?: (layout: SerializedLayout) => void;
}

export function injectLayoutPersist(
  grid: NoirGridDirective,
  opts: LayoutPersistOptions = {},
): void {
  const destroyRef = inject(DestroyRef);
  const zone = inject(NgZone);
  const { key = 'noir-grid-layout', debounceMs = 300 } = opts;
  afterNextRender({
    mixedReadWrite: () =>
      zone.runOutsideAngular(() => {
        let storage: Storage;
        let saved: string | null;
        try {
          storage =
            opts.storage === 'session'
              ? window.sessionStorage
              : window.localStorage;
          saved = storage.getItem(key);
        } catch {
          return;
        }
        if (saved !== null) {
          let loaded: SerializedLayout | undefined;
          try {
            grid.engine.restore(JSON.parse(saved));
            loaded = grid.engine.serialize();
          } catch (error) {
            if (
              !(error instanceof SyntaxError) &&
              !isGridError(error, 'INVALID_SERIALIZED') &&
              !isGridError(error, 'UNSUPPORTED_VERSION')
            )
              throw error;
          }
          if (loaded) opts.onLoad?.(loaded);
        }
        let pending: SerializedLayout | undefined;
        let timer = 0;
        const save = () => {
          const layout = pending;
          pending = undefined;
          if (!layout) return;
          const value = JSON.stringify(layout);
          if (value === saved) return;
          try {
            storage.setItem(key, value);
          } catch {
            return;
          }
          saved = value;
          opts.onSave?.(layout);
        };
        const unsubscribe = grid.engine.subscribe((event) => {
          if (event.type !== 'layoutChange') return;
          pending = grid.engine.serialize();
          window.clearTimeout(timer);
          timer = window.setTimeout(save, debounceMs);
        });
        destroyRef.onDestroy(() => {
          unsubscribe();
          window.clearTimeout(timer);
          save();
        });
      }),
  });
}

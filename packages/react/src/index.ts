'use client';

export * from '@noir-ui/grid-core';
export {
  DEFAULT_DRAG_CANCEL,
  Grid,
  GridPlaceholder,
  useGrid,
  useGridContext,
} from './grid.js';
export type {
  GridProps,
  LayoutChangeDetail,
  UseGridProps,
  UseGridReturn,
} from './grid.js';
export {
  DragHandle,
  GridItem,
  useGridItem,
  useGridItemContext,
} from './item.js';
export type {
  GridItemProps,
  UseGridItemOptions,
  UseGridItemReturn,
} from './item.js';
export { useDropSource } from './drop.js';
export type { UseDropSourceOptions } from './drop.js';

// The type and component share the same public name.
import { ResizeHandle as Handle } from './item.js';
export type ResizeHandle = import('@noir-ui/grid-core').ResizeHandle;
export const ResizeHandle = Handle;

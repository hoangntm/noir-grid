'use client';

import {
  useDropSource,
  type LayoutItem,
  type LayoutItemInput,
  type UseGridReturn,
} from '@noir-ui/grid-react';
import type { ReactNode } from 'react';

export function Toolbox({
  children,
  label = 'Widget toolbox',
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {children}
    </div>
  );
}

export function ToolboxItem({
  grid,
  item,
  label,
  onDrop,
}: {
  grid: UseGridReturn;
  item: LayoutItemInput | (() => LayoutItemInput);
  label: string;
  onDrop?: (item: LayoutItem) => void;
}) {
  const { sourceProps, previewRect } = useDropSource(grid, item, { onDrop });
  return (
    <>
      <button
        {...sourceProps}
        aria-label={`Add ${label}`}
        className="min-h-10 border border-(--grid-item-border) bg-(--grid-item-bg) px-3 text-(--grid-item-fg) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring)"
      >
        Add {label}
      </button>
      {previewRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-(--grid-z-active) border border-(--grid-accent) bg-(--grid-item-bg) p-3 shadow-(--grid-item-shadow-active)"
          style={{
            left: 0,
            top: 0,
            width: previewRect.width,
            height: previewRect.height,
            transform: `translate3d(${previewRect.left}px, ${previewRect.top}px, 0)`,
          }}
        >
          {label}
        </div>
      )}
    </>
  );
}

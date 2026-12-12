'use client';

import {
  DragHandle as DragHandlePrimitive,
  useGridItemContext,
} from '@noir-ui/grid-react';
import type { ComponentProps } from 'react';

export function DragHandle({
  children,
  className,
  ...props
}: ComponentProps<typeof DragHandlePrimitive>) {
  const { isStatic } = useGridItemContext();
  if (isStatic) return null;
  return (
    <DragHandlePrimitive
      {...props}
      className={['text-(--grid-handle-fg)', className]
        .filter(Boolean)
        .join(' ')}
    >
      {children ?? (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          width="12"
          height="12"
          fill="currentColor"
        >
          <path d="M3 1h2v2H3zm4 0h2v2H7zM3 5h2v2H3zm4 0h2v2H7zM3 9h2v2H3zm4 0h2v2H7z" />
        </svg>
      )}
    </DragHandlePrimitive>
  );
}

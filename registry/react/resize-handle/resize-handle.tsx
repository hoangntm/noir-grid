'use client';

import {
  ResizeHandle as ResizeHandlePrimitive,
  useGridItemContext,
  type ResizeHandle as Direction,
} from '@noir-ui/grid-react';
import type { ComponentProps } from 'react';

const corners: readonly Direction[] = ['nw', 'ne', 'sw', 'se'];

export function ResizeHandle(
  props: ComponentProps<typeof ResizeHandlePrimitive>,
) {
  return <ResizeHandlePrimitive {...props} />;
}

export function ResizeHandles() {
  const {
    resizeHandles,
    keyboardResizeHandle,
    isDragging,
    isLifted,
    isResizing,
  } = useGridItemContext();
  const handles =
    resizeHandles.length || !keyboardResizeHandle
      ? resizeHandles
      : [keyboardResizeHandle];
  const active = isDragging || isResizing || isLifted;
  return (
    <>
      {handles.map((handle) => (
        <ResizeHandle key={handle} handle={handle} />
      ))}
      {active &&
        corners
          .filter((corner) => !handles.includes(corner))
          .map((corner) => (
            <span key={corner} aria-hidden="true" data-grid-grip={corner} />
          ))}
    </>
  );
}

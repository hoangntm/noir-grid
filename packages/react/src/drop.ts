'use client';

import type {
  LayoutItem,
  LayoutItemInput,
  PixelRect,
} from '@noir-ui/grid-core';
import { useState, type ButtonHTMLAttributes, type PointerEvent } from 'react';
import { hasModifiers, preventModifiedActivation } from './dom.js';
import { getRuntime, speak, type UseGridReturn } from './grid.js';
import { startPointer } from './pointer.js';

export interface UseDropSourceOptions {
  onDrop?: (item: LayoutItem) => void;
}

export function useDropSource(
  grid: UseGridReturn,
  item: LayoutItemInput | (() => LayoutItemInput),
  opts?: UseDropSourceOptions,
): {
  sourceProps: ButtonHTMLAttributes<HTMLButtonElement>;
  isDragging: boolean;
  previewRect: PixelRect | null;
} {
  const { engine, interaction } = grid;
  const runtime = getRuntime(grid);
  const [preview, setPreview] = useState<PixelRect | null>(null);
  const getItem = () => (typeof item === 'function' ? item() : item);
  const name = typeof item === 'function' ? 'widget' : `Widget ${item.id}`;
  const label = (node: HTMLButtonElement) =>
    node.getAttribute('aria-label')?.replace(/^Add /, '') ?? name;

  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    startPointer(
      runtime,
      engine,
      event,
      () => {
        setPreview(null);
        runtime.drop_ = { label: label(button), source: setPreview };
        return { kind: 'drop', item: getItem() };
      },
      false,
      ({ clientX: x, clientY: y }, bounds, { item: input }) => {
        const localX = x - bounds.left;
        const localY = y - bounds.top;
        const { cols } = engine.getMetrics();
        const size = engine.toPixels({
          x: 0,
          y: 0,
          w: Math.min(cols, input.w),
          h: input.h,
        });
        const left = localX - size.width / 2;
        const top = localY - size.height / 2;
        const inside =
          localX >= 0 &&
          localX <= bounds.width &&
          localY >= 0 &&
          localY <= bounds.height;
        const result = engine.updateInteraction(
          inside ? { type: 'position', left, top } : { type: 'outside' },
        );
        const rect = result.interaction?.rect ?? { ...size, left, top };
        setPreview({
          ...rect,
          left: rect.left + bounds.left,
          top: rect.top + bounds.top,
        });
      },
      opts?.onDrop,
    );
  }

  const isDragging =
    interaction?.kind === 'drop' && runtime.drop_?.source === setPreview;
  return {
    isDragging,
    previewRect: isDragging ? preview : null,
    sourceProps: {
      type: 'button',
      'aria-label': `Add ${name}`,
      style: { touchAction: 'none' },
      onPointerDown: pointerDown,
      onKeyDown: preventModifiedActivation,
      onClick(event) {
        if (hasModifiers(event) || engine.getInteraction()) return;
        const added = engine.addItem(getItem());
        runtime.focus_ = added.id;
        speak(runtime, 'added', added, { label: label(event.currentTarget) });
        runtime.props_.onDrop?.(added);
        opts?.onDrop?.(added);
      },
    },
  };
}

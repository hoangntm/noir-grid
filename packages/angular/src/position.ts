import type { GridMetrics, LayoutItem, PixelRect } from '@noir-ui/grid-core';

export function placement(
  item: LayoutItem | null | undefined,
  metrics: GridMetrics,
  rect?: PixelRect,
): Record<string, string> | null {
  if (!item) return null;
  if (rect) {
    const { left, top, width, height } = rect;
    return {
      left: '0',
      top: '0',
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate3d(${left}px, ${top}px, 0)`,
    };
  }

  const { cols, rowHeight, gapX, gapY } = metrics;
  const col = `(100% - ${(cols - 1) * gapX}px) / ${cols}`;
  return {
    'inset-inline-start': `calc((${col}) * ${item.x} + ${item.x * gapX}px)`,
    top: `${item.y * (rowHeight + gapY)}px`,
    width: `calc((${col}) * ${item.w} + ${(item.w - 1) * gapX}px)`,
    height: `${item.h * rowHeight + (item.h - 1) * gapY}px`,
  };
}

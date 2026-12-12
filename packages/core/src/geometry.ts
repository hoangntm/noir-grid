import { freeze } from './primitives.js';
import type { Direction, GridMetrics, LayoutItem, PixelRect } from './types.js';

export type Rect = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>;

/** Compute sizing metrics from a content width, without creating an engine. */
export function computeMetrics(cfg: {
  containerWidth: number;
  cols: number;
  rowHeight: number;
  gap: readonly [number, number];
  dir?: Direction;
}): GridMetrics {
  const {
    containerWidth,
    cols,
    rowHeight,
    gap: [gapX, gapY],
    dir = 'ltr',
  } = cfg;
  return freeze({
    measured: containerWidth > 0,
    containerWidth,
    cols,
    colWidth: Math.max(0, (containerWidth - gapX * (cols - 1)) / cols),
    rowHeight,
    gapX,
    gapY,
    dir,
  });
}

export function toPixels(rect: Rect, metrics: GridMetrics): PixelRect {
  const { x, y, w, h } = rect;
  const { colWidth, rowHeight, gapX, gapY, containerWidth, dir } = metrics;
  const start = x * (colWidth + gapX);
  const width = w * colWidth + (w - 1) * gapX;
  return freeze({
    left: dir === 'rtl' ? containerWidth - start - width : start,
    top: y * (rowHeight + gapY),
    width,
    height: h * rowHeight + (h - 1) * gapY,
  });
}

export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

export function samePixels(a: PixelRect | null, b: PixelRect | null): boolean {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.left === b.left &&
      a.top === b.top &&
      a.width === b.width &&
      a.height === b.height)
  );
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

export function bottom(layout: readonly Rect[]): number {
  let end = 0;
  for (const item of layout) end = Math.max(end, item.y + item.h);
  return end;
}

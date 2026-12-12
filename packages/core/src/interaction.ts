import { fail, record } from './errors.js';
import {
  bottom,
  clamp,
  overlaps,
  samePixels,
  sameRect,
  toPixels,
} from './geometry.js';
import {
  applyTarget,
  constraints,
  duplicate,
  moveTarget,
  normalizeItem,
  resizeTarget,
  shareLayout,
} from './layout.js';
import type {
  GridMetrics,
  GridOptions,
  InteractionSnapshot,
  InteractionUpdate,
  Layout,
  LayoutItem,
  NormalizeIssue,
  PixelRect,
  ResizeHandle,
  StartInteraction,
  UpdateResult,
} from './types.js';

export interface Session {
  readonly item: LayoutItem;
  readonly items: ReadonlyMap<string, LayoutItem>;
  preview: Layout;
  snapshot: InteractionSnapshot;
  last?: LayoutItem;
  readonly dropIssues: NormalizeIssue[];
}

const EMPTY_IDS: readonly string[] = /* @__PURE__ */ Object.freeze([]);

export function findItem(layout: Layout, id: string): LayoutItem | undefined {
  return layout.find((item) => item.id === id);
}

export function requireItem(layout: Layout, id: string): LayoutItem {
  return findItem(layout, id) ?? fail('UNKNOWN_ID', { id });
}

export function begin(
  start: StartInteraction,
  layout: Layout,
  options: GridOptions,
  metrics: GridMetrics,
): Session | null {
  if (!record(start)) invalid();
  const { kind, source = 'pointer' } = start;
  if (
    !['drag', 'resize', 'drop'].includes(kind) ||
    !['pointer', 'keyboard'].includes(source)
  )
    invalid();
  const dropIssues: NormalizeIssue[] = [];
  let origin: LayoutItem | null = null;
  let handle: ResizeHandle | null = null;
  let item: LayoutItem;
  if (kind === 'drop') {
    item = normalizeItem(
      { ...start.item, x: 0, y: 0 },
      metrics.cols,
      options.maxRows,
      dropIssues,
    );
    if (findItem(layout, item.id)) duplicate(item.id);
  } else {
    origin = item = requireItem(layout, start.id);
    const gate = kind === 'drag' ? 'draggable' : 'resizable';
    if (item.static || !options[gate] || item[gate] === false) return null;
    if (kind === 'resize') {
      if (source === 'pointer') {
        handle = start.handle ?? 'se';
        if (!(item.resizeHandles ?? options.resizeHandles).includes(handle))
          return null;
      }
    }
  }
  return {
    item,
    dropIssues,
    items: new Map(layout.map((it) => [it.id, it])),
    preview: layout,
    snapshot: Object.freeze({
      kind,
      source,
      id: item.id,
      handle,
      origin,
      placeholder: origin,
      rect: origin && toPixels(origin, metrics),
      blocked: false,
      displacedIds: EMPTY_IDS,
    }),
  };
}

function pointerResize(
  pixels: PixelRect,
  dx: number,
  dy: number,
  x: number,
  y: number,
  pitchX: number,
  pitchY: number,
  gapX: number,
  gapY: number,
  { minW, maxW, minH, maxH }: ReturnType<typeof constraints>,
): PixelRect {
  const width = x
    ? clamp(pixels.width + x * dx, minW * pitchX - gapX, maxW * pitchX - gapX)
    : pixels.width;
  const height = y
    ? clamp(pixels.height + y * dy, minH * pitchY - gapY, maxH * pitchY - gapY)
    : pixels.height;
  const left = pixels.left + (x < 0 ? pixels.width - width : 0);
  const top = pixels.top + (y < 0 ? pixels.height - height : 0);
  return Object.freeze({ left, top, width, height });
}

function edge(handle: ResizeHandle, start: string, end: string): number {
  return handle.includes(start) ? -1 : Number(handle.includes(end));
}

function invalid(): never {
  return fail('INVALID_ARGUMENT');
}

function idleStride(
  layout: Layout,
  target: LayoutItem,
  horizontal: boolean,
  step: number,
): number {
  const axis = horizontal ? 'x' : 'y';
  const size = horizontal ? 'w' : 'h';
  const at = target[axis];
  let next = Infinity;
  for (const item of layout) {
    if (item.id === target.id) continue;
    if (overlaps(target, item)) return 1;
    const start = item[axis];
    // Before the next ordering or collision boundary, settling and compaction
    // see the same relative order and empty target, so the result is constant.
    for (const y of [
      start - target[size] + 1,
      start - 1,
      start,
      start + 1,
      start + item[size] - 1,
      start + item[size],
    ]) {
      const distance = (y - at) * step;
      if (distance > 0) next = Math.min(next, distance);
    }
  }
  return next;
}

function finishUpdate(
  session: Session,
  preview: Layout,
  placeholder: LayoutItem | null,
  rect: PixelRect | null,
  blocked: boolean,
): UpdateResult {
  const previous = session.snapshot;
  const changed =
    preview !== session.preview || placeholder !== previous.placeholder;
  const rectChanged = !samePixels(rect, previous.rect);
  let displacedIds = previous.displacedIds;
  if (preview !== session.preview) {
    displacedIds = Object.freeze(
      preview
        .filter((item) => {
          const origin = session.items.get(item.id);
          return item.id !== previous.id && !!origin && !sameRect(item, origin);
        })
        .map(({ id }) => id),
    );
  }
  if (changed || rectChanged || blocked !== previous.blocked) {
    session.preview = preview;
    session.snapshot = Object.freeze({
      ...previous,
      placeholder,
      rect: rectChanged ? rect : previous.rect,
      blocked,
      displacedIds,
    });
  }
  return Object.freeze({ changed, blocked, interaction: session.snapshot });
}

export function update(
  session: Session,
  input: InteractionUpdate,
  layout: Layout,
  config: GridOptions,
  metrics: GridMetrics,
): UpdateResult {
  if (!record(input)) invalid();
  const { kind, source, placeholder, handle } = session.snapshot;
  const { cols, dir, gapX, gapY, rowHeight, colWidth, containerWidth } =
    metrics;
  const item = session.item;
  const hop = kind === 'drag' ? item : undefined;
  const rtl = dir === 'rtl';
  let rect: PixelRect | undefined;
  let target: LayoutItem;
  let result: Layout | undefined;

  if (input.type === 'outside') {
    if (kind !== 'drop') invalid();
    session.last = undefined;
    return finishUpdate(session, layout, null, null, false);
  }

  if (input.type === 'step') {
    const { dx, dy, op = 'move' } = input;
    if (
      source !== 'keyboard' ||
      !placeholder ||
      ![-1, 0, 1].includes(dx) ||
      ![-1, 0, 1].includes(dy)
    )
      invalid();
    if (
      (op !== 'move' && op !== 'resize') ||
      (op === 'move' && (dx === 0) === (dy === 0))
    )
      invalid();
    const gate = op === 'move' ? 'draggable' : 'resizable';
    if (!config[gate] || item[gate] === false) {
      session.last = undefined;
      return finishUpdate(
        session,
        session.preview,
        placeholder,
        toPixels(placeholder, metrics),
        true,
      );
    }
    if (op === 'resize') {
      target = resizeTarget(
        placeholder,
        placeholder.w + dx,
        placeholder.h + dy,
        cols,
        config.maxRows,
      );
      if (target !== placeholder)
        result = applyTarget(layout, target, config).layout;
      if (result && sameRect(findItem(result, item.id)!, placeholder))
        result = undefined;
    } else {
      const { w, h } = placeholder;
      const end =
        dy > 0
          ? Math.min(
              Math.max(bottom(layout), placeholder.y + 1),
              config.maxRows - h,
            )
          : Infinity;
      let x = placeholder.x + dx;
      let y = placeholder.y + dy;
      while (x >= 0 && x + w <= cols && y >= 0 && y <= end) {
        const cell = moveTarget(placeholder, x, y, cols);
        const candidate = applyTarget(layout, cell, config, hop);
        if (
          candidate.layout &&
          !sameRect(findItem(candidate.layout, item.id)!, placeholder)
        ) {
          result = candidate.layout;
          break;
        }
        const p = candidate.blocker;
        const sameAxis = dx
          ? config.compact === 'horizontal'
          : config.compact === 'vertical';
        const stride = !p
          ? candidate.layout && sameAxis
            ? idleStride(layout, cell, dx !== 0, dx || dy)
            : 1
          : dx > 0
            ? p.x + p.w - x
            : dx < 0
              ? x + w - p.x
              : dy > 0
                ? p.y + p.h - y
                : y + h - p.y;
        if (!Number.isFinite(stride)) break;
        const nextX = x + dx * stride;
        const nextY = y + dy * stride;
        if (nextX === x && nextY === y) break;
        x = nextX;
        y = nextY;
      }
    }
    session.last = undefined;
  } else {
    const pitchX = colWidth + gapX;
    const pitchY = rowHeight + gapY;
    if (input.type === 'position') {
      const { left, top } = input;
      if (kind === 'resize' || !Number.isFinite(left) || !Number.isFinite(top))
        invalid();
      const { width, height } = toPixels(item, metrics);
      rect = Object.freeze({ left, top, width, height });
      const x = pitchX
        ? (rtl ? containerWidth - left - width : left) / pitchX
        : item.x;
      target = moveTarget(item, x, top / pitchY, cols);
    } else {
      const { dx, dy, type } = input;
      if (
        kind === 'drop' ||
        (type !== 'cells' && type !== 'pointer') ||
        !Number.isFinite(dx) ||
        !Number.isFinite(dy)
      )
        invalid();
      const dc =
        type === 'cells'
          ? Math.round(dx)
          : pitchX
            ? Math.round((rtl ? -dx : dx) / pitchX)
            : 0;
      const dr = Math.round(type === 'cells' ? dy : dy / pitchY);
      if (!Number.isFinite(dc) || !Number.isFinite(dr)) invalid();
      if (kind === 'resize') {
        const visual = handle ?? (rtl ? 'sw' : 'se');
        const visualX = edge(visual, 'w', 'e');
        const x = rtl ? -visualX : visualX;
        const y = edge(visual, 'n', 's');
        target = resizeTarget(
          item,
          item.w + x * dc,
          item.h + y * dr,
          cols,
          config.maxRows,
          x < 0,
          y < 0,
        );
        if (type === 'pointer')
          rect = pointerResize(
            toPixels(item, metrics),
            dx,
            dy,
            visualX,
            y,
            pitchX,
            pitchY,
            gapX,
            gapY,
            constraints(item, cols, config.maxRows),
          );
      } else {
        target = moveTarget(item, item.x + dc, item.y + dr, cols);
        if (type === 'pointer') {
          const pixels = toPixels(item, metrics);
          rect = Object.freeze({
            ...pixels,
            left: pixels.left + dx,
            top: pixels.top + dy,
          });
        }
      }
    }
    if (session.last && sameRect(session.last, target)) {
      return finishUpdate(
        session,
        session.preview,
        placeholder,
        rect ?? (placeholder && toPixels(placeholder, metrics)),
        session.snapshot.blocked,
      );
    }
    result = applyTarget(layout, target, config, hop).layout;
    session.last = target;
  }

  const blocked = !result;
  const preview = result
    ? shareLayout(result, session.preview)
    : session.preview;
  const next = blocked ? placeholder : findItem(preview, item.id)!;
  return finishUpdate(
    session,
    preview,
    next,
    rect ?? (next && toPixels(next, metrics)),
    blocked,
  );
}

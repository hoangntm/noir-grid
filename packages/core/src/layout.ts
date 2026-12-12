import { describe, fail, record } from './errors.js';
import { bottom, clamp, overlaps, sameRect } from './geometry.js';
import type { Rect } from './geometry.js';
import { cells, rowLimit, sameArray, validHandles } from './options.js';
import type {
  CompactType,
  GridOptions,
  Layout,
  LayoutItem,
  LayoutItemInput,
  NormalizeIssue,
  NormalizeIssueCode,
  SerializedItem,
} from './types.js';

export interface LayoutConfig {
  cols: number;
  compact?: CompactType;
  maxRows?: number;
}

type PlacementConfig = Pick<
  GridOptions,
  'cols' | 'compact' | 'maxRows' | 'preventCollision'
>;

export const geometry = ['x', 'y', 'w', 'h'] as const;
const limits = ['minW', 'maxW', 'minH', 'maxH'] as const;
const flags = ['static', 'draggable', 'resizable'] as const;
export const metadata = [...limits, ...flags, 'resizeHandles', 'data'] as const;
const fields = ['id', ...geometry, ...metadata] as const;

const compareId = (a: LayoutItem, b: LayoutItem) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
export const readingOrder = (a: LayoutItem, b: LayoutItem) =>
  a.y - b.y || a.x - b.x || compareId(a, b);
const columnOrder = (a: LayoutItem, b: LayoutItem) =>
  a.x - b.x || a.y - b.y || compareId(a, b);

export const EMPTY_LAYOUT: Layout = /* @__PURE__ */ Object.freeze([]);

export function issue(
  issues: NormalizeIssue[],
  code: NormalizeIssueCode,
  id?: string,
  breakpoint?: string,
): void {
  issues.push(
    Object.freeze({
      code,
      message: describe(code),
      ...(id === undefined ? {} : { id }),
      ...(breakpoint === undefined ? {} : { breakpoint }),
    }),
  );
}

export function duplicate(id: string): never {
  return fail('DUPLICATE_ID', { id });
}

export function validateItem(
  value: unknown,
  optionalPosition = false,
): asserts value is LayoutItem {
  if (!record(value) || typeof value.id !== 'string' || !value.id)
    fail('INVALID_ITEM');
  const { id, x, y, w, h, resizeHandles } = value;
  if (
    ![
      optionalPosition && x === undefined ? 0 : x,
      optionalPosition && y === undefined ? 0 : y,
      w,
      h,
    ].every(Number.isFinite) ||
    limits.some(
      (key) =>
        value[key] !== undefined &&
        !Number.isFinite(value[key]) &&
        !(key.startsWith('max') && value[key] === Infinity),
    ) ||
    flags.some(
      (key) => value[key] !== undefined && typeof value[key] !== 'boolean',
    ) ||
    (resizeHandles !== undefined && !validHandles(resizeHandles))
  )
    fail('INVALID_ITEM', { id });
}

export function copyItem(
  input: LayoutItem,
  includeData = true,
  omitInfinity = false,
): SerializedItem {
  const result: Record<string, unknown> = {};
  for (const key of fields) {
    if (key === 'data' && !includeData) continue;
    const value = input[key];
    if (
      value === undefined ||
      (omitInfinity && (key === 'maxW' || key === 'maxH') && value === Infinity)
    )
      continue;
    result[key] = key === 'resizeHandles' ? [...input.resizeHandles!] : value;
  }
  return result as unknown as SerializedItem;
}

export function constraints(
  item: LayoutItemInput,
  cols: number,
  maxRows: number,
) {
  const minW = clamp(item.minW ?? 1, 1, cols);
  const minH = clamp(item.minH ?? 1, 1, maxRows);
  return {
    minW,
    minH,
    maxW: clamp(item.maxW ?? cols, minW, cols),
    maxH: clamp(item.maxH ?? Infinity, minH, maxRows),
  };
}

export function normalizeItem(
  input: LayoutItemInput,
  cols: number,
  maxRows: number,
  issues: NormalizeIssue[],
  optionalPosition = false,
  breakpoint?: string,
): LayoutItem {
  validateItem(input, optionalPosition);
  const item = copyItem(input);
  const { id } = item;
  item.x ??= 0;
  item.y ??= 0;
  const wide = item.w > cols || (item.minW ?? 1) > cols;
  let rounded = false;
  for (const key of [...geometry, ...limits]) {
    const n = item[key];
    if (n === undefined) continue;
    item[key] = Math.round(n);
    rounded ||= item[key] !== n;
  }
  if (item.resizeHandles) Object.freeze(item.resizeHandles);
  if (rounded) issue(issues, 'ROUNDED', id, breakpoint);
  if (
    (item.minW ?? -Infinity) > (item.maxW ?? Infinity) ||
    (item.minH ?? -Infinity) > (item.maxH ?? Infinity)
  ) {
    issue(issues, 'CONSTRAINT_CONFLICT', id, breakpoint);
  }
  const { minW, maxW, minH, maxH } = constraints(item, cols, maxRows);
  const w = clamp(item.w, minW, maxW);
  const h = clamp(item.h, minH, maxH);
  if (wide) issue(issues, 'WIDER_THAN_COLS', id, breakpoint);
  else if (w !== item.w || h !== item.h)
    issue(issues, 'CLAMPED_SIZE', id, breakpoint);
  const x = clamp(item.x, 0, cols - w);
  const y = Math.max(0, item.y);
  if (x !== item.x || y !== item.y)
    issue(issues, 'CLAMPED_POSITION', id, breakpoint);
  return Object.freeze(Object.assign(item, { x, y, w, h }));
}

export function sameItem(a: LayoutItem, b: LayoutItem): boolean {
  return (
    a === b ||
    fields.every((key) =>
      key === 'resizeHandles' ? sameArray(a[key], b[key]) : a[key] === b[key],
    )
  );
}

export function shareLayout(next: Layout, previous: Layout): Layout {
  if (next === previous) return previous;
  const index = new Map(previous.map((it) => [it.id, it]));
  const shared = next.map((item) => {
    const candidate = index.get(item.id);
    return candidate && sameItem(candidate, item) ? candidate : item;
  });
  return sameArray(shared, previous) ? previous : Object.freeze(shared);
}

function place(item: LayoutItem, x: number, y: number): LayoutItem {
  return item.x === x && item.y === y ? item : Object.freeze({ ...item, x, y });
}

function seek(
  rect: Rect,
  placed: Layout,
  minX: number,
  maxX: number,
  maxY = Infinity,
): { x: number; y: number } | null {
  const { w, h } = rect;
  let { x, y } = rect;
  let until = x === minX ? Infinity : y + 1;
  let cursor = 0;
  let active: LayoutItem[] = [];
  while (y <= maxY) {
    // Advance through the row-sorted layout once. Only rectangles crossing
    // the current vertical span can block an inline position.
    active = active.filter((item) => item.y + item.h > y);
    while (placed[cursor] && placed[cursor]!.y < y + h) {
      const item = placed[cursor++]!;
      if (item.y + item.h > y) active.push(item);
    }
    while (x <= maxX) {
      let right = x;
      for (const item of active) {
        const end = item.x + item.w;
        if (end > right && item.x < x + w) {
          right = end;
          until = Math.min(until, item.y + item.h);
        }
      }
      if (right === x) return { x, y };
      x = right;
    }
    // Every position in the row stays blocked until the earliest blocker ends.
    const next = Math.max(y + 1, until);
    if (next === y || !Number.isFinite(next)) return null;
    y = next;
    x = minX;
    until = Infinity;
  }
  return null;
}

function resolve(
  item: LayoutItem,
  placed: Layout,
  cols: number,
  horizontal: boolean,
  rise: boolean,
): LayoutItem {
  let { x, y } = item;
  if (horizontal && item.w < cols) {
    const position = seek(item, placed, 0, cols - item.w);
    if (!position) fail('NO_SPACE', { reason: 'maxRows', id: item.id });
    ({ x, y } = position);
  } else {
    // Occupied rows are visited in ascending order so a cascade takes one pass.
    for (const other of placed) {
      if (other.y >= y + item.h) break;
      if (
        other.y + other.h > y &&
        other.x < x + item.w &&
        x < other.x + other.w
      ) {
        y = other.y + other.h;
      }
    }
    if (!Number.isFinite(y))
      fail('NO_SPACE', { reason: 'maxRows', id: item.id });
  }
  if (rise) {
    let floor = 0;
    for (const p of placed) {
      if (horizontal) {
        if (p.y < y + item.h && p.y + p.h > y && p.x + p.w <= x)
          floor = Math.max(floor, p.x + p.w);
      } else if (p.x < x + item.w && p.x + p.w > x && p.y + p.h <= y) {
        floor = Math.max(floor, p.y + p.h);
      }
    }
    if (horizontal) x = floor;
    else y = floor;
  }
  return place(item, x, y);
}

function insertByRow(layout: LayoutItem[], item: LayoutItem): void {
  let i = layout.length;
  while (i > 0 && layout[i - 1]!.y > item.y) i--;
  layout.splice(i, 0, item);
}

export function reflow(
  items: Layout,
  cols: number,
  compact: CompactType,
  pinned: Layout = EMPTY_LAYOUT,
  rise = true,
  insert?: ReadonlySet<string>,
): Layout {
  const placed: LayoutItem[] = [];
  const pinnedIds = new Set(pinned.map((it) => it.id));
  const horizontal = compact === 'horizontal';
  const tier = (item: LayoutItem) =>
    insert?.has(item.id) ? 2 : item.static ? 0 : 1;
  const sorted = items
    .filter((item) => !pinnedIds.has(item.id))
    .sort((a, b) => {
      const priority = tier(a);
      return (
        priority - tier(b) ||
        (horizontal && priority ? columnOrder(a, b) : readingOrder(a, b))
      );
    });
  let pinsPlaced = false;
  for (const item of sorted) {
    if (!pinsPlaced && tier(item) > 0) {
      pinsPlaced = true;
      for (const pin of pinned) insertByRow(placed, pin);
    }
    insertByRow(
      placed,
      resolve(
        item,
        placed,
        cols,
        horizontal,
        rise && compact !== 'none' && !item.static,
      ),
    );
  }
  if (!pinsPlaced) for (const pin of pinned) insertByRow(placed, pin);
  return Object.freeze(placed.sort(readingOrder));
}

export function compactLayout(
  layout: Layout,
  cols: number,
  mode: CompactType,
): Layout {
  return mode === 'none' ? layout : reflow(layout, cols, mode);
}

export function checkOverflow(
  layout: Layout,
  maxRows: number,
  issues: NormalizeIssue[],
  breakpoint?: string,
): void {
  if (
    bottom(layout) > maxRows &&
    !issues.some(
      (entry) =>
        entry.code === 'MAX_ROWS_EXCEEDED' && entry.breakpoint === breakpoint,
    )
  )
    issue(issues, 'MAX_ROWS_EXCEEDED', undefined, breakpoint);
}

export function normalize(
  layout: Layout,
  { cols, compact = 'vertical', maxRows = Infinity }: LayoutConfig,
  issues: NormalizeIssue[],
  breakpoint?: string,
  fromCols = cols,
): Layout {
  if (!Array.isArray(layout)) fail('INVALID_ITEM');
  const input: LayoutItem[] = [];
  const ids = new Set<string>();
  for (const item of layout as Layout) {
    validateItem(item);
    if (ids.has(item.id)) duplicate(item.id);
    ids.add(item.id);
    input.push(fromCols === cols ? item : scale(item, fromCols, cols));
  }
  const byId = new Map<string, LayoutItem>();
  for (const item of input.sort(readingOrder))
    byId.set(
      item.id,
      normalizeItem(item, cols, maxRows, issues, false, breakpoint),
    );
  const next = reflow([...byId.values()], cols, compact);
  for (const item of next) {
    if (!sameRect(item, byId.get(item.id)!))
      issue(
        issues,
        item.static ? 'STATIC_OVERLAP' : 'OVERLAP_RESOLVED',
        item.id,
        breakpoint,
      );
  }
  checkOverflow(next, maxRows, issues, breakpoint);
  return next;
}

function validateConfig(
  cols: number,
  maxRows = Infinity,
  compact: CompactType = 'vertical',
): void {
  if (
    !cells(cols) ||
    !rowLimit(maxRows) ||
    !['vertical', 'horizontal', 'none'].includes(compact)
  ) {
    fail('INVALID_OPTIONS');
  }
}

/** Normalize item fields and reflow one layout, reporting corrections. */
export function normalizeLayout(
  layout: Layout,
  cfg: LayoutConfig,
): { layout: Layout; issues: readonly NormalizeIssue[] } {
  validateConfig(cfg.cols, cfg.maxRows, cfg.compact);
  const issues: NormalizeIssue[] = [];
  return Object.freeze({
    layout: normalize(layout, cfg, issues),
    issues: Object.freeze(issues),
  });
}

export function scale(
  item: LayoutItem,
  fromCols: number,
  toCols: number,
): LayoutItem {
  if (fromCols === toCols) return item;
  // Preserve the rounding of exact half cells and avoid overflowing the product.
  const proportional = (cells: number) => {
    const product = cells * toCols;
    return Math.round(
      Number.isFinite(product)
        ? product / fromCols
        : cells * (toCols / fromCols),
    );
  };
  const x = proportional(item.x);
  const w = Math.max(1, proportional(item.w));
  return { ...item, x, w };
}

/** Proportionally scale a layout to another column count and reflow it. */
export function deriveLayout(
  layout: Layout,
  fromCols: number,
  toCols: number,
  cfg?: {
    compact?: CompactType;
    maxRows?: number;
  },
): Layout {
  if (!cells(fromCols)) fail('INVALID_OPTIONS');
  validateConfig(toCols, cfg?.maxRows, cfg?.compact);
  return normalize(layout, { ...cfg, cols: toCols }, [], undefined, fromCols);
}

/** Find the first free cell position in reading order, optionally starting at a given row or column. */
export function findFreePosition(
  layout: Layout,
  w: number,
  h: number,
  cfg: { cols: number; maxRows?: number; x?: number; y?: number },
): { x: number; y: number } | null {
  const { cols, maxRows = Infinity } = cfg;
  validateConfig(cols, maxRows);
  const { x: fixedX, y: startY } = cfg;
  if (![w, h, fixedX ?? 0, startY ?? 0].every(Number.isFinite))
    fail('INVALID_ARGUMENT');
  w = clamp(Math.round(w), 1, cols);
  h = clamp(Math.round(h), 1, maxRows);
  const minX =
    fixedX === undefined ? 0 : clamp(Math.round(fixedX), 0, cols - w);
  const maxX = fixedX === undefined ? cols - w : minX;
  const found = seek(
    { x: minX, y: Math.max(0, Math.round(startY ?? 0)), w, h },
    [...layout].sort(readingOrder),
    minX,
    maxX,
    maxRows - h,
  );
  return found && Object.freeze({ x: found.x, y: found.y });
}

export function moveTarget(
  item: LayoutItem,
  x: number,
  y: number,
  cols: number,
): LayoutItem {
  if (!Number.isFinite(x) || !Number.isFinite(y)) fail('INVALID_ARGUMENT');
  return place(
    item,
    clamp(Math.round(x), 0, cols - item.w),
    Math.max(0, Math.round(y)),
  );
}

export function resizeTarget(
  item: LayoutItem,
  w: number,
  h: number,
  cols: number,
  maxRows: number,
  start = false,
  top = false,
): LayoutItem {
  if (!Number.isFinite(w) || !Number.isFinite(h)) fail('INVALID_ARGUMENT');
  const { minW, maxW, minH, maxH } = constraints(item, cols, maxRows);
  const end = item.x + item.w;
  const bottom = item.y + item.h;
  w = Math.min(clamp(Math.round(w), minW, maxW), start ? end : cols - item.x);
  h = Math.min(
    clamp(Math.round(h), minH, maxH),
    top ? bottom : Math.max(minH, maxRows - item.y),
  );
  const x = start ? end - w : item.x;
  const y = top ? bottom - h : item.y;
  return item.w === w && item.h === h
    ? item
    : Object.freeze({ ...item, x, y, w, h });
}

function pinHops(
  colliders: Layout,
  fixed: LayoutItem[],
  origin: LayoutItem,
  target: LayoutItem,
  horizontal: boolean,
): LayoutItem[] {
  const pinned = [target];
  fixed.push(target);
  for (const item of colliders) {
    if (horizontal ? origin.x >= item.x : origin.y >= item.y) continue;
    const x = horizontal ? target.x - item.w : item.x;
    const y = horizontal ? item.y : target.y - item.h;
    if (x < 0 || y < 0) continue;
    const candidate = place(item, x, y);
    if (!fixed.some((other) => overlaps(other, candidate))) {
      fixed.push(candidate);
      pinned.push(candidate);
    }
  }
  return pinned;
}

export function applyTarget(
  layout: Layout,
  target: LayoutItem,
  config: PlacementConfig,
  hopOrigin?: LayoutItem,
):
  | { layout: Layout; reason?: never; blocker?: never }
  | {
      layout?: never;
      reason: 'occupied' | 'static' | 'maxRows';
      blocker?: LayoutItem;
    } {
  const { preventCollision, cols, compact, maxRows } = config;
  const fixed: LayoutItem[] = [];
  const colliders: LayoutItem[] = [];
  for (const item of layout) {
    if (item.id === target.id) continue;
    if (overlaps(item, target)) {
      if (item.static) return { reason: 'static', blocker: item };
      colliders.push(item);
    } else if (hopOrigin) fixed.push(item);
  }
  if (preventCollision && colliders.length)
    return { reason: 'occupied', blocker: colliders[0]! };
  const pinned =
    hopOrigin && colliders.length
      ? pinHops(colliders, fixed, hopOrigin, target, compact === 'horizontal')
      : [target];
  const settled = reflow(layout, cols, compact, pinned, false);
  const result = compactLayout(settled, cols, compact);
  if (exceedsRows(result, layout, maxRows)) return { reason: 'maxRows' };
  return { layout: result };
}

export function exceedsRows(
  next: Layout,
  previous: Layout,
  maxRows: number,
): boolean {
  return (
    maxRows !== Infinity && bottom(next) > Math.max(maxRows, bottom(previous))
  );
}

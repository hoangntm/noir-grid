import { freeze, isFiniteNumber } from './primitives.js';
import { fail, record } from './errors.js';
import type { Breakpoint, GridOptions, ResizeHandle } from './types.js';

const handles = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

/** Opt-in responsive presets, listed from the largest minimum width first. */
export const DEFAULT_BREAKPOINTS: readonly Breakpoint[] =
  /* @__PURE__ */ freeze([
    /* @__PURE__ */ freeze({ name: 'lg', minWidth: 1200, cols: 12 }),
    /* @__PURE__ */ freeze({ name: 'md', minWidth: 768, cols: 8 }),
    /* @__PURE__ */ freeze({ name: 'sm', minWidth: 480, cols: 4 }),
    /* @__PURE__ */ freeze({ name: 'xs', minWidth: 0, cols: 2 }),
  ]);

/** Default options for an unmeasured grid with one breakpoint. */
export const DEFAULT_OPTIONS: Readonly<GridOptions> = /* @__PURE__ */ freeze({
  cols: 12,
  rowHeight: 64,
  gap: /* @__PURE__ */ freeze([16, 16] as const),
  compact: 'vertical',
  preventCollision: false,
  maxRows: Infinity,
  breakpoints: null,
  initialBreakpoint: null,
  dir: 'ltr',
  draggable: true,
  resizable: true,
  resizeHandles: /* @__PURE__ */ freeze(['se'] as const),
  historyLimit: 100,
});

export function validHandles(value: unknown): value is readonly ResizeHandle[] {
  return (
    Array.isArray(value) &&
    [...value].every((handle) => handles.includes(handle)) &&
    new Set(value).size === value.length
  );
}

export function sameArray<T>(
  a: readonly T[] | undefined,
  b: readonly T[] | undefined,
): boolean {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.length === b.length &&
      a.every((value, i) => value === b[i]))
  );
}

export const cells = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 1;
export const rowLimit = (n: unknown): boolean => n === Infinity || cells(n);
export const nonnegative = (n: unknown): n is number =>
  isFiniteNumber(n) && (n as number) >= 0;
const boolean = (n: unknown) => typeof n === 'boolean';

const rules: { [K in keyof GridOptions]?: (value: unknown) => boolean } = {
  cols: cells,
  rowHeight: (n) => nonnegative(n) && n > 0,
  gap: (n) =>
    Array.isArray(n) &&
    n.length === 2 &&
    nonnegative(n[0]) &&
    nonnegative(n[1]),
  compact: (n) => ['vertical', 'horizontal', 'none'].includes(n as string),
  preventCollision: boolean,
  maxRows: rowLimit,
  dir: (n) => n === 'ltr' || n === 'rtl',
  draggable: boolean,
  resizable: boolean,
  resizeHandles: validHandles,
  historyLimit: (n) => nonnegative(n) && Number.isInteger(n),
};

function invalid(option: keyof GridOptions, value: unknown): never {
  return fail('INVALID_OPTIONS', { option, value });
}

function checkedBreakpoints(value: unknown): readonly Breakpoint[] {
  if (!Array.isArray(value) || !value.length) invalid('breakpoints', value);
  const names = new Set<string>();
  const widths = new Set<number>();
  return freeze(
    [...value].map((bp: unknown) => {
      if (
        !record(bp) ||
        typeof bp.name !== 'string' ||
        !bp.name ||
        names.has(bp.name) ||
        !nonnegative(bp.minWidth) ||
        widths.has(bp.minWidth) ||
        !cells(bp.cols)
      )
        invalid('breakpoints', value);
      names.add(bp.name);
      widths.add(bp.minWidth);
      return freeze({ name: bp.name, minWidth: bp.minWidth, cols: bp.cols });
    }),
  );
}

export function mergeOptions(
  patch: Partial<GridOptions>,
  previous = DEFAULT_OPTIONS,
): Readonly<GridOptions> {
  if (!record(patch)) fail('INVALID_OPTIONS');
  const next = { ...previous };
  let changed = false;
  for (const name of Object.keys(patch)) {
    const key = name as keyof GridOptions;
    if (!Object.hasOwn(previous, key)) continue;
    let value = patch[key];
    if (value === undefined || value === previous[key]) continue;
    const check = rules[key];
    if (check && !check(value)) invalid(key, value);
    if (key === 'breakpoints' && value !== null)
      value = checkedBreakpoints(value);
    if (Array.isArray(value)) {
      if (JSON.stringify(value) === JSON.stringify(previous[key])) continue;
      value = freeze([...value]) as typeof value;
    }
    Object.assign(next, { [key]: value });
    changed = true;
  }
  const { initialBreakpoint, breakpoints } = next;
  if (
    initialBreakpoint !== null &&
    !(breakpoints
      ? breakpoints.some((bp) => bp.name === initialBreakpoint)
      : initialBreakpoint === 'default')
  )
    invalid('initialBreakpoint', initialBreakpoint);
  return changed ? freeze(next) : previous;
}

function widestFirst(a: Breakpoint, b: Breakpoint): number {
  return b.minWidth - a.minWidth;
}

export function orderedBreakpoints(
  options: Readonly<GridOptions>,
): readonly Breakpoint[] {
  return options.breakpoints
    ? [...options.breakpoints].sort(widestFirst)
    : [{ name: 'default', minWidth: 0, cols: options.cols }];
}

function breakpointAt(list: readonly Breakpoint[], width: number): Breakpoint {
  return list.find((bp) => bp.minWidth <= width) ?? list[list.length - 1]!;
}

export function activeBreakpoint(
  list: readonly Breakpoint[],
  width: number,
  initial: string | null,
): Breakpoint {
  return width > 0
    ? breakpointAt(list, width)
    : (list.find((bp) => bp.name === initial) ?? list[0]!);
}

/** Select the breakpoint matching a container width, including widths below every threshold. */
export function selectBreakpoint(
  breakpoints: readonly Breakpoint[],
  width: number,
): Breakpoint {
  if (!nonnegative(width)) fail('INVALID_ARGUMENT');
  return breakpointAt(
    [...checkedBreakpoints(breakpoints)].sort(widestFirst),
    width,
  );
}

import { fail, record } from './errors.js';
import {
  EMPTY_LAYOUT,
  checkOverflow,
  issue,
  normalize,
  normalizeItem,
  reflow,
  scale,
  shareLayout,
} from './layout.js';
import { sameArray } from './options.js';
import type {
  Breakpoint,
  GridOptions,
  Layout,
  LayoutItem,
  NormalizeIssue,
  ResponsiveLayouts,
} from './types.js';

export type Authored = Record<string, Layout>;
export type LayoutSources = Readonly<
  Record<string, { cols: number; items: Layout }>
>;

export function draft(layouts?: ResponsiveLayouts): Authored {
  return Object.assign(Object.create(null) as Authored, layouts);
}

// Integer-like breakpoint names also follow breakpoint order when enumerated.
export function orderedRecord<T>(
  entries: [string, T][],
  frozen = false,
): Record<string, T> {
  const value = Object.fromEntries(entries);
  if (frozen) Object.freeze(Object.setPrototypeOf(value, null));
  const keys = entries.map(([key]) => key);
  return sameArray(keys, Object.keys(value))
    ? value
    : new Proxy(value, {
        ownKeys(target) {
          if (frozen) return keys;
          const present = Reflect.ownKeys(target);
          return [
            ...keys.filter((key) => Object.hasOwn(target, key)),
            ...present.filter((key) => !keys.includes(key as string)),
          ];
        },
      });
}

export function authoredMap(
  layouts: Authored,
  breakpoints: readonly Breakpoint[],
  previous?: ResponsiveLayouts,
): ResponsiveLayouts {
  const entries: [string, Layout][] = [];
  for (const { name } of breakpoints) {
    const layout = layouts[name];
    if (layout)
      entries.push([
        name,
        shareLayout(layout, previous?.[name] ?? EMPTY_LAYOUT),
      ]);
  }
  if (
    previous &&
    sameArray(
      Object.keys(previous),
      entries.map(([name]) => name),
    ) &&
    entries.every(([name, layout]) => layout === previous[name])
  )
    return previous;
  return orderedRecord(entries, true);
}

export function sourceOrder(
  breakpoints: readonly Breakpoint[],
  target: Breakpoint,
): readonly Breakpoint[] {
  const i = breakpoints.indexOf(target);
  return [...breakpoints.slice(0, i).reverse(), ...breakpoints.slice(i + 1)];
}

export function visibleLayout(
  authored: ResponsiveLayouts,
  breakpoints: readonly Breakpoint[],
  active: Breakpoint,
  options: GridOptions,
): Layout {
  if (authored[active.name]) return authored[active.name]!;
  const source = sourceOrder(breakpoints, active).find(
    (bp) => authored[bp.name],
  );
  return source
    ? normalize(
        authored[source.name]!,
        { ...options, cols: active.cols },
        [],
        undefined,
        source.cols,
      )
    : EMPTY_LAYOUT;
}

export function reconcile(
  authored: Authored,
  breakpoints: readonly Breakpoint[],
  options: GridOptions,
  issues: NormalizeIssue[],
  reportMissing = true,
): void {
  const original = draft(authored);
  const { compact, maxRows } = options;
  // Find sources in the original authored layouts so inserts never become derivation sources.
  for (const bp of breakpoints) {
    const { name, cols } = bp;
    const layout = original[name];
    if (!layout) continue;
    const present = new Set(layout.map(({ id }) => id));
    const inserted = new Set<string>();
    const missing: LayoutItem[] = [];
    for (const source of sourceOrder(breakpoints, bp)) {
      for (const item of original[source.name] ?? EMPTY_LAYOUT) {
        const { id } = item;
        if (present.has(id) || inserted.has(id)) continue;
        inserted.add(id);
        missing.push(
          normalizeItem(
            scale(item, source.cols, cols),
            cols,
            maxRows,
            issues,
            false,
            name,
          ),
        );
        if (reportMissing) issue(issues, 'MISSING_ITEM_FILLED', id, name);
      }
    }
    if (missing.length) {
      authored[name] = reflow(
        [...layout, ...missing],
        cols,
        compact,
        EMPTY_LAYOUT,
        true,
        inserted,
      );
      checkOverflow(authored[name]!, maxRows, issues, name);
    }
  }
}

export function readLayouts(
  input: Layout | ResponsiveLayouts,
  options: GridOptions,
  breakpoints: readonly Breakpoint[],
  active: Breakpoint,
  issues: NormalizeIssue[],
  previous?: ResponsiveLayouts,
): Authored {
  const authored = draft(previous);
  if (Array.isArray(input)) {
    authored[active.name] = normalize(
      input,
      { ...options, cols: active.cols },
      issues,
      active.name,
    );
  } else {
    if (!record(input)) fail('INVALID_ITEM');
    for (const name of Object.keys(input).sort()) {
      if (!breakpoints.some((bp) => bp.name === name))
        issue(issues, 'UNKNOWN_BREAKPOINT', undefined, name);
    }
    for (const { name, cols } of breakpoints) {
      if (Object.hasOwn(input, name))
        authored[name] = normalize(
          (input as ResponsiveLayouts)[name]!,
          { ...options, cols },
          issues,
          name,
        );
    }
    if (Object.keys(authored).length === 0)
      authored[active.name] = EMPTY_LAYOUT;
  }
  reconcile(authored, breakpoints, options, issues);
  return authored;
}

// Preserve authored names and normalize their geometry in the destination grid.
export function transferLayouts(
  sources: LayoutSources,
  targets: readonly Breakpoint[],
  options: GridOptions,
  issues: NormalizeIssue[],
  fallback?: string,
): Authored {
  const result = draft();
  for (const name of Object.keys(sources)) {
    if (name !== fallback && !targets.some((bp) => bp.name === name))
      issue(issues, 'UNKNOWN_BREAKPOINT', undefined, name);
  }
  for (const { name, cols } of targets) {
    if (!Object.hasOwn(sources, fallback ?? name)) continue;
    const source = sources[fallback ?? name]!;
    result[name] = transferLayout(source, name, cols, options, issues);
  }
  return result;
}

export function transferLayout(
  source: LayoutSources[string],
  name: string,
  cols: number,
  options: GridOptions,
  issues: NormalizeIssue[],
): Layout {
  if (source.cols !== cols) issue(issues, 'COLS_MISMATCH', undefined, name);
  return normalize(
    source.items,
    { ...options, cols },
    issues,
    name,
    source.cols,
  );
}

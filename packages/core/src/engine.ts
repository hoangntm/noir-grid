import { fail, record } from './errors.js';
import { bottom, computeMetrics, toPixels } from './geometry.js';
import { begin, findItem, requireItem, update } from './interaction.js';
import type { Session } from './interaction.js';
import {
  EMPTY_ISSUES,
  EMPTY_LAYOUT,
  applyTarget,
  compactLayout,
  constraints,
  duplicate,
  findFreePosition,
  geometry,
  metadata,
  moveTarget,
  normalize,
  normalizeItem,
  resizeTarget,
  sameItem,
  shareLayout,
} from './layout.js';
import {
  activeBreakpoint,
  mergeOptions,
  orderedBreakpoints,
} from './options.js';
import {
  authoredMap,
  draft,
  readLayouts,
  reconcile,
  transferLayout,
  transferLayouts,
  visibleLayout,
} from './responsive.js';
import { restoreLayouts, serialize } from './serialization.js';
import type {
  ChangeReason,
  EndResult,
  GridEngine,
  GridEvent,
  GridOptions,
  GridSnapshot,
  Layout,
  LayoutItemPatch,
  NormalizeIssue,
  ResponsiveLayouts,
  UpdateResult,
} from './types.js';

declare function queueMicrotask(callback: () => void): void;

type Entry = {
  before: ResponsiveLayouts;
  after: ResponsiveLayouts;
  reason: ChangeReason;
};
type Listener = { callback: (event: GridEvent) => void };
const IDLE_UPDATE: UpdateResult = /* @__PURE__ */ Object.freeze({
  changed: false,
  blocked: false,
  interaction: null,
});
const IDLE_END: EndResult = /* @__PURE__ */ Object.freeze({
  committed: false,
  changed: false,
  item: null,
});

/** Create an independent, synchronous grid engine with optional authored layouts. */
export function createGrid(
  options: Partial<GridOptions> = {},
  initialLayout: Layout | ResponsiveLayouts = EMPTY_LAYOUT,
): GridEngine {
  let config = mergeOptions(options);
  let breakpoints = orderedBreakpoints(config);
  let active = activeBreakpoint(breakpoints, 0, config.initialBreakpoint);
  const initialIssues: NormalizeIssue[] = [];
  let authored = authoredMap(
    readLayouts(initialLayout, config, breakpoints, active, initialIssues),
    breakpoints,
  );
  let issues: readonly NormalizeIssue[] = Object.freeze(initialIssues);
  let layout = visibleLayout(authored, breakpoints, active, config);
  let metrics = computeMetrics({
    ...config,
    containerWidth: 0,
    cols: active.cols,
  });
  let session: Session | null = null;
  let destroyed = false;
  const listeners = new Set<Listener>();
  const pending: (GridEvent | null)[] = [];
  let dispatching = false;
  let before: Entry[] = [];
  let after: Entry[] = [];
  let snapshot: GridSnapshot;

  function snapshotFor(version: number): GridSnapshot {
    const preview = session?.preview ?? layout;
    const rows =
      snapshot?.preview === preview ? snapshot.rows : bottom(preview);
    return Object.freeze({
      version,
      layout,
      preview,
      rows,
      interaction: session?.snapshot ?? null,
      breakpoint: active.name,
      cols: active.cols,
      metrics,
      options: config,
      containerHeight:
        rows === 0 ? 0 : rows * metrics.rowHeight + (rows - 1) * metrics.gapY,
      canUndo: before.length > 0,
      canRedo: after.length > 0,
    });
  }
  snapshot = snapshotFor(0);

  function publish(events: GridEvent[], teardown = false): void {
    if (
      layout !== snapshot.layout ||
      (session?.snapshot ?? null) !== snapshot.interaction ||
      active.name !== snapshot.breakpoint ||
      metrics !== snapshot.metrics ||
      config !== snapshot.options ||
      before.length > 0 !== snapshot.canUndo ||
      after.length > 0 !== snapshot.canRedo
    ) {
      snapshot = snapshotFor(snapshot.version + 1);
    }
    for (const event of events) pending.push(Object.freeze(event));
    if (teardown) pending.push(null);
    if (dispatching || pending.length === 0) return;
    dispatching = true;
    for (const event of pending) {
      if (event === null) {
        listeners.clear();
        continue;
      }
      for (const listener of [...listeners]) {
        if (!listeners.has(listener)) continue;
        try {
          listener.callback(event);
        } catch (error) {
          queueMicrotask(() => {
            throw error;
          });
        }
      }
    }
    pending.length = 0;
    dispatching = false;
  }

  function alive<Args extends unknown[], Result>(
    fn: (...args: Args) => Result,
  ) {
    return (...args: Args): Result => {
      if (destroyed) fail('DESTROYED');
      return fn(...args);
    };
  }

  function clear(): void {
    before = [];
    after = [];
  }

  function trim(): void {
    const limit = config.historyLimit;
    if (limit === 0) clear();
    else {
      if (before.length > limit) before.splice(0, before.length - limit);
      if (after.length > limit) after.splice(0, after.length - limit);
    }
  }

  function historyEvent(events: GridEvent[]): void {
    const canUndo = before.length > 0;
    const canRedo = after.length > 0;
    if (canUndo !== snapshot.canUndo || canRedo !== snapshot.canRedo)
      events.push({ type: 'historyChange', canUndo, canRedo });
  }

  function interrupt(events: GridEvent[]): void {
    if (!session) return;
    events.push({
      type: 'interactionEnd',
      interaction: session.snapshot,
      committed: false,
      reason: 'interrupted',
    });
    session = null;
  }

  function reportIssues(events: GridEvent[], next: NormalizeIssue[]): void {
    issues = next.length ? Object.freeze(next) : EMPTY_ISSUES;
    if (issues.length) events.push({ type: 'normalize', issues });
  }

  function layoutEvent(
    events: GridEvent[],
    reason: ChangeReason,
    fromInteraction = false,
  ): void {
    const previous = new Map(snapshot.layout.map((item) => [item.id, item]));
    const current = new Set<string>();
    const changedIds: string[] = [];
    const addedIds: string[] = [];
    for (const item of layout) {
      current.add(item.id);
      if (!previous.has(item.id)) addedIds.push(item.id);
      if (previous.get(item.id) !== item) changedIds.push(item.id);
    }
    const removedIds = snapshot.layout
      .filter(({ id }) => !current.has(id))
      .map(({ id }) => id);
    events.push({
      type: 'layoutChange',
      reason,
      layout,
      layouts: authored,
      breakpoint: active.name,
      fromInteraction,
      changedIds: Object.freeze(changedIds),
      addedIds: Object.freeze(addedIds),
      removedIds: Object.freeze(removedIds),
    });
  }

  function selectVisible(): void {
    layout = shareLayout(
      visibleLayout(authored, breakpoints, active, config),
      layout,
    );
  }

  function configure(
    next: GridOptions,
    list: readonly (typeof active)[],
    bp: typeof active,
    width: number,
    events: GridEvent[],
    notices?: NormalizeIssue[],
  ): void {
    if (next !== config)
      events.push({ type: 'optionsChange', options: next, previous: config });
    const previous = active.name;
    config = next;
    breakpoints = list;
    active = bp;
    if (active.name !== previous) {
      interrupt(events);
      events.push({
        type: 'breakpointChange',
        breakpoint: active.name,
        previous,
        cols: active.cols,
      });
    }
    if (notices || active.name !== previous) selectVisible();
    if (layout !== snapshot.layout)
      layoutEvent(events, notices ? 'options' : 'breakpoint');
    const { rowHeight, gap, dir } = config;
    if (
      width !== metrics.containerWidth ||
      active.cols !== metrics.cols ||
      rowHeight !== metrics.rowHeight ||
      gap[0] !== metrics.gapX ||
      gap[1] !== metrics.gapY ||
      dir !== metrics.dir
    ) {
      metrics = computeMetrics({
        containerWidth: width,
        cols: active.cols,
        rowHeight,
        gap,
        dir,
      });
      events.push({ type: 'metricsChange', metrics });
    }
    if (notices) {
      trim();
      historyEvent(events);
      reportIssues(events, notices);
    }
    publish(events);
  }

  function change(
    next: ResponsiveLayouts,
    reason: ChangeReason,
    events: GridEvent[],
    history: boolean,
    fromInteraction = false,
  ): void {
    const previous = authored;
    authored = next;
    selectVisible();
    if (history && config.historyLimit) {
      before.push({ before: previous, after: authored, reason });
      after = [];
      trim();
    }
    layoutEvent(events, reason, fromInteraction);
    historyEvent(events);
  }

  function forActive(
    next: Layout,
    added = false,
    notices: NormalizeIssue[] = [],
  ): ResponsiveLayouts {
    const map = draft(authored);
    map[active.name] = shareLayout(next, layout);
    if (added) reconcile(map, breakpoints, config, notices, false);
    return authoredMap(map, breakpoints, authored);
  }

  function mutation(
    result: ResponsiveLayouts,
    reason: ChangeReason,
    history = true,
    notices?: NormalizeIssue[],
  ): boolean {
    const events: GridEvent[] = [];
    const changed = result !== authored;
    if (changed) {
      interrupt(events);
      change(result, reason, events, history);
    }
    if (notices) reportIssues(events, notices);
    publish(events);
    return changed;
  }

  function moveOrResize(
    id: string,
    a: number,
    b: number,
    reason: 'move' | 'resize',
  ): boolean {
    const item = requireItem(layout, id);
    if (!Number.isFinite(a) || !Number.isFinite(b)) fail('INVALID_ARGUMENT');
    const cols = active.cols;
    const moving = reason === 'move';
    const target = moving
      ? moveTarget(item, a, b, cols)
      : resizeTarget(item, a, b, cols, config.maxRows);
    if (target === item) return false;
    const result = applyTarget(
      layout,
      target,
      { ...config, cols },
      moving ? item : undefined,
    );
    if (!result.layout) return false;
    const shared = shareLayout(result.layout, layout);
    return shared !== layout && mutation(forActive(shared), reason);
  }

  function editItem(id: string, patch: LayoutItemPatch): boolean {
    const item = requireItem(layout, id);
    if (!record(patch)) fail('INVALID_ITEM');
    const notices: NormalizeIssue[] = [];
    const fields = Object.fromEntries(
      metadata
        .filter((key) => Object.hasOwn(patch, key))
        .map((key) => [key, patch[key]]),
    );
    const hasGeometry = geometry.some((key) => Object.hasOwn(patch, key));
    const cols = active.cols;
    const noticesConfig = { ...config, cols };
    let target = normalizeItem(
      { ...item, ...patch, id },
      cols,
      config.maxRows,
      notices,
      false,
      active.name,
    );
    const mapped = draft(authored);
    if (!sameItem(target, item)) {
      if (hasGeometry) {
        const size = resizeTarget(
          { ...target, x: item.x, y: item.y },
          target.w,
          target.h,
          cols,
          config.maxRows,
        );
        if (!Object.hasOwn(patch, 'x'))
          target = Object.freeze({ ...target, x: item.x, w: size.w });
        if (!Object.hasOwn(patch, 'y') && Object.hasOwn(patch, 'h'))
          target = Object.freeze({ ...target, h: size.h });
        const { minW, minH } = constraints(target, cols, config.maxRows);
        if (target.w < minW || target.h < minH) return false;
        const placed = applyTarget(layout, target, noticesConfig);
        if (!placed.layout) return false;
        const shared = shareLayout(placed.layout, layout);
        if (shared !== layout) mapped[active.name] = shared;
      } else {
        mapped[active.name] = normalize(
          layout.map((it) => (it.id === id ? target : it)),
          noticesConfig,
          notices,
          active.name,
        );
      }
    }
    if (Object.keys(fields).length) {
      for (const { name, cols } of breakpoints) {
        if (name !== active.name && authored[name]) {
          const items = authored[name]!.map((it) =>
            it.id === id ? { ...it, ...fields } : it,
          );
          mapped[name] = normalize(items, { ...config, cols }, notices, name);
        }
      }
    }
    return mutation(
      authoredMap(mapped, breakpoints, authored),
      'update',
      true,
      notices,
    );
  }

  function travel(undo: boolean): boolean {
    const events: GridEvent[] = [];
    interrupt(events);
    const entry = (undo ? before : after).pop();
    if (entry) {
      (undo ? after : before).push(entry);
      authored = undo ? entry.before : entry.after;
      selectVisible();
      if (layout !== snapshot.layout)
        layoutEvent(events, undo ? 'undo' : 'redo');
      historyEvent(events);
    }
    publish(events);
    return !!entry;
  }

  return {
    getSnapshot: alive(() => snapshot),
    getLayout: alive(() => layout),
    getPreviewLayout: alive(() => session?.preview ?? layout),
    getLayouts: alive(() => authored),
    getItem: alive((id) => findItem(layout, id)),
    getOptions: alive(() => config),
    getBreakpoint: alive(() => active.name),
    getCols: alive(() => active.cols),
    getMetrics: alive(() => metrics),
    getContainerHeight: alive(() => snapshot.containerHeight),
    getPlaceholder: alive(() => session?.snapshot.placeholder ?? null),
    getInteraction: alive(() => session?.snapshot ?? null),
    getIssues: alive(() => issues),
    toPixels: alive((item) => toPixels(item, metrics)),

    setOptions: alive((patch) => {
      const next = mergeOptions(patch, config);
      if (next === config) {
        issues = EMPTY_ISSUES;
        return;
      }
      const events: GridEvent[] = [];
      const notices: NormalizeIssue[] = [];
      const layoutOptions =
        next.cols !== config.cols ||
        next.breakpoints !== config.breakpoints ||
        next.compact !== config.compact ||
        next.preventCollision !== config.preventCollision ||
        next.maxRows !== config.maxRows;
      const newBreakpoints =
        next.breakpoints !== config.breakpoints || next.cols !== config.cols
          ? orderedBreakpoints(next)
          : breakpoints;
      const newActive =
        newBreakpoints === breakpoints
          ? active
          : activeBreakpoint(
              newBreakpoints,
              metrics.containerWidth,
              next.initialBreakpoint,
            );
      if (layoutOptions) {
        const sources = Object.fromEntries(
          breakpoints
            .filter(({ name }) => authored[name])
            .map(({ name, cols }) => [name, { cols, items: authored[name]! }]),
        );
        const mapped = transferLayouts(sources, newBreakpoints, next, notices);
        if (Object.keys(mapped).length === 0) {
          mapped[newActive.name] = transferLayout(
            { cols: active.cols, items: layout },
            newActive.name,
            newActive.cols,
            next,
            notices,
          );
        }
        authored = authoredMap(mapped, newBreakpoints, authored);
        clear();
      }
      if (
        layoutOptions ||
        (config.draggable && !next.draggable) ||
        (config.resizable && !next.resizable)
      )
        interrupt(events);
      configure(
        next,
        newBreakpoints,
        newActive,
        metrics.containerWidth,
        events,
        notices,
      );
    }),

    setContainerWidth: alive((width) => {
      if (!Number.isFinite(width) || width < 0) fail('INVALID_ARGUMENT');
      if (width && width !== metrics.containerWidth) {
        configure(
          config,
          breakpoints,
          activeBreakpoint(breakpoints, width, config.initialBreakpoint),
          width,
          [],
        );
      }
    }),

    setLayout: alive((input, opts) => {
      const notices: NormalizeIssue[] = [];
      const array = Array.isArray(input);
      const next = readLayouts(
        input,
        config,
        breakpoints,
        active,
        notices,
        array ? authored : undefined,
      );
      if (
        array &&
        !authored[active.name] &&
        shareLayout(next[active.name]!, layout) === layout
      )
        delete next[active.name];
      mutation(
        authoredMap(next, breakpoints, authored),
        'setLayout',
        opts?.history !== false,
        notices,
      );
    }),

    addItem: alive((input) => {
      const notices: NormalizeIssue[] = [];
      const cols = active.cols;
      let target = normalizeItem(
        input,
        cols,
        config.maxRows,
        notices,
        true,
        active.name,
      );
      if (findItem(layout, target.id)) duplicate(target.id);
      if (input.x === undefined || input.y === undefined) {
        const position = findFreePosition(layout, target.w, target.h, {
          cols,
          maxRows: config.maxRows,
          x: input.x === undefined ? undefined : target.x,
          y: input.y === undefined ? undefined : target.y,
        });
        if (!position) fail('NO_SPACE', { reason: 'maxRows', id: target.id });
        target = Object.freeze({ ...target, ...position });
      }
      const result = applyTarget(layout, target, { ...config, cols });
      if (!result.layout)
        fail('NO_SPACE', { reason: result.reason, id: target.id });
      const item = findItem(result.layout, target.id)!;
      mutation(forActive(result.layout, true, notices), 'add', true, notices);
      return item;
    }),

    removeItem: alive((id) => {
      if (!findItem(layout, id)) return false;
      const map = draft(authored);
      map[active.name] = layout;
      for (const { name, cols } of breakpoints) {
        if (map[name])
          map[name] = compactLayout(
            Object.freeze(map[name]!.filter((item) => item.id !== id)),
            cols,
            config.compact,
          );
      }
      return mutation(authoredMap(map, breakpoints, authored), 'remove');
    }),
    moveItem: alive((id, x, y) => moveOrResize(id, x, y, 'move')),
    resizeItem: alive((id, w, h) => moveOrResize(id, w, h, 'resize')),
    updateItem: alive(editItem),

    startInteraction: alive((start) => {
      if (session) fail('INTERACTION_ACTIVE');
      session = begin(start, layout, config, metrics);
      if (!session) return false;
      publish([{ type: 'interactionStart', interaction: session.snapshot }]);
      return true;
    }),

    updateInteraction: alive((input) => {
      if (!session) return IDLE_UPDATE;
      const previous = session.snapshot;
      const result = update(session, input, layout, config, metrics);
      const next = session.snapshot;
      publish(
        result.changed || previous.rect !== next.rect
          ? [{ type: 'interactionUpdate', interaction: next }]
          : [],
      );
      return result;
    }),

    endInteraction: alive((commit = true) => {
      if (!session) return IDLE_END;
      const interaction = session.snapshot;
      const item = commit ? interaction.placeholder : null;
      const committed = item !== null;
      const changed =
        committed &&
        session.preview !== layout &&
        shareLayout(session.preview, layout) !== layout;
      const events: GridEvent[] = [];
      const next = committed
        ? forActive(session.preview, interaction.kind === 'drop')
        : authored;
      session = null;
      if (changed) {
        const reason = interaction.kind === 'drag' ? 'move' : interaction.kind;
        change(next, reason, events, true, true);
      } else {
        authored = next;
      }
      events.push({
        type: 'interactionEnd',
        interaction,
        committed,
        reason: committed ? 'commit' : 'cancel',
      });
      const result = Object.freeze({
        committed,
        changed,
        item: committed ? findItem(layout, item.id)! : null,
      });
      publish(events);
      return result;
    }),

    serialize: alive((opts) =>
      serialize(authored, breakpoints, opts?.includeData !== false),
    ),
    restore: alive((input) => {
      const notices: NormalizeIssue[] = [];
      const next = authoredMap(
        restoreLayouts(input, breakpoints, config, notices),
        breakpoints,
        authored,
      );
      const events: GridEvent[] = [];
      interrupt(events);
      clear();
      change(next, 'restore', events, false);
      reportIssues(events, notices);
      publish(events);
    }),
    undo: alive(() => travel(true)),
    redo: alive(() => travel(false)),
    canUndo: alive(() => snapshot.canUndo),
    canRedo: alive(() => snapshot.canRedo),
    clearHistory: alive(() => {
      clear();
      const events: GridEvent[] = [];
      historyEvent(events);
      publish(events);
    }),

    subscribe: alive((callback) => {
      if (typeof callback !== 'function') fail('INVALID_ARGUMENT');
      const listener = { callback };
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }),
    destroy() {
      if (destroyed) return;
      const events: GridEvent[] = [];
      interrupt(events);
      destroyed = true;
      publish(events, true);
    },
  };
}

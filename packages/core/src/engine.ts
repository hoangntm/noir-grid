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
  const pending: GridEvent[] = [];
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

  function publish(
    reason?: ChangeReason,
    end?: Extract<GridEvent, { type: 'interactionEnd' }>,
    normalized?: NormalizeIssue[],
    forceLayout = false,
    interactionEvent?: GridEvent,
  ): void {
    const previous = snapshot;
    const canUndo = before.length > 0;
    const canRedo = after.length > 0;
    const historyChanged =
      canUndo !== previous.canUndo || canRedo !== previous.canRedo;
    const metricsChanged = metrics !== previous.metrics;
    const optionsChanged = config !== previous.options;
    const breakpointChanged = active.name !== previous.breakpoint;
    const layoutChanged = layout !== previous.layout;
    if (
      layoutChanged ||
      optionsChanged ||
      breakpointChanged ||
      metricsChanged ||
      historyChanged ||
      (session?.snapshot ?? null) !== previous.interaction
    ) {
      snapshot = snapshotFor(previous.version + 1);
    }
    function emit(event: GridEvent): void {
      pending.push(Object.freeze(event));
    }
    if (end?.reason === 'interrupted') emit(end);
    if (optionsChanged)
      emit({
        type: 'optionsChange',
        options: config,
        previous: previous.options,
      });
    if (breakpointChanged)
      emit({
        type: 'breakpointChange',
        breakpoint: active.name,
        previous: previous.breakpoint,
        cols: active.cols,
      });
    if (reason && (layoutChanged || forceLayout))
      emit(layoutEvent(previous.layout, reason, end?.committed === true));
    if (metricsChanged) emit({ type: 'metricsChange', metrics });
    if (historyChanged) emit({ type: 'historyChange', canUndo, canRedo });
    if (normalized) {
      issues = Object.freeze(normalized);
      if (issues.length) emit({ type: 'normalize', issues });
    }
    if (end && end.reason !== 'interrupted') emit(end);
    if (interactionEvent) emit(interactionEvent);
    if (dispatching) return;
    dispatching = true;
    for (const event of pending) {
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
    if (destroyed) listeners.clear();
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

  function closeInteraction(reason: 'commit' | 'cancel' | 'interrupted') {
    if (!session) return;
    const interaction = session.snapshot;
    session = null;
    return {
      type: 'interactionEnd',
      interaction,
      committed: reason === 'commit',
      reason,
    } as const;
  }

  function layoutEvent(
    oldLayout: Layout,
    reason: ChangeReason,
    fromInteraction: boolean,
  ): GridEvent {
    const previous = new Map(oldLayout.map((item) => [item.id, item]));
    const current = new Set<string>();
    const changedIds: string[] = [];
    const addedIds: string[] = [];
    for (const item of layout) {
      current.add(item.id);
      if (!previous.has(item.id)) addedIds.push(item.id);
      if (previous.get(item.id) !== item) changedIds.push(item.id);
    }
    const removedIds = oldLayout
      .filter(({ id }) => !current.has(id))
      .map(({ id }) => id);
    return {
      type: 'layoutChange',
      reason,
      layout,
      layouts: authored,
      breakpoint: active.name,
      fromInteraction,
      changedIds: Object.freeze(changedIds),
      addedIds: Object.freeze(addedIds),
      removedIds: Object.freeze(removedIds),
    };
  }

  function selectVisible(): void {
    layout = shareLayout(
      visibleLayout(authored, breakpoints, active, config),
      layout,
    );
  }

  function configure(
    next: GridOptions,
    width: number,
    notices?: NormalizeIssue[],
  ): void {
    const previous = config;
    const old = active;
    const breakpointsChanged =
      next.cols !== config.cols || next.breakpoints !== config.breakpoints;
    const reflow =
      breakpointsChanged ||
      next.compact !== config.compact ||
      next.preventCollision !== config.preventCollision ||
      next.maxRows !== config.maxRows;
    const list = breakpointsChanged ? orderedBreakpoints(next) : breakpoints;
    const bp =
      breakpointsChanged || width !== metrics.containerWidth
        ? activeBreakpoint(list, width, next.initialBreakpoint)
        : active;
    if (reflow) {
      const sources = Object.fromEntries(
        breakpoints.flatMap(({ name, cols }) =>
          authored[name] ? [[name, { cols, items: authored[name]! }]] : [],
        ),
      );
      const mapped = transferLayouts(sources, list, next, notices!);
      if (!Object.keys(mapped).length) {
        mapped[bp.name] = transferLayout(
          { cols: old.cols, items: layout },
          bp.name,
          bp.cols,
          next,
          notices!,
        );
      }
      authored = authoredMap(mapped, list, authored);
      clear();
    }
    const end =
      reflow ||
      bp.name !== old.name ||
      (previous.draggable && !next.draggable) ||
      (previous.resizable && !next.resizable)
        ? closeInteraction('interrupted')
        : undefined;
    config = next;
    breakpoints = list;
    active = bp;
    if (reflow || old.name !== active.name) selectVisible();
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
    }
    trim();
    publish(notices ? 'options' : 'breakpoint', end, notices);
  }

  function change(
    next: ResponsiveLayouts,
    reason: ChangeReason,
    history: boolean,
  ): void {
    if (history && config.historyLimit) {
      before.push({ before: authored, after: next, reason });
      after = [];
      trim();
    }
    authored = next;
    selectVisible();
  }

  function forActive(
    next: Layout,
    inserted?: NormalizeIssue[],
  ): ResponsiveLayouts {
    const map = draft(authored);
    map[active.name] = shareLayout(next, layout);
    if (inserted) reconcile(map, breakpoints, config, inserted, false);
    return authoredMap(map, breakpoints, authored);
  }

  function mutation(
    result: ResponsiveLayouts,
    reason: ChangeReason,
    history = true,
    notices?: NormalizeIssue[],
  ): boolean {
    const restoring = reason === 'restore';
    const changed = result !== authored || restoring;
    const end = changed ? closeInteraction('interrupted') : undefined;
    if (restoring) clear();
    if (changed) change(result, reason, history);
    publish(reason, end, notices, changed);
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
    const end = closeInteraction('interrupted');
    const entry = (undo ? before : after).pop();
    if (entry) {
      (undo ? after : before).push(entry);
      change(undo ? entry.before : entry.after, undo ? 'undo' : 'redo', false);
    }
    publish(undo ? 'undo' : 'redo', end);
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
      if (next === config) issues = EMPTY_ISSUES;
      else configure(next, metrics.containerWidth, []);
    }),
    setContainerWidth: alive((width) => {
      if (!Number.isFinite(width) || width < 0) fail('INVALID_ARGUMENT');
      if (width && width !== metrics.containerWidth) configure(config, width);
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
      mutation(forActive(result.layout, notices), 'add', true, notices);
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
      publish(undefined, undefined, undefined, false, {
        type: 'interactionStart',
        interaction: session.snapshot,
      });
      return true;
    }),

    updateInteraction: alive((input) => {
      if (!session) return IDLE_UPDATE;
      const previous = session.snapshot;
      const result = update(session, input, layout, config, metrics);
      const next = session.snapshot;
      publish(
        undefined,
        undefined,
        undefined,
        false,
        result.changed || previous.rect !== next.rect
          ? { type: 'interactionUpdate', interaction: next }
          : undefined,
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
      const next = committed
        ? forActive(
            session.preview,
            interaction.kind === 'drop' ? [] : undefined,
          )
        : authored;
      const end = closeInteraction(committed ? 'commit' : 'cancel');
      const reason = interaction.kind === 'drag' ? 'move' : interaction.kind;
      if (changed) change(next, reason, true);
      else authored = next;
      const result = Object.freeze({
        committed,
        changed,
        item: committed ? findItem(layout, item.id)! : null,
      });
      publish(changed ? reason : undefined, end);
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
      mutation(next, 'restore', false, notices);
    }),
    undo: alive(() => travel(true)),
    redo: alive(() => travel(false)),
    canUndo: alive(() => snapshot.canUndo),
    canRedo: alive(() => snapshot.canRedo),
    clearHistory: alive(() => {
      clear();
      publish();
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
      destroyed = true;
      publish(undefined, closeInteraction('interrupted'));
    },
  };
}

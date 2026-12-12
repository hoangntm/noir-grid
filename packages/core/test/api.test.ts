import { expect, test, vi } from 'vitest';
import {
  announcementContext,
  computeMetrics,
  createGrid,
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_BREAKPOINTS,
  DEFAULT_OPTIONS,
  deriveLayout,
  findFreePosition,
  GridError,
  isGridError,
  isSerializedLayout,
  migrateSerialized,
  normalizeLayout,
  resolveKeyboardCommand,
  selectBreakpoint,
  SERIALIZED_VERSION,
} from '../src/index.js';
import type {
  Breakpoint,
  GridEvent,
  GridOptions,
  InteractionUpdate,
  Layout,
  LayoutItem,
  ResizeHandle,
} from '../src/index.js';

const cell = (id: string, x = 0, y = 0, w = 1, h = 1): LayoutItem => ({
  id,
  x,
  y,
  w,
  h,
});
const journal = (grid: ReturnType<typeof createGrid>) => {
  const events: GridEvent[] = [];
  grid.subscribe((event) => events.push(event));
  return events;
};

test('options validate every field, copy nested values and ignore unknown or undefined keys', () => {
  const bad: unknown[] = [
    null,
    { cols: 0 },
    { cols: 1.5 },
    { rowHeight: Infinity },
    { rowHeight: 0 },
    { gap: [1] },
    { gap: [-1, 1] },
    { gap: [1, NaN] },
    { compact: 'diagonal' },
    { preventCollision: 1 },
    { draggable: null },
    { resizable: 'yes' },
    { maxRows: -1 },
    { breakpoints: [] },
    { breakpoints: [{ name: '', cols: 3, minWidth: 2 }] },
    { breakpoints: [{ name: 'x', cols: 0, minWidth: 2 }] },
    { breakpoints: [{ name: 'x', cols: 3, minWidth: -1 }] },
    {
      breakpoints: [
        { name: 'x', cols: 3, minWidth: 2 },
        { name: 'x', cols: 4, minWidth: 3 },
      ],
    },
    {
      breakpoints: [
        { name: 'x', cols: 3, minWidth: 2 },
        { name: 'y', cols: 4, minWidth: 2 },
      ],
    },
    { breakpoints: [null] },
    { breakpoints: [{ name: 'x', cols: '2', minWidth: '4' }] },
    { initialBreakpoint: 'bad' },
    { dir: 'left' },
    { resizeHandles: ['se', 'se'] },
    { resizeHandles: ['west'] },
    { resizeHandles: 'se' },
    { historyLimit: -1 },
    { historyLimit: 0.5 },
  ];
  const grid = createGrid();
  expect(grid.getOptions()).toBe(DEFAULT_OPTIONS);
  for (const value of bad) {
    expect(() => grid.setOptions(value as Partial<GridOptions>)).toThrow(
      expect.objectContaining({ code: 'INVALID_OPTIONS' }),
    );
  }
  const gap: [number, number] = [4, 3];
  const handles: ResizeHandle[] = ['s'];
  const breakpoints = [
    { name: 'a', cols: 4, minWidth: 200 },
    { name: 'b', cols: 6, minWidth: 600 },
  ];
  grid.setOptions({
    breakpoints,
    initialBreakpoint: 'a',
    gap,
    resizeHandles: handles,
  });
  expect(grid.getBreakpoint()).toBe('a');
  expect(grid.getCols()).toBe(4);
  breakpoints[0]!.cols = 2;
  gap[1] = 0;
  handles.push('e');
  const opts = grid.getOptions();
  expect(opts).toMatchObject({
    gap: [4, 3],
    resizeHandles: ['s'],
    breakpoints: [{ cols: 4 }, { cols: 6 }],
  });
  expect(Object.isFrozen(opts.breakpoints![0])).toBe(true);
  grid.setOptions({
    ...opts,
    cols: undefined,
    unknown: 9,
  } as Partial<GridOptions>);
  expect(grid.getOptions()).toBe(opts);
  expect(() => grid.setOptions({ initialBreakpoint: 'missing' })).toThrow(
    expect.objectContaining({ code: 'INVALID_OPTIONS' }),
  );
});

test('geometry formulas, SSR metrics, and same-breakpoint width changes', () => {
  const grid = createGrid(
    { cols: 4, rowHeight: 23, gap: [7, 3], compact: 'none' },
    [cell('a', 1, 2, 2, 3)],
  );
  expect(grid.getMetrics()).toEqual(
    computeMetrics({ containerWidth: 0, cols: 4, rowHeight: 23, gap: [7, 3] }),
  );
  expect(grid.getMetrics().measured).toBe(false);
  grid.setContainerWidth(102);
  expect(grid.getMetrics()).toMatchObject({ colWidth: 20.25, measured: true });
  expect(grid.toPixels(grid.getItem('a')!)).toEqual({
    left: 27.25,
    top: 52,
    width: 47.5,
    height: 75,
  });
  expect(grid.getContainerHeight()).toBe(127);
  const events = journal(grid);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  grid.setContainerWidth(20);
  expect(grid.getMetrics().colWidth).toBe(0);
  expect(grid.getInteraction()).not.toBeNull();
  expect(events.map(({ type }) => type)).toEqual([
    'interactionStart',
    'metricsChange',
  ]);
});

test('pure placement helpers check configuration and pick the closest qualifying breakpoint', () => {
  const list: readonly Breakpoint[] = [
    { name: 'a', cols: 3, minWidth: 10 },
    { name: 'b', cols: 6, minWidth: 20 },
  ];
  expect(selectBreakpoint([...list].reverse(), 20)).toEqual(list[1]);
  expect(selectBreakpoint([...list].reverse(), 0)).toEqual(list[0]);
  expect(() => selectBreakpoint([], 30)).toThrow(GridError);
  expect(() => selectBreakpoint(list, -1)).toThrow(GridError);
  expect(
    deriveLayout([cell('a', 5, 5, 5)], 12, 8, { compact: 'none' }),
  ).toEqual([cell('a', 3, 5, 3)]);
  expect(deriveLayout([cell('a', 2, 5)], 8, 8)).toEqual([cell('a', 2)]);
  expect(() => deriveLayout([], 0, 2)).toThrow(GridError);
  expect(() => normalizeLayout([], { cols: 0 })).toThrow(GridError);
  expect(() => findFreePosition([], NaN, 1, { cols: 3 })).toThrow(GridError);
  expect(findFreePosition([cell('a', 2)], 1, 1, { cols: 3, x: 2 })).toEqual({
    x: 2,
    y: 1,
  });
  expect(findFreePosition([cell('a', 0, 2)], 1, 1, { cols: 3, y: 2 })).toEqual({
    x: 1,
    y: 2,
  });
});

test('invalid item objects, metadata and layouts produce typed atomic failures', () => {
  const grid = createGrid({}, [cell('a')]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const before = grid.getSnapshot();
  const events = journal(grid);
  const invalid = [
    null,
    {},
    { ...cell(''), x: 1 },
    { ...cell('a'), minW: Infinity },
    { ...cell('a'), maxH: -Infinity },
    { ...cell('a'), draggable: 0 },
    { ...cell('a'), resizeHandles: ['up'] },
  ];
  for (const item of invalid) {
    expect(() => grid.setLayout([item as LayoutItem])).toThrow(
      expect.objectContaining({ code: 'INVALID_ITEM' }),
    );
  }
  expect(() => grid.setLayout(null as unknown as Layout)).toThrow(GridError);
  expect(() =>
    grid.setLayout({ default: 'wrong' as unknown as Layout }),
  ).toThrow(GridError);
  expect(() => grid.updateItem('a', null as never)).toThrow(GridError);
  expect(grid.getSnapshot()).toBe(before);
  expect(events).toHaveLength(0);
  const err = new GridError('INVALID_ITEM', 'bad item', { id: 'a' });
  expect(err.name).toBe('GridError');
  expect(err.details).toEqual({ id: 'a' });
  expect(isGridError(err)).toBe(true);
  expect(isGridError(err, 'INVALID_ARGUMENT')).toBe(false);
  expect(isGridError(null)).toBe(false);
});

test('API move and resize can edit static items, but other statics and preventCollision block targets', () => {
  const grid = createGrid(
    { cols: 4, compact: 'none', preventCollision: true },
    [
      { ...cell('a'), static: true },
      cell('b', 2),
      { ...cell('s', 3), static: true },
    ],
  );
  expect(grid.moveItem('a', 3, 0)).toBe(false);
  expect(grid.moveItem('a', 2, 0)).toBe(false);
  expect(grid.moveItem('a', 1, 1)).toBe(true);
  expect(grid.resizeItem('a', 100, 1)).toBe(true);
  expect(grid.getItem('a')).toMatchObject({ x: 1, w: 3 });
  expect(grid.resizeItem('a', 100, 1)).toBe(false);
  expect(grid.addItem({ id: 'lower', x: 1, w: 1, h: 1 })).toMatchObject({
    x: 1,
    y: 0,
  });
  for (const [x, reason] of [
    [2, 'occupied'],
    [3, 'static'],
  ] as const) {
    expect(() => grid.addItem(cell('new', x))).toThrow(
      expect.objectContaining({
        code: 'NO_SPACE',
        details: { id: 'new', reason },
      }),
    );
  }
});

test('deterministic hop-over works along both compaction axes', () => {
  const vertical = createGrid({ cols: 1 }, [cell('a'), cell('b', 0, 1)]);
  expect(vertical.moveItem('a', 0, 0)).toBe(false);
  vertical.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  expect(
    vertical.updateInteraction({ type: 'step', dx: 0, dy: 1 }),
  ).toMatchObject({
    changed: true,
    interaction: {
      placeholder: { y: 1 },
      displacedIds: ['b'],
    },
  });
  expect(vertical.getItem('a')?.y).toBe(0);
  expect(vertical.endInteraction()).toMatchObject({
    changed: true,
    item: { y: 1 },
  });
  const horizontal = createGrid({ cols: 4, compact: 'horizontal' }, [
    cell('a'),
    cell('b', 1),
  ]);
  expect(horizontal.moveItem('a', 1, 0)).toBe(true);
  expect(horizontal.getLayout().map(({ id }) => id)).toEqual(['b', 'a']);
});

test('rect-only pointer updates, blocked updates, and same-target short circuit preserve preview identity', () => {
  const grid = createGrid(
    { cols: 4, compact: 'none', rowHeight: 10, gap: [0, 0] },
    [cell('a'), { ...cell('s', 1), static: true }],
  );
  grid.setContainerWidth(40);
  const events = journal(grid);
  expect(grid.updateInteraction({ type: 'cells', dx: 1, dy: 0 })).toEqual({
    changed: false,
    blocked: false,
    interaction: null,
  });
  expect(grid.endInteraction()).toEqual({
    committed: false,
    changed: false,
    item: null,
  });
  grid.startInteraction({ kind: 'drag', id: 'a' });
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 2, dy: 0 }),
  ).toMatchObject({
    changed: false,
    blocked: false,
    interaction: { rect: { left: 2 } },
  });
  let snapshot = grid.getSnapshot();
  grid.updateInteraction({ type: 'pointer', dx: 2, dy: 0 });
  expect(grid.getSnapshot()).toBe(snapshot);
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 10, dy: 0 }).blocked,
  ).toBe(true);
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 11, dy: 0 }),
  ).toMatchObject({ blocked: true, interaction: { rect: { left: 11 } } });
  snapshot = grid.getSnapshot();
  const count = events.length;
  expect(grid.updateInteraction({ type: 'cells', dx: 1, dy: 0 }).blocked).toBe(
    true,
  );
  expect(events).toHaveLength(count + 1);
  expect(grid.getSnapshot().preview).toBe(snapshot.preview);
  expect(
    grid.updateInteraction({ type: 'position', left: 30, top: 3 }).changed,
  ).toBe(true);
  expect(grid.getPlaceholder()?.x).toBe(3);
  grid.endInteraction(false);
  expect(grid.getLayout()).toBe(grid.getPreviewLayout());
});

test('visual north/west anchors are preserved in pixel and logical space', () => {
  const grid = createGrid(
    { cols: 6, rowHeight: 10, gap: [0, 0], compact: 'none', maxRows: 8 },
    [
      {
        ...cell('a', 2, 2, 2, 2),
        resizeHandles: ['nw'],
        minW: 2,
        maxW: 4,
        minH: 2,
        maxH: 3,
      },
    ],
  );
  grid.setContainerWidth(60);
  expect(grid.startInteraction({ kind: 'resize', id: 'a' })).toBe(false);
  expect(grid.startInteraction({ kind: 'resize', id: 'a', handle: 'nw' })).toBe(
    true,
  );
  expect(
    grid.updateInteraction({ type: 'pointer', dx: -60, dy: -60 }).interaction,
  ).toMatchObject({
    placeholder: { x: 0, y: 1, w: 4, h: 3 },
    rect: { left: 0, top: 10, width: 40, height: 30 },
  });
  expect(
    grid.updateInteraction({ type: 'cells', dx: 60, dy: 60 }).interaction,
  ).toMatchObject({
    placeholder: { x: 2, y: 2, w: 2, h: 2 },
  });
  grid.endInteraction();
  grid.startInteraction({
    kind: 'resize',
    id: 'a',
    source: 'keyboard',
    handle: 'n',
  });
  expect(grid.getInteraction()?.handle).toBeNull();
  expect(
    grid.updateInteraction({ type: 'cells', dx: 1, dy: 1 }).interaction
      ?.placeholder,
  ).toMatchObject({ w: 3, h: 3 });
  grid.endInteraction();
  expect(grid.resizeItem('a', 2, 2)).toBe(true);
});

test('interaction validation applies to the current kind and input source', () => {
  const grid = createGrid({ resizable: false }, [
    { ...cell('a'), draggable: false },
    cell('b', 1),
  ]);
  expect(grid.startInteraction({ kind: 'drag', id: 'a' })).toBe(false);
  expect(grid.startInteraction({ kind: 'resize', id: 'b' })).toBe(false);
  grid.setOptions({ resizable: true });
  grid.startInteraction({ kind: 'resize', id: 'b' });
  const rejected = (update: InteractionUpdate) =>
    expect(() => grid.updateInteraction(update)).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT' }),
    );
  rejected({ type: 'outside' });
  rejected({ type: 'position', left: 0, top: 0 });
  rejected({ type: 'step', dx: 1, dy: 0 });
  rejected({ type: 'cells', dx: 0, dy: NaN });
  grid.endInteraction(false);
  grid.startInteraction({ kind: 'drag', id: 'b', source: 'keyboard' });
  rejected({ type: 'step', dx: 1, dy: -1 });
  rejected({ type: 'step', dx: 0, dy: 0 });
  rejected({ type: 'step', dx: 2 as 1, dy: 0 });
  rejected({ type: 'position', left: Infinity, top: 0 });
  grid.endInteraction(false);
  grid.startInteraction({
    kind: 'drop',
    item: { id: 'c', x: NaN, w: 1, h: 1 },
    source: 'keyboard',
  });
  rejected({ type: 'pointer', dx: 0, dy: 0 });
  rejected({ type: 'cells', dx: 0, dy: 0 });
  rejected({ type: 'step', dx: 1, dy: 0 });
});

test('responsive reconciliation, drop commits and metadata patches cover all authored layouts', () => {
  const grid = createGrid(
    { breakpoints: DEFAULT_BREAKPOINTS, compact: 'none' },
    {
      lg: [cell('a', 4, 0, 4)],
      sm: [cell('b', 2)],
    },
  );
  expect(
    grid.getIssues().filter(({ code }) => code === 'MISSING_ITEM_FILLED'),
  ).toHaveLength(2);
  expect(grid.getLayouts().sm).toEqual([cell('a', 1), cell('b', 2)]);
  grid.setContainerWidth(800);
  grid.startInteraction({ kind: 'drop', item: { id: 'c', w: 2, h: 1 } });
  grid.updateInteraction({ type: 'position', left: 0, top: 200 });
  const events = journal(grid);
  expect(grid.endInteraction()).toMatchObject({
    changed: true,
    item: { id: 'c', y: 3 },
  });
  expect(events[0]).toMatchObject({
    type: 'layoutChange',
    reason: 'drop',
    fromInteraction: true,
    addedIds: ['c'],
  });
  expect(Object.keys(grid.getLayouts())).toEqual(['lg', 'md', 'sm']);
  expect(grid.getLayouts().lg?.find(({ id }) => id === 'c')?.w).toBe(3);
  expect(grid.getLayouts().sm?.find(({ id }) => id === 'c')?.w).toBe(1);
  const data = { title: 'A' };
  expect(grid.updateItem('c', { x: 3, w: 1, draggable: false, data })).toBe(
    true,
  );
  expect(grid.getItem('c')).toMatchObject({ x: 3, w: 1, draggable: false });
  expect(grid.getLayouts().lg?.find(({ id }) => id === 'c')).toMatchObject({
    x: 0,
    w: 3,
    draggable: false,
  });
  expect(grid.updateItem('c', { data, static: true })).toBe(true);
  expect(grid.updateItem('c', { data, static: true })).toBe(false);
  expect(grid.updateItem('c', { data: undefined, static: undefined })).toBe(
    true,
  );
  expect(grid.getItem('c')).not.toHaveProperty('data');
  expect(grid.removeItem('c')).toBe(true);
  expect(
    Object.values(grid.getLayouts()).every((items) =>
      items.every(({ id }) => id !== 'c'),
    ),
  ).toBe(true);
  expect(grid.startInteraction({ kind: 'resize', id: 'a' })).toBe(true);
});

test('history is globally shared, trims immediately and clearHistory leaves a preview active', () => {
  const grid = createGrid(
    { breakpoints: DEFAULT_BREAKPOINTS, compact: 'none', historyLimit: 3 },
    [cell('a', 1)],
  );
  expect(grid.redo()).toBe(false);
  for (const x of [2, 3, 4, 5]) grid.moveItem('a', x, 0);
  grid.setContainerWidth(100);
  expect(grid.getBreakpoint()).toBe('xs');
  expect(Object.keys(grid.getLayouts())).toEqual(['lg']);
  grid.setOptions({ historyLimit: 1 });
  expect(grid.undo()).toBe(true);
  expect(grid.getLayouts().lg?.[0]?.x).toBe(4);
  expect(grid.undo()).toBe(false);
  expect(grid.redo()).toBe(true);
  expect(grid.getLayouts().lg?.[0]?.x).toBe(5);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  grid.clearHistory();
  expect(grid.getInteraction()).not.toBeNull();
  expect(grid.canUndo()).toBe(false);
  grid.setOptions({ historyLimit: 0 });
  grid.setLayout([cell('a', 0, 1)], { history: false });
  expect(grid.canUndo()).toBe(false);
  expect(grid.canRedo()).toBe(false);
});

test('authored map replacement, derived interaction commits and column reconfiguration', () => {
  const grid = createGrid(
    { breakpoints: DEFAULT_BREAKPOINTS, compact: 'none' },
    {
      lg: [cell('a', 6)],
      xs: [cell('a', 0, 3)],
    },
  );
  grid.setContainerWidth(800);
  expect(grid.getLayouts().md).toBeUndefined();
  grid.startInteraction({ kind: 'drag', id: 'a' });
  expect(grid.endInteraction().changed).toBe(false);
  expect(grid.getLayouts().md).toEqual(grid.getLayout());
  grid.setLayout({ lg: [cell('a', 6)] });
  expect(Object.keys(grid.getLayouts())).toEqual(['lg']);
  const events = journal(grid);
  grid.setOptions({ breakpoints: [{ name: 'lg', minWidth: 0, cols: 5 }] });
  expect(events.map(({ type }) => type)).toEqual([
    'optionsChange',
    'breakpointChange',
    'layoutChange',
    'metricsChange',
    'historyChange',
    'normalize',
  ]);
  expect(grid.getItem('a')?.x).toBe(3);
  grid.setOptions({ breakpoints: null, cols: 4 });
  expect(grid.getLayouts().default).toHaveLength(1);
  expect(grid.getIssues().map(({ code }) => code)).toEqual([
    'UNKNOWN_BREAKPOINT',
    'COLS_MISMATCH',
  ]);
});

test('serialization has canonical known fields, safe breakpoint keys, data sharing and format guards', () => {
  const data = { note: 'ok' };
  const input = {
    ...cell('a'),
    maxW: Infinity,
    maxH: 4,
    static: false,
    draggable: false,
    resizable: true,
    resizeHandles: ['s'] as const,
    extra: 'drop',
    data,
  };
  const grid = createGrid(
    {
      breakpoints: [
        { name: '10', minWidth: 2, cols: 4 },
        { name: '2', minWidth: 0, cols: 4 },
      ],
    },
    { '10': [input], '2': [input] },
  );
  expect(Object.keys(grid.getLayouts())).toEqual(['10', '2']);
  const saved = grid.serialize();
  expect(saved.version).toBe(SERIALIZED_VERSION);
  expect(Object.keys(saved.layouts)).toEqual(['10', '2']);
  expect(Object.keys(saved.layouts['10']!.items[0]!)).toEqual([
    'id',
    'x',
    'y',
    'w',
    'h',
    'maxH',
    'static',
    'draggable',
    'resizable',
    'resizeHandles',
    'data',
  ]);
  expect(saved.layouts['10']!.items[0]!.data).toBe(data);
  expect(
    grid.serialize({ includeData: false }).layouts['10']!.items[0],
  ).not.toHaveProperty('data');
  const clone = createGrid(grid.getOptions());
  clone.restore(saved);
  expect(JSON.stringify(clone.serialize())).toBe(JSON.stringify(saved));
  expect(isSerializedLayout(saved)).toBe(true);
  expect(migrateSerialized(saved)).toEqual(saved);
  for (const input of [
    null,
    { version: 0 },
    { version: 1.1 },
    { version: 1, layouts: [] },
    { version: 1, layouts: { a: { cols: '4', items: [] } } },
    { version: 1, layouts: { a: { cols: 0, items: [] } } },
  ]) {
    expect(isSerializedLayout(input)).toBe(false);
    expect(() => migrateSerialized(input)).toThrow(
      expect.objectContaining({ code: 'INVALID_SERIALIZED' }),
    );
  }
  const malformedItem = {
    version: 1,
    layouts: { a: { cols: 2, items: [null] } },
  };
  expect(isSerializedLayout(malformedItem)).toBe(false);
  expect(() => migrateSerialized(malformedItem)).toThrow(
    expect.objectContaining({ code: 'INVALID_ITEM' }),
  );
  expect(() => migrateSerialized({ version: 2 })).toThrow(
    expect.objectContaining({ code: 'UNSUPPORTED_VERSION' }),
  );
});

test('single-breakpoint restore chooses closest column count and breaks ties toward more columns', () => {
  const grid = createGrid({ cols: 6, compact: 'none' });
  grid.restore({
    version: 1,
    layouts: {
      smaller: { cols: 4, items: [cell('b')] },
      larger: { cols: 8, items: [cell('a', 4)] },
    },
  });
  expect(grid.getLayout()).toEqual([cell('a', 3)]);
  expect(grid.getIssues().map(({ code }) => code)).toEqual([
    'UNKNOWN_BREAKPOINT',
    'COLS_MISMATCH',
  ]);
  expect(() =>
    grid.restore({
      version: 1,
      layouts: { default: { cols: 4, items: [cell('a', 0, Infinity)] } },
    }),
  ).toThrow(expect.objectContaining({ code: 'INVALID_ITEM' }));
});

test('dispatch is FIFO under re-entrancy, with frozen events and live subscription membership', () => {
  const grid = createGrid({ compact: 'none' }, [cell('a')]);
  const log: string[] = [];
  const seen: number[] = [];
  let remove = () => {};
  grid.subscribe((event) => {
    log.push(`first:${event.type}`);
    seen.push(grid.getSnapshot().version);
    if (event.type === 'layoutChange' && event.reason === 'move') {
      remove();
      grid.subscribe((ev) => log.push(`new:${ev.type}`));
      grid.setOptions({ rowHeight: 42 });
    }
  });
  remove = grid.subscribe((event) => log.push(`removed:${event.type}`));
  grid.subscribe((event) => log.push(`last:${event.type}`));
  expect(() => grid.subscribe(null as never)).toThrow(
    expect.objectContaining({ code: 'INVALID_ARGUMENT' }),
  );
  grid.moveItem('a', 1, 2);
  remove();
  expect(log).toEqual([
    'first:layoutChange',
    'last:layoutChange',
    'first:historyChange',
    'last:historyChange',
    'new:historyChange',
    'first:optionsChange',
    'last:optionsChange',
    'new:optionsChange',
    'first:metricsChange',
    'last:metricsChange',
    'new:metricsChange',
  ]);
  expect(seen).toEqual([1, 2, 2, 2]);
});

test('destroy cancels once, removes listeners and guards every returned method', () => {
  const grid = createGrid({}, [cell('a')]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const listener = vi.fn();
  const unsubscribe = grid.subscribe(listener);
  grid.destroy();
  grid.destroy();
  unsubscribe();
  expect(listener).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ type: 'interactionEnd', reason: 'interrupted' }),
  );
  for (const [name, method] of Object.entries(grid)) {
    if (name !== 'destroy')
      expect(() => method()).toThrow(
        expect.objectContaining({ code: 'DESTROYED' }),
      );
  }
});

test('keyboard commands and English announcements match the shared adapter contract', () => {
  const key = (key: string, lifted = true, shiftKey = false, modifiers = {}) =>
    resolveKeyboardCommand(
      {
        key,
        shiftKey,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        ...modifiers,
      },
      { lifted, dir: 'ltr' },
    );
  expect(key(' ', false)).toEqual({ type: 'lift' });
  expect(key('Enter')).toEqual({ type: 'drop' });
  expect(key('Escape')).toEqual({ type: 'cancel' });
  expect(key('ArrowLeft')).toMatchObject({ dx: -1, dy: 0, op: 'move' });
  expect(key('ArrowRight')).toMatchObject({ dx: 1, dy: 0, op: 'move' });
  expect(key('ArrowUp')).toMatchObject({ dx: 0, dy: -1, op: 'move' });
  expect(key('ArrowDown', true, true)).toMatchObject({
    dx: 0,
    dy: 1,
    op: 'resize',
  });
  expect(key('ArrowDown', false)).toBeNull();
  expect(key('Escape', false)).toBeNull();
  expect(key('Tab')).toBeNull();
  for (const modifier of ['altKey', 'metaKey', 'ctrlKey'])
    expect(key('ArrowLeft', true, false, { [modifier]: true })).toBeNull();
  const a = DEFAULT_ANNOUNCEMENTS;
  const c = announcementContext(cell('a', 2, 1, 4, 2), 'Sales');
  expect(a.lifted(c)).toBe('Picked up Sales. Column 3, row 2, 4 by 2.');
  expect(a.moved(c)).toBe('Sales, column 3, row 2, 4 by 2.');
  expect(a.resized(c)).toBe('Sales resized to 4 by 2, column 3, row 2.');
  expect(a.dropped(c)).toBe('Dropped Sales at column 3, row 2, 4 by 2.');
  expect(a.dropped({ ...c, displaced: 1 })).toMatch(/1 other widget moved\.$/);
  expect(a.dropped({ ...c, displaced: 2 })).toMatch(/2 other widgets moved\.$/);
  expect(a.cancelled(c)).toBe('Cancelled. Sales returned to column 3, row 2.');
  expect(a.blocked({ ...c, op: 'resize' })).toBe(
    'Sales cannot be resized further.',
  );
  expect(a.blocked({ ...c, direction: 'left' })).toBe(
    'Sales cannot move left.',
  );
  expect(a.locked(c)).toBe('Sales is locked and cannot be moved.');
  expect(a.added(c)).toBe('Added Sales at column 3, row 2, 4 by 2.');
  expect(a.removed(c)).toBe('Removed Sales.');
  expect(a.instructions).toMatch(/^Press Space or Enter/);
});

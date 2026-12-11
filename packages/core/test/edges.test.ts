import { expect, test, vi } from 'vitest';
import {
  createGrid,
  DEFAULT_BREAKPOINTS,
  normalizeLayout,
  resolveKeyboardCommand,
} from '../src/index.js';
import type { GridEvent, LayoutItem } from '../src/index.js';

const item = (id: string, x = 0, y = 0, w = 1, h = 1): LayoutItem => ({
  id,
  x,
  y,
  w,
  h,
});
const eventsOf = (grid: ReturnType<typeof createGrid>) => {
  const events: GridEvent[] = [];
  grid.subscribe((event) => events.push(event));
  return events;
};

test('E1 — item wider than columns', () => {
  const grid = createGrid({ cols: 2 }, [{ ...item('a', 4, 0, 7), minW: 4 }]);
  expect(grid.getItem('a')).toMatchObject({ x: 0, w: 2, minW: 4 });
  expect(grid.getIssues()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: 'WIDER_THAN_COLS' }),
    ]),
  );
  grid.setOptions({ cols: 4 });
  expect(grid.getItem('a')?.w).toBe(4);
});

test('E2 — breakpoint change uses authored and derived layouts, preserving history', () => {
  const grid = createGrid(
    { breakpoints: DEFAULT_BREAKPOINTS, compact: 'none' },
    {
      lg: [item('a', 5, 0, 4)],
      sm: [item('a', 1, 2, 3)],
    },
  );
  expect(grid.moveItem('a', 6, 0)).toBe(true);
  const events = eventsOf(grid);
  grid.setContainerWidth(800);
  expect(grid.getItem('a')).toMatchObject({ x: 4, w: 3 });
  expect(events.map(({ type }) => type)).toEqual([
    'breakpointChange',
    'layoutChange',
    'metricsChange',
  ]);
  grid.setContainerWidth(500);
  expect(grid.getItem('a')).toMatchObject({ x: 1, y: 2, w: 3 });
  expect(Object.keys(grid.getLayouts())).toEqual(['lg', 'sm']);
  expect(grid.canUndo()).toBe(true);
});

test('E3 — breakpoint change interrupts an active drag first', () => {
  const grid = createGrid({ breakpoints: DEFAULT_BREAKPOINTS }, [item('a')]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const events = eventsOf(grid);
  grid.setContainerWidth(800);
  expect(events[0]).toMatchObject({
    type: 'interactionEnd',
    reason: 'interrupted',
    committed: false,
  });
  expect(events.map(({ type }) => type)).toEqual([
    'interactionEnd',
    'breakpointChange',
    'metricsChange',
  ]);
  expect(grid.getInteraction()).toBeNull();
});

test('E4 — static blocking a pointer target is skipped by keyboard', () => {
  const grid = createGrid({ cols: 4, compact: 'none' }, [
    item('a'),
    { ...item('s', 1, 0, 2), static: true },
  ]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  expect(grid.updateInteraction({ type: 'cells', dx: 1, dy: 0 })).toMatchObject(
    { blocked: true, changed: false },
  );
  expect(grid.getPlaceholder()?.x).toBe(0);
  grid.endInteraction(false);
  grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  expect(grid.updateInteraction({ type: 'step', dx: 1, dy: 0 })).toMatchObject({
    changed: true,
    blocked: false,
  });
  expect(grid.getPlaceholder()?.x).toBe(3);
  expect(grid.updateInteraction({ type: 'step', dx: 1, dy: 0 }).blocked).toBe(
    true,
  );
});

test('E5 — full-width static header stops vertical compaction', () => {
  const grid = createGrid({ cols: 3 }, [
    item('a', 0, 12),
    { ...item('header', 0, 0, 3, 2), static: true },
  ]);
  expect(grid.getItem('a')?.y).toBe(2);
  grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  expect(grid.updateInteraction({ type: 'step', dx: 0, dy: -1 }).blocked).toBe(
    true,
  );
});

test('E6 — empty layout has zero height and accepts first-fit add', () => {
  const grid = createGrid();
  expect(grid.getSnapshot()).toMatchObject({
    rows: 0,
    containerHeight: 0,
    layout: [],
  });
  expect(grid.serialize()).toEqual({
    version: 1,
    layouts: { default: { cols: 12, items: [] } },
  });
  expect(grid.undo()).toBe(false);
  expect(grid.addItem({ id: 'a', w: 1, h: 1 })).toEqual(item('a'));
});

test('E7 — duplicate ids throw atomically at every ingress', () => {
  const a = item('a');
  const grid = createGrid({}, [a]);
  const events = eventsOf(grid);
  const before = grid.getSnapshot();
  for (const action of [
    () => createGrid({}, [a, a]),
    () => grid.setLayout([a, a]),
    () =>
      grid.restore({
        version: 1,
        layouts: { default: { cols: 12, items: [a, a] } },
      }),
    () => grid.addItem(a),
    () => grid.startInteraction({ kind: 'drop', item: a }),
  ])
    expect(action).toThrow(expect.objectContaining({ code: 'DUPLICATE_ID' }));
  expect(grid.getSnapshot()).toBe(before);
  expect(events).toEqual([]);
});

test('E8 — unknown ids throw only for commands that need an existing item', () => {
  const grid = createGrid();
  expect(grid.getItem('missing')).toBeUndefined();
  expect(grid.removeItem('missing')).toBe(false);
  for (const action of [
    () => grid.moveItem('missing', 0, 1),
    () => grid.resizeItem('missing', 1, 1),
    () => grid.updateItem('missing', {}),
    () => grid.startInteraction({ kind: 'drag', id: 'missing' }),
  ])
    expect(action).toThrow(expect.objectContaining({ code: 'UNKNOWN_ID' }));
});

test('E9 — rounding, negative coordinates and non-finite numbers', () => {
  const grid = createGrid({}, [item('a', -2, -1, 0, 1.5)]);
  expect(grid.getItem('a')).toEqual(item('a', 0, 0, 1, 2));
  expect(grid.getIssues().map(({ code }) => code)).toEqual([
    'ROUNDED',
    'CLAMPED_SIZE',
    'CLAMPED_POSITION',
  ]);
  for (const n of [NaN, Infinity, -Infinity]) {
    expect(() => grid.setLayout([item('b', 0, n)])).toThrow(
      expect.objectContaining({ code: 'INVALID_ITEM' }),
    );
    expect(() => grid.moveItem('a', n, 0)).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT' }),
    );
    expect(() => grid.resizeItem('a', 1, n)).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT' }),
    );
  }
});

test('E10 — effective constraints clamp size and conflicting minimum wins', () => {
  const grid = createGrid({}, [
    { ...item('a'), minW: 3, maxW: 2, minH: 2, maxH: 4 },
  ]);
  expect(grid.getItem('a')).toMatchObject({ w: 3, h: 2, minW: 3, maxW: 2 });
  expect(grid.getIssues().map(({ code }) => code)).toEqual([
    'CONSTRAINT_CONFLICT',
    'CLAMPED_SIZE',
  ]);
  grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  expect(
    grid.updateInteraction({ type: 'step', dx: 1, dy: 0, op: 'resize' })
      .blocked,
  ).toBe(true);
});

test('E11 — accepts existing maxRows overflow while rejecting worse overflow', () => {
  const grid = createGrid({ cols: 1, compact: 'none', maxRows: 2 }, [
    item('a', 0, 2, 1, 4),
  ]);
  expect(grid.getItem('a')?.h).toBe(2);
  expect(grid.getIssues().map(({ code }) => code)).toEqual([
    'CLAMPED_SIZE',
    'MAX_ROWS_EXCEEDED',
  ]);
  expect(grid.moveItem('a', 0, 3)).toBe(false);
  expect(grid.moveItem('a', 0, 0)).toBe(true);
  expect(() => grid.addItem({ id: 'b', w: 1, h: 1 })).toThrow(
    expect.objectContaining({ code: 'NO_SPACE' }),
  );
  grid.startInteraction({ kind: 'drop', item: { id: 'b', w: 1, h: 1 } });
  expect(
    grid.updateInteraction({ type: 'position', left: 0, top: 600 }),
  ).toMatchObject({ blocked: true, changed: false });
  expect(grid.getPlaceholder()).toBeNull();
});

test('E12 — all static items refuse interactions and keep their positions', () => {
  const grid = createGrid({ cols: 2 }, [
    { ...item('a', 0, 0, 2), static: true },
    { ...item('s', 0, 2), static: true },
  ]);
  expect(grid.startInteraction({ kind: 'drag', id: 'a' })).toBe(false);
  expect(grid.startInteraction({ kind: 'resize', id: 's' })).toBe(false);
  expect(grid.addItem({ id: 'b', w: 2, h: 1 })).toMatchObject({ x: 0, y: 1 });
  expect(grid.getItem('s')?.y).toBe(2);
});

test('E13 — removing another item mid-interaction interrupts before committing', () => {
  const grid = createGrid({}, [item('a'), item('b', 1)]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const events = eventsOf(grid);
  expect(grid.removeItem('b')).toBe(true);
  expect(events.map(({ type }) => type)).toEqual([
    'interactionEnd',
    'layoutChange',
    'historyChange',
  ]);
});

test('E14 — option changes only interrupt for layout and eligibility', () => {
  const grid = createGrid({ cols: 3, compact: 'none' }, [item('a')]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  grid.setOptions({
    rowHeight: 80,
    gap: [0, 0],
    dir: 'rtl',
    historyLimit: 4,
    resizeHandles: [],
  });
  expect(grid.getInteraction()).not.toBeNull();
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 200, dy: 70 }).interaction
      ?.placeholder,
  ).toMatchObject({ x: 0, y: 1 });
  grid.setOptions({ draggable: false });
  expect(grid.getInteraction()).toBeNull();
  grid.startInteraction({ kind: 'resize', id: 'a', source: 'keyboard' });
  grid.setOptions({ compact: 'horizontal' });
  expect(grid.getInteraction()).toBeNull();
});

test('E15 — cols reduced below an item position or width', () => {
  const grid = createGrid({ cols: 12, compact: 'none' }, [item('a', 6, 2, 5)]);
  grid.setOptions({ cols: 4 });
  expect(grid.getItem('a')).toEqual(item('a', 2, 2, 2));
  expect(grid.getIssues()[0]?.code).toBe('COLS_MISMATCH');
});

test('E16 — hidden containers preserve metrics and breakpoint', () => {
  const grid = createGrid();
  grid.setContainerWidth(443.25);
  const snapshot = grid.getSnapshot();
  grid.setContainerWidth(0);
  grid.setContainerWidth(443.25);
  expect(grid.getSnapshot()).toBe(snapshot);
  for (const value of [-1, NaN, Infinity])
    expect(() => grid.setContainerWidth(value)).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT' }),
    );
});

test('E17 — unknown breakpoint names are ignored, unusable restores fail', () => {
  const grid = createGrid(
    { breakpoints: DEFAULT_BREAKPOINTS },
    { unknown: [item('a')] },
  );
  expect(grid.getLayouts()).toEqual({ lg: [] });
  expect(grid.getIssues()[0]).toMatchObject({
    code: 'UNKNOWN_BREAKPOINT',
    breakpoint: 'unknown',
  });
  expect(() =>
    grid.restore({ version: 1, layouts: { unknown: { cols: 4, items: [] } } }),
  ).toThrow(
    expect.objectContaining({
      code: 'INVALID_SERIALIZED',
      details: { reason: 'noUsableLayouts' },
    }),
  );
});

test('E18 — overlapping input is resolved for both static and movable items', () => {
  const layout = [
    item('b'),
    { ...item('s2'), static: true },
    { ...item('s1'), static: true },
  ];
  const result = normalizeLayout(layout, { cols: 1 });
  expect(result.layout.map(({ id, y }) => [id, y])).toEqual([
    ['s1', 0],
    ['s2', 1],
    ['b', 2],
  ]);
  expect(result.issues.map(({ code }) => code)).toEqual([
    'STATIC_OVERLAP',
    'OVERLAP_RESOLVED',
  ]);
});

test('E19 — a controlled echo is a structural no-op', () => {
  const grid = createGrid({}, [{ ...item('a'), resizeHandles: ['se'] }]);
  const listener = vi.fn();
  grid.subscribe(listener);
  const before = grid.getSnapshot();
  grid.setLayout([{ ...item('a'), resizeHandles: ['se'] }]);
  expect(grid.getSnapshot()).toBe(before);
  expect(listener).not.toHaveBeenCalled();
});

test('E20 — drop cannot start with an existing id', () => {
  const grid = createGrid({}, [item('a')]);
  expect(() =>
    grid.startInteraction({ kind: 'drop', item: item('a') }),
  ).toThrow(expect.objectContaining({ code: 'DUPLICATE_ID' }));
  expect(grid.getInteraction()).toBeNull();
});

test('E21 — drop outside or without a valid placement cancels', () => {
  const grid = createGrid();
  const events = eventsOf(grid);
  for (const leave of [false, true]) {
    grid.startInteraction({ kind: 'drop', item: item('a') });
    if (leave) {
      grid.updateInteraction({ type: 'position', left: 0, top: 0 });
      grid.updateInteraction({ type: 'outside' });
    }
    expect(grid.endInteraction()).toEqual({
      committed: false,
      changed: false,
      item: null,
    });
    expect(events.at(-1)).toMatchObject({
      type: 'interactionEnd',
      reason: 'cancel',
    });
  }
});

test('E22 — concurrent interaction throws and preserves the active interaction', () => {
  const grid = createGrid({}, [item('a')]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const before = grid.getSnapshot();
  expect(() => grid.startInteraction({ kind: 'resize', id: 'a' })).toThrow(
    expect.objectContaining({ code: 'INTERACTION_ACTIVE' }),
  );
  expect(grid.getSnapshot()).toBe(before);
});

test('E23 — committing at the origin only emits interactionEnd', () => {
  const grid = createGrid({}, [item('a')]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const events = eventsOf(grid);
  expect(grid.endInteraction()).toMatchObject({
    committed: true,
    changed: false,
  });
  expect(events.map(({ type }) => type)).toEqual(['interactionEnd']);
  expect(grid.canUndo()).toBe(false);
});

test('E24 — undo, redo and restore interrupt first', () => {
  const grid = createGrid({}, [item('a')]);
  grid.moveItem('a', 2, 0);
  const saved = grid.serialize();
  const events = eventsOf(grid);
  for (const run of [
    () => grid.undo(),
    () => grid.redo(),
    () => grid.restore(saved),
  ]) {
    grid.startInteraction({ kind: 'drag', id: 'a' });
    events.length = 0;
    run();
    expect(events.map(({ type }) => type)).toEqual([
      'interactionEnd',
      'layoutChange',
      'historyChange',
    ]);
  }
});

test('E25 — restoring with different cols scales and reports a mismatch', () => {
  const grid = createGrid({ cols: 4, compact: 'none' });
  grid.restore({
    version: 1,
    layouts: { default: { cols: 12, items: [item('a', 6, 2, 6)] } },
  });
  expect(grid.getItem('a')).toEqual(item('a', 2, 2, 2));
  expect(grid.getIssues().map(({ code }) => code)).toEqual(['COLS_MISMATCH']);
});

test('E26 — large coordinates require no row-by-row traversal', () => {
  const layout = [item('a', 0, 1_000_000)];
  expect(createGrid({ compact: 'none' }, layout).getItem('a')?.y).toBe(
    1_000_000,
  );
  expect(createGrid({}, layout).getItem('a')?.y).toBe(0);
  const fixed = { ...item('s', 0, 0, 2, 1_000_000), static: true };
  expect(
    normalizeLayout([fixed, item('a')], { cols: 2, compact: 'horizontal' })
      .layout[1]?.y,
  ).toBe(1_000_000);
});

test('E27 — event listener errors are deferred and returned payloads are frozen', () => {
  const queued: (() => void)[] = [];
  vi.stubGlobal('queueMicrotask', (fn: () => void) => queued.push(fn));
  try {
    const grid = createGrid();
    const error = new Error('listener failed');
    grid.subscribe(() => {
      throw error;
    });
    const events = eventsOf(grid);
    const moved = grid.addItem(item('a'));
    expect(events.map(({ type }) => type)).toEqual([
      'layoutChange',
      'historyChange',
    ]);
    expect(queued).toHaveLength(2);
    expect(queued[0]).toThrow(error);
    expect(() => Object.assign(moved, { y: 10 })).toThrow(TypeError);
    expect(() => Object.assign(events[0]!, { type: 'other' })).toThrow(
      TypeError,
    );
    expect(Object.isFrozen(grid.getSnapshot())).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('E28 — fixed dimensions block a keyboard resize', () => {
  const grid = createGrid({}, [
    { ...item('a'), minW: 1, maxW: 1, minH: 1, maxH: 1 },
  ]);
  grid.startInteraction({ kind: 'resize', id: 'a', source: 'keyboard' });
  expect(
    grid.updateInteraction({ type: 'step', dx: 1, dy: 1, op: 'resize' }),
  ).toMatchObject({ blocked: true, changed: false });
});

test('E29 — ids with special characters are opaque', () => {
  const ids = ['__proto__', 'constructor', '🐈 #.[]"'];
  const grid = createGrid(
    {},
    ids.map((id, i) => item(id, i)),
  );
  for (const id of ids) expect(grid.getItem(id)?.id).toBe(id);
  expect(grid.removeItem(ids[0]!)).toBe(true);
});

test('E30 — RTL mirrors pixels, visual handles and keyboard arrows', () => {
  const grid = createGrid(
    {
      cols: 4,
      rowHeight: 10,
      gap: [0, 0],
      compact: 'none',
      resizeHandles: ['w'],
    },
    [item('a', 1)],
  );
  grid.setContainerWidth(40);
  expect(grid.toPixels(grid.getItem('a')!).left).toBe(10);
  const layout = grid.getLayout();
  grid.setOptions({ dir: 'rtl' });
  expect(grid.getLayout()).toBe(layout);
  expect(grid.toPixels(grid.getItem('a')!).left).toBe(20);
  grid.startInteraction({ kind: 'resize', id: 'a', handle: 'w' });
  expect(
    grid.updateInteraction({ type: 'pointer', dx: -10, dy: 0 }).interaction,
  ).toMatchObject({
    handle: 'w',
    placeholder: { x: 1, w: 2 },
    rect: { left: 10, width: 20 },
  });
  expect(
    resolveKeyboardCommand(
      {
        key: 'ArrowRight',
        shiftKey: true,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
      },
      { lifted: true, dir: 'rtl' },
    ),
  ).toEqual({ type: 'step', op: 'resize', dx: -1, dy: 0, direction: 'right' });
});

import fc from 'fast-check';
import { expect, test } from 'vitest';
import {
  createGrid,
  deriveLayout,
  isSerializedLayout,
  migrateSerialized,
  normalizeLayout,
} from '../src/index.js';
import type {
  GridEvent,
  GridOptions,
  LayoutItem,
  StartInteraction,
} from '../src/index.js';

const cell = (id: string, x = 0, y = 0, w = 1, h = 1): LayoutItem => ({
  id,
  x,
  y,
  w,
  h,
});
const breakpoints = [
  { name: 'wide', cols: 4, minWidth: 400 },
  { name: 'small', cols: 2, minWidth: 0 },
];
const codes = (grid: ReturnType<typeof createGrid>) =>
  grid.getIssues().map(({ code }) => code);

test('E1 — oversize inputs, committed drops, and derived activation report the issue', () => {
  const grid = createGrid({ cols: 2, compact: 'none' });
  expect(grid.addItem(cell('wide', 0, 0, 3)).w).toBe(2);
  expect(codes(grid)).toContain('WIDER_THAN_COLS');
  grid.removeItem('wide');
  grid.setOptions({ rowHeight: 10 });
  const events: GridEvent[] = [];
  grid.subscribe((event) => events.push(event));
  grid.startInteraction({ kind: 'drop', item: cell('drop', 0, 0, 3) });
  grid.updateInteraction({ type: 'position', left: 0, top: 0 });
  expect(grid.getPlaceholder()?.w).toBe(2);
  expect(codes(grid)).not.toContain('WIDER_THAN_COLS');
  grid.endInteraction(false);
  expect(events.some((event) => event.type === 'normalize')).toBe(false);
  grid.startInteraction({ kind: 'drop', item: cell('drop', 0, 0, 3) });
  grid.updateInteraction({ type: 'position', left: 0, top: 0 });
  events.length = 0;
  grid.endInteraction();
  expect(codes(grid)).toContain('WIDER_THAN_COLS');
  expect(events.map(({ type }) => type)).toEqual([
    'layoutChange',
    'normalize',
    'interactionEnd',
  ]);

  const authored = { ...cell('a'), minW: 4 };
  const responsive = createGrid({ breakpoints }, [authored]);
  responsive.setContainerWidth(200);
  expect(responsive.getItem('a')?.w).toBe(2);
  expect(codes(responsive)).toContain('WIDER_THAN_COLS');
  const narrower = createGrid({ breakpoints, initialBreakpoint: 'small' }, [
    authored,
  ]);
  expect(codes(narrower)).toContain('WIDER_THAN_COLS');
  narrower.setContainerWidth(500);
  expect(narrower.getItem('a')?.w).toBe(4);
});

test('E4–E5 — pointer targets and push cascades respect statics, including a free jump above', () => {
  const blocker = { ...cell('s', 0, 2, 2), static: true };
  const grid = createGrid(
    { cols: 2, compact: 'vertical', rowHeight: 10, gap: [0, 0] },
    [blocker, cell('a', 0, 3)],
  );
  grid.setContainerWidth(20);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 0, dy: -10 }).blocked,
  ).toBe(true);
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 0, dy: -30 }).interaction
      ?.placeholder?.y,
  ).toBe(0);
  grid.endInteraction(false);
  grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  expect(
    grid.updateInteraction({ type: 'step', dx: 0, dy: -1 }).interaction
      ?.placeholder?.y,
  ).toBe(0);
  const cascade = createGrid({ cols: 2, compact: 'none' }, [
    blocker,
    cell('a', 0, 4),
    cell('b', 0, 1),
  ]);
  cascade.moveItem('a', 0, 1);
  expect(cascade.getItem('s')).toEqual(blocker);
  expect(cascade.getItem('b')?.y).toBe(3);
});

test('E11 — constraint patches cannot create active overflow and inactive overflow is reported on activation', () => {
  const input = [cell('a'), cell('b', 0, 1)];
  const grid = createGrid({ cols: 1, maxRows: 2, compact: 'none' }, input);
  const prior = grid.getSnapshot();
  expect(grid.updateItem('a', { minH: 2 })).toBe(false);
  expect(grid.getSnapshot()).toBe(prior);
  grid.startInteraction({ kind: 'drop', item: cell('drop') });
  grid.updateInteraction({ type: 'outside' });
  grid.endInteraction();

  const responsive = createGrid(
    { breakpoints, maxRows: 1, compact: 'none' },
    { wide: [cell('a', 0, 0, 2)], small: [cell('a', 0, 0, 2)] },
  );
  responsive.addItem(cell('b', 3));
  expect(codes(responsive)).not.toContain('MAX_ROWS_EXCEEDED');
  responsive.setContainerWidth(200);
  expect(responsive.getItem('b')?.y).toBe(1);
  expect(codes(responsive)).toContain('MAX_ROWS_EXCEEDED');

  const drops = createGrid(
    { cols: 2, compact: 'none', maxRows: 1, rowHeight: 10, gap: [0, 0] },
    [{ ...cell('s', 1), static: true }],
  );
  drops.setContainerWidth(20);
  drops.startInteraction({ kind: 'drop', item: cell('a') });
  drops.updateInteraction({ type: 'position', left: 0, top: 0 });
  const valid = drops.getPlaceholder();
  expect(valid).toMatchObject({ x: 0, y: 0 });
  expect(
    drops.updateInteraction({ type: 'position', left: 10, top: 0 }),
  ).toMatchObject({ blocked: true, changed: false });
  expect(drops.getPlaceholder()).toBe(valid);
  drops.updateInteraction({ type: 'outside' });
  expect(drops.getPlaceholder()).toBeNull();
  expect(drops.endInteraction().committed).toBe(false);
});

test('E13–E14 — removal, current pitch, and disabling resize interrupt as specified', () => {
  const grid = createGrid(
    { cols: 3, compact: 'none', rowHeight: 10, gap: [0, 0] },
    [cell('a')],
  );
  grid.setContainerWidth(30);
  const events: GridEvent[] = [];
  grid.subscribe((event) => events.push(event));
  grid.startInteraction({ kind: 'drag', id: 'a' });
  grid.setOptions({ rowHeight: 20 });
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 0, dy: 12 }).interaction
      ?.placeholder?.y,
  ).toBe(1);
  expect(
    grid.updateInteraction({ type: 'pointer', dx: 0, dy: 26 }).interaction
      ?.placeholder?.y,
  ).toBe(1);
  events.length = 0;
  expect(grid.removeItem('a')).toBe(true);
  expect(events[0]).toMatchObject({
    type: 'interactionEnd',
    reason: 'interrupted',
  });
  grid.addItem(cell('a'));
  grid.startInteraction({ kind: 'resize', id: 'a' });
  grid.setOptions({ resizable: false });
  expect(grid.getInteraction()).toBeNull();
});

test('E15 and E25 — derivation and restore round exact half cells up', () => {
  const original = [cell('a', 7, 0, 7)];
  expect(deriveLayout(original, 14, 61, { compact: 'none' })[0]).toMatchObject({
    x: 30,
    w: 31,
  });
  expect(deriveLayout([cell('a', 7)], 14, 61, { compact: 'none' })[0]?.x).toBe(
    31,
  );
  const grid = createGrid({ cols: 61, compact: 'none' });
  grid.restore({
    version: 1,
    layouts: { default: { cols: 14, items: original } },
  });
  expect(grid.getItem('a')).toMatchObject({ x: 30, w: 31 });
});

test('E17 — restore validates retired layouts before dropping them', () => {
  const grid = createGrid({ breakpoints });
  const good = { cols: 4, items: [cell('a')] };
  const invalid = {
    version: 1,
    layouts: { wide: good, retired: { cols: 4, items: [null] } },
  };
  expect(isSerializedLayout(invalid)).toBe(false);
  for (const change of [
    () => grid.restore(invalid),
    () => migrateSerialized(invalid),
  ]) {
    expect(change).toThrow(expect.objectContaining({ code: 'INVALID_ITEM' }));
  }
  grid.restore({ version: 1, layouts: { wide: good, retired: good } });
  expect(codes(grid)).toContain('UNKNOWN_BREAKPOINT');
});

test('E26 — a sparse keyboard step stays bounded by placement boundaries', () => {
  const grid = createGrid({ cols: 2 }, [
    cell('a'),
    { ...cell('s', 1, 1_000_000), static: true },
  ]);
  grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  expect(grid.updateInteraction({ type: 'step', dx: 0, dy: 1 })).toMatchObject({
    changed: false,
    blocked: true,
  });
});

test('E26 — dense ingress settles a growing collision chain', () => {
  for (const compact of ['none', 'vertical', 'horizontal'] as const) {
    const items = Array.from({ length: 400 }, (_, i) => ({
      ...cell(String(i), 0, 0, 12),
      static: i % 10 === 0,
    }));
    const result = normalizeLayout(items, { cols: 12, compact }).layout;
    expect(result.map(({ y }) => y)).toEqual(items.map((_, row) => row));
  }
});

test('optimized keyboard steps match a cell-by-cell search from the committed origin', () => {
  const source = fc.array(
    fc.record({
      x: fc.integer({ min: 0, max: 5 }),
      y: fc.integer({ min: 0, max: 18 }),
      w: fc.integer({ min: 1, max: 3 }),
      h: fc.integer({ min: 1, max: 3 }),
      static: fc.boolean(),
    }),
    { maxLength: 12 },
  );
  const delta = fc.constantFrom(
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ) as fc.Arbitrary<[-1 | 0 | 1, -1 | 0 | 1]>;
  fc.assert(
    fc.property(
      source,
      delta,
      fc.constantFrom('vertical', 'horizontal', 'none'),
      (items, [dx, dy], compact) => {
        const options: Partial<GridOptions> = { cols: 6, compact };
        const layout = [
          cell('a'),
          ...items.map((item, i) => ({ ...item, id: String(i) })),
        ];
        const grid = createGrid(options, layout);
        const reference = createGrid(options, layout);
        grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
        reference.startInteraction({ kind: 'drag', id: 'a' });
        const p = reference.getItem('a')!;
        const bottom = Math.max(
          ...reference.getLayout().map((item) => item.y + item.h),
        );
        let expected = reference.getLayout();
        for (let k = 1; ; k++) {
          const x = p.x + k * dx;
          const y = p.y + k * dy;
          if (x < 0 || x + p.w > 6 || y < 0 || y > Math.max(bottom, p.y + 1))
            break;
          const next = reference.updateInteraction({
            type: 'cells',
            dx: k * dx,
            dy: k * dy,
          });
          const q = next.interaction?.placeholder;
          if (!next.blocked && q && (q.x !== p.x || q.y !== p.y)) {
            expected = reference.getPreviewLayout();
            break;
          }
        }
        const result = grid.updateInteraction({ type: 'step', dx, dy });
        expect(result.blocked).toBe(expected === reference.getLayout());
        expect(grid.getPreviewLayout()).toEqual(expected);
      },
    ),
    { numRuns: 500 },
  );
});

test('an unmeasured initial breakpoint change applies at idle or after interaction', () => {
  const grid = createGrid({ breakpoints }, [cell('a', 2)]);
  grid.setOptions({ initialBreakpoint: 'small' });
  expect(grid.getBreakpoint()).toBe('small');
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const events: GridEvent[] = [];
  grid.subscribe((event) => events.push(event));
  grid.setOptions({ initialBreakpoint: 'wide' });
  expect(grid.getInteraction()).not.toBeNull();
  expect(grid.getBreakpoint()).toBe('small');
  const version = grid.getSnapshot().version;
  grid.endInteraction(false);
  expect(grid.getSnapshot().version).toBe(version + 1);
  expect(grid.getBreakpoint()).toBe('wide');
  expect(events.map(({ type }) => type)).toEqual([
    'optionsChange',
    'interactionEnd',
    'breakpointChange',
    'layoutChange',
    'metricsChange',
  ]);
  grid.setContainerWidth(500);
  grid.setOptions({ initialBreakpoint: 'small' });
  expect(grid.getBreakpoint()).toBe('wide');
});

test('keyboard step gates apply independently and blocked-only changes publish', () => {
  const grid = createGrid({ cols: 3, compact: 'none' }, [
    { ...cell('a', 1), resizable: false },
  ]);
  grid.startInteraction({ kind: 'drag', id: 'a', source: 'keyboard' });
  const events: GridEvent[] = [];
  grid.subscribe((event) => events.push(event));
  expect(
    grid.updateInteraction({ type: 'step', dx: 1, dy: 0, op: 'resize' }),
  ).toMatchObject({ changed: false, blocked: true });
  expect(grid.updateInteraction({ type: 'cells', dx: 0, dy: 0 })).toMatchObject(
    { changed: false, blocked: false },
  );
  expect(events).toEqual([
    expect.objectContaining({
      type: 'interactionUpdate',
      interaction: expect.objectContaining({ blocked: true }),
    }),
    expect.objectContaining({
      type: 'interactionUpdate',
      interaction: expect.objectContaining({ blocked: false }),
    }),
  ]);
  const resize = createGrid({ draggable: false }, [cell('a')]);
  resize.startInteraction({ kind: 'resize', id: 'a', source: 'keyboard' });
  expect(resize.updateInteraction({ type: 'step', dx: 1, dy: 0 }).blocked).toBe(
    true,
  );
});

test('JS callers get typed errors for bad start discriminants and unrepresentable pixel targets', () => {
  const grid = createGrid(
    { cols: 3, compact: 'none', rowHeight: 0.1, gap: [0, 0] },
    [cell('a')],
  );
  for (const start of [
    { kind: 'invalid', id: 'a' },
    { kind: 'drag', id: 'a', source: 'invalid' },
  ]) {
    expect(() => grid.startInteraction(start as StartInteraction)).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT' }),
    );
  }
  expect(grid.getInteraction()).toBeNull();
  grid.startInteraction({ kind: 'drag', id: 'a' });
  expect(() =>
    grid.updateInteraction({
      type: 'position',
      left: 0,
      top: Number.MAX_VALUE,
    }),
  ).toThrow(expect.objectContaining({ code: 'INVALID_ARGUMENT' }));
  grid.endInteraction();
  grid.startInteraction({ kind: 'resize', id: 'a' });
  expect(() =>
    grid.updateInteraction({ type: 'pointer', dx: 0, dy: Number.MAX_VALUE }),
  ).toThrow(expect.objectContaining({ code: 'INVALID_ARGUMENT' }));
  expect(grid.getItem('a')).toEqual(cell('a'));
});

test('size patches clamp an omitted position, and failed edits leave the interaction active', () => {
  const grid = createGrid({ cols: 3, compact: 'none' }, [
    cell('a', 2),
    { ...cell('s'), static: true },
  ]);
  grid.startInteraction({ kind: 'drag', id: 'a' });
  const before = grid.getSnapshot();
  expect(grid.moveItem('a', 2, 0)).toBe(false);
  expect(grid.moveItem('a', 0, 0)).toBe(false);
  expect(grid.resizeItem('a', 1, 1)).toBe(false);
  expect(grid.updateItem('a', { x: 0 })).toBe(false);
  expect(grid.updateItem('a', { w: 1 })).toBe(false);
  expect(grid.getSnapshot()).toBe(before);
  expect(grid.updateItem('a', { w: 2 })).toBe(true);
  expect(grid.getItem('a')).toMatchObject({ x: 1, w: 2 });
  expect(grid.getInteraction()).toBeNull();
  grid.updateItem('a', { w: 1, x: 2 });
  expect(grid.getItem('a')).toMatchObject({ x: 2, w: 1 });
});

test('destroy exposes the final snapshot and drops queued events after the in-flight event', () => {
  const grid = createGrid({ cols: 3 }, [cell('a')]);
  const events: string[] = [];
  grid.subscribe((event) => {
    events.push('first:' + event.type);
    if (event.type === 'layoutChange') grid.destroy();
  });
  grid.subscribe((event) => events.push('second:' + event.type));
  grid.moveItem('a', 1, 0);
  expect(events).toEqual(['first:layoutChange', 'second:layoutChange']);
  expect(() => grid.getSnapshot()).toThrow(
    expect.objectContaining({ code: 'DESTROYED' }),
  );

  const active = createGrid({}, [cell('a')]);
  active.startInteraction({ kind: 'drag', id: 'a' });
  let final;
  active.subscribe((event) => {
    if (event.type === 'interactionEnd') final = active.getSnapshot();
  });
  active.destroy();
  expect(final).toMatchObject({ interaction: null });
});

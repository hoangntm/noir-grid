import fc from 'fast-check';
import { expect, test } from 'vitest';
import { createGrid, findFreePosition, normalizeLayout } from '../src/index.js';
import type { Layout, LayoutItem } from '../src/index.js';

const item = fc.record({
  x: fc.integer({ min: -2, max: 14 }),
  y: fc.integer({ min: -2, max: 20 }),
  w: fc.integer({ min: 0, max: 10 }),
  h: fc.integer({ min: 0, max: 6 }),
  minW: fc.option(fc.integer({ min: 1, max: 5 }), { nil: undefined }),
  maxW: fc.option(fc.integer({ min: 1, max: 7 }), { nil: undefined }),
  minH: fc.option(fc.integer({ min: 1, max: 4 }), { nil: undefined }),
  maxH: fc.option(fc.integer({ min: 1, max: 6 }), { nil: undefined }),
  static: fc.boolean(),
});
const layouts = fc
  .array(item, { minLength: 1, maxLength: 24 })
  .map((items): Layout =>
    items.map((value, i) => Object.freeze({ ...value, id: String(i) })),
  );
const config = fc.record({
  cols: fc.integer({ min: 1, max: 12 }),
  maxRows: fc.integer({ min: 3, max: 25 }),
  compact: fc.constantFrom('vertical', 'horizontal', 'none'),
  preventCollision: fc.boolean(),
});
const overlaps = (a: LayoutItem, b: LayoutItem) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function invariants(
  layout: Layout,
  cols: number,
  maxRows: number,
  limit: number,
) {
  for (const [i, item] of layout.entries()) {
    const minW = Math.max(1, Math.min(cols, item.minW ?? 1));
    const minH = Math.max(1, Math.min(maxRows, item.minH ?? 1));
    const maxW = Math.max(minW, Math.min(cols, item.maxW ?? cols));
    const maxH = Math.max(minH, Math.min(maxRows, item.maxH ?? maxRows));
    expect(item.x).toBeGreaterThanOrEqual(0);
    expect(item.y).toBeGreaterThanOrEqual(0);
    expect(item.x + item.w).toBeLessThanOrEqual(cols);
    expect(item.y + item.h).toBeLessThanOrEqual(limit);
    expect(item.w).toBeGreaterThanOrEqual(minW);
    expect(item.w).toBeLessThanOrEqual(maxW);
    expect(item.h).toBeGreaterThanOrEqual(minH);
    expect(item.h).toBeLessThanOrEqual(maxH);
    expect(layout.slice(i + 1).some((other) => overlaps(item, other))).toBe(
      false,
    );
  }
}

test('normalization is deterministic, overlap-free and idempotent', () => {
  fc.assert(
    fc.property(layouts, config, (items, options) => {
      const first = normalizeLayout(items, options);
      expect(normalizeLayout([...items].reverse(), options)).toEqual(first);
      expect(normalizeLayout(first.layout, options).layout).toEqual(
        first.layout,
      );
      invariants(first.layout, options.cols, options.maxRows, Infinity);
    }),
    { numRuns: 170 },
  );
});

test('drag previews preserve statics, constraints and bounds and round-trip through history', () => {
  const deltas = fc.array(
    fc.tuple(
      fc.integer({ min: -15, max: 15 }),
      fc.integer({ min: -15, max: 15 }),
    ),
    {
      minLength: 1,
      maxLength: 5,
    },
  );
  fc.assert(
    fc.property(layouts, config, deltas, (items, options, moves) => {
      const grid = createGrid(options, Object.freeze(items));
      const original = grid.getLayout();
      const target = original.find((it) => !it.static);
      if (!target) return;
      const fixed = original.filter((it) => it.static);
      const limit = Math.max(
        options.maxRows,
        ...original.map((it) => it.y + it.h),
      );
      const clone = createGrid(options, [...items].reverse());
      for (const engine of [grid, clone])
        engine.startInteraction({ kind: 'drag', id: target.id });
      for (const [dx, dy] of moves) {
        grid.updateInteraction({ type: 'cells', dx, dy });
        clone.updateInteraction({ type: 'cells', dx, dy });
        const preview = grid.getPreviewLayout();
        expect(preview).toEqual(clone.getPreviewLayout());
        for (const obstacle of fixed)
          expect(preview.find(({ id }) => id === obstacle.id)).toBe(obstacle);
        invariants(preview, options.cols, options.maxRows, limit);
      }
      if (!grid.endInteraction().changed) return;
      const after = grid.getLayout();
      expect(grid.undo()).toBe(true);
      expect(grid.getLayout()).toEqual(original);
      expect(grid.redo()).toBe(true);
      expect(grid.getLayout()).toEqual(after);
    }),
    { numRuns: 150 },
  );
});

test('first-fit skipping matches a cell-by-cell scan', () => {
  fc.assert(
    fc.property(
      layouts,
      config,
      fc.nat(10),
      fc.nat(10),
      fc.option(fc.nat(10)),
      fc.option(fc.nat(10)),
      (items, options, w, h, x, y) => {
        const layout = normalizeLayout(items, options).layout;
        const { cols, maxRows } = options;
        w = Math.max(1, Math.min(w, cols));
        h = Math.max(1, Math.min(h, maxRows));
        const x0 = x === null ? 0 : Math.min(x, cols - w);
        const x1 = x === null ? cols - w : x0;
        let expected: { x: number; y: number } | null = null;
        scan: for (let row = y ?? 0; row + h <= maxRows; row++) {
          for (let col = x0; col <= x1; col++) {
            if (
              layout.every(
                (it) => !overlaps(it, { id: 'new', x: col, y: row, w, h }),
              )
            ) {
              expected = { x: col, y: row };
              break scan;
            }
          }
        }
        expect(
          findFreePosition(layout, w, h, {
            cols,
            maxRows,
            x: x ?? undefined,
            y: y ?? undefined,
          }),
        ).toEqual(expected);
      },
    ),
    { numRuns: 150 },
  );
});

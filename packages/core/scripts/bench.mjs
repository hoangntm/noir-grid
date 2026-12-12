import assert from 'node:assert/strict';
import console from 'node:console';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { createGrid, normalizeLayout } from '../dist/index.js';

const cols = 12;
const items = Array.from({ length: 200 }, (_, i) => ({
  id: String(i),
  x: i % cols,
  y: Math.floor(i / cols),
  w: 1,
  h: 1,
  static: i % 10 === 9,
}));
const multiplier = process.argv.includes('--ci') ? 2 : 1;

function measure(label, budget, run, check, samples = 1000, warmup = 400) {
  const times = [];
  for (let i = 0; i < samples + warmup; i++) {
    const start = performance.now();
    const result = run(i);
    const elapsed = performance.now() - start;
    check(result);
    if (i >= warmup) times.push(elapsed);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.ceil(times.length * 0.95) - 1];
  const limit = budget * multiplier;
  console.log(`${label} | p95 ${p95.toFixed(3)} ms | limit < ${limit} ms`);
  if (p95 >= limit) process.exitCode = 1;
}

function displaced(result) {
  assert.ok(
    !result.blocked &&
      result.changed &&
      result.interaction.displacedIds.length > 0,
  );
}

for (const compact of ['vertical', 'horizontal']) {
  const grid = createGrid({ cols, compact, gap: [0, 0], rowHeight: 10 }, items);
  grid.setContainerWidth(120);
  grid.startInteraction({ kind: 'drag', id: '0' });
  // The first row has occupied targets and one static, at x = 9.
  const targets = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11];
  const drag = [
    ['cells', (x) => ({ type: 'cells', dx: x, dy: 0 })],
    ['pointer', (x) => ({ type: 'pointer', dx: x * 10, dy: 0 })],
    ['position', (x) => ({ type: 'position', left: x * 10, top: 0 })],
  ];
  for (const [type, input] of drag) {
    measure(
      `${compact} ${type} drag, 200 items`,
      2,
      (i) => grid.updateInteraction(input(targets[i % targets.length])),
      displaced,
    );
  }
  grid.endInteraction(false);
  grid.startInteraction({ kind: 'resize', id: '0', handle: 'se' });
  measure(
    `${compact} pointer resize, 200 items`,
    2,
    (i) =>
      grid.updateInteraction({
        type: 'pointer',
        dx: ((i % 7) + 1) * 10,
        dy: 0,
      }),
    displaced,
  );
}

const sparse = createGrid({ cols: 2 }, [
  { id: 'drag', x: 0, y: 0, w: 1, h: 1 },
  { id: 'static', x: 1, y: 1_000_000, w: 1, h: 1, static: true },
]);
sparse.startInteraction({ kind: 'drag', id: 'drag', source: 'keyboard' });
measure(
  'sparse keyboard step',
  16,
  () => sparse.updateInteraction({ type: 'step', dx: 0, dy: 1 }),
  ({ changed, blocked }) => assert.ok(!changed && blocked),
);

for (const count of [100, 200, 400]) {
  const input = Array.from({ length: count }, (_, i) => ({
    id: String(i),
    x: 0,
    y: 0,
    w: cols,
    h: 1,
    static: i % 10 === 0,
  }));
  measure(
    `overlapping normalization, ${count} items`,
    5 * (count / 200) ** 2,
    () => normalizeLayout(input, { cols, compact: 'none' }),
    ({ layout }) => assert.equal(layout.at(-1).y + 1, count),
    500,
    200,
  );
}

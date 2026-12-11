import console from 'node:console';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { createGrid } from '../dist/index.js';

const cols = 12;
const items = Array.from({ length: 200 }, (_, i) => ({
  id: String(i),
  x: i % cols,
  y: Math.floor(i / cols),
  w: 1,
  h: 1,
  static: i % 10 === 9,
}));
const modes = ['vertical', 'horizontal'];
const limit = process.argv.includes('--ci') ? 4 : 2;

for (const compact of modes) {
  const grid = createGrid({ cols, compact }, items);
  grid.startInteraction({ kind: 'drag', id: '0' });
  // Moving along the first row guarantees occupied targets and avoids statics.
  const targets = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11];
  const times = [];
  for (let i = 0; i < 1400; i++) {
    const start = performance.now();
    const result = grid.updateInteraction({
      type: 'cells',
      dx: targets[i % targets.length],
      dy: 0,
    });
    const elapsed = performance.now() - start;
    if (
      result.blocked ||
      !result.changed ||
      result.interaction.displacedIds.length === 0
    ) {
      throw new Error('Expected a new preview with a displaced collider');
    }
    if (i >= 400) times.push(elapsed);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.ceil(times.length * 0.95) - 1];
  console.log(
    `${compact}, 200 items | p95 ${p95.toFixed(3)} ms | limit < ${limit} ms`,
  );
  if (p95 >= limit) process.exitCode = 1;
}

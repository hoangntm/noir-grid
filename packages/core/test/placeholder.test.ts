import { expect, test } from 'vitest';
import { GRID_CORE_STATUS } from '../src/index.js';

test('exports the core package status', () => {
  expect(GRID_CORE_STATUS).toBe('pre-alpha');
});

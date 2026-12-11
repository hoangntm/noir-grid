import { expect, test } from 'vitest';
import { GRID_REACT_STATUS } from '../src/index.js';

test('exports the react package status', () => {
  expect(GRID_REACT_STATUS).toBe('pre-alpha');
});

import { expect, test } from 'vitest';
import { NoirGridPlaceholder } from '../src/index';

test('exports the standalone placeholder class', () => {
  expect(new NoirGridPlaceholder()).toBeInstanceOf(NoirGridPlaceholder);
});

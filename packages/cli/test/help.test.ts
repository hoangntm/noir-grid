import { expect, test } from 'vitest';
import { helpText } from '../src/help.js';

test('shows the installed command name in the help text', () => {
  expect(helpText).toContain('Usage: noir-grid');
});

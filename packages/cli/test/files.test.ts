import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { unifiedDiff } from '../src/diff.js';
import { contentFor, cssBlock, mergeCss, targetPath } from '../src/files.js';
import type { Config } from '../src/project.js';

const fixture = {
  path: 'sources/widget.ts',
  type: 'registry:component',
  content: '',
};
const paths = { components: 'src/widgets', hooks: 'src/hooks', lib: 'src/lib' };
const cwd = resolve('noir-grid-test');

test.each([
  ['@components/noir-grid/widget.ts', 'src/widgets/noir-grid/widget.ts'],
  ['@ui/noir-grid/widget.ts', 'src/widgets/noir-grid/widget.ts'],
  ['@lib/widget.ts', 'src/lib/widget.ts'],
  ['@hooks/widget.ts', 'src/hooks/widget.ts'],
  ['~/widget.ts', 'widget.ts'],
  ['assets/widget.ts', 'assets/widget.ts'],
  [undefined, 'src/widgets/widget.ts'],
])('resolves target %s', (target, path) => {
  expect(targetPath(cwd, paths, { ...fixture, target })).toBe(path);
});

test('uses the file type as a fallback and rejects paths escaping the project', () => {
  expect(targetPath(cwd, paths, { ...fixture, type: 'registry:hook' })).toBe(
    'src/hooks/widget.ts',
  );
  expect(targetPath(cwd, paths, { ...fixture, type: 'registry:lib' })).toBe(
    'src/lib/widget.ts',
  );
  expect(() =>
    targetPath(cwd, paths, { ...fixture, target: '~/../escape.ts' }),
  ).toThrow('outside the project root');
  expect(() =>
    targetPath(cwd, paths, { ...fixture, target: '..\\escape.ts' }),
  ).toThrow('outside the project root');
});

test('strips only a leading React client directive and normalizes line endings', () => {
  const config: Config = {
    version: 1,
    framework: 'react',
    rsc: false,
    paths,
    packageManager: 'npm',
    typescript: true,
    tailwind: null,
  };
  const file = {
    ...fixture,
    content: `// banner\r\n"use client";\r\nconst x = "use client";\r\n`,
  };
  expect(contentFor(config, file)).toBe('// banner\nconst x = "use client";\n');
  expect(contentFor({ ...config, rsc: true }, file)).toContain(
    '"use client";\n',
  );
});

test('merges one deterministic CSS block without changing surrounding user CSS', () => {
  const item = {
    name: 'theme',
    type: 'registry:theme',
    cssVars: {
      theme: { color: 'var(--test)' },
      light: { '--test': 'white' },
      dark: { test: 'black' },
    },
    css: {
      '@media (prefers-reduced-motion: reduce)': {
        ':root': { '--test': 'gray' },
      },
    },
  };
  const block = cssBlock([item])!;
  const original = '@import "tailwindcss";\n';
  const first = mergeCss(original, block);
  expect(first).toContain('@theme inline {\n  --color: var(--test);\n}');
  expect(first).toContain(':root {\n  --test: white;\n}');
  expect(first).toContain('.dark {\n  --test: black;\n}');
  expect(first).toContain(
    '@media (prefers-reduced-motion: reduce) {\n  :root {\n    --test: gray;',
  );
  expect(mergeCss(first, block)).toBe(first);
  const edited = first + 'body { margin: 0 }\n';
  expect(mergeCss(edited, block.replace('gray', 'silver'))).toBe(
    edited.replace('gray', 'silver'),
  );
});

test('writes unified hunks with three lines of context and correct line positions', () => {
  const before =
    Array.from({ length: 16 }, (_, index) => 'line ' + (index + 1)).join('\n') +
    '\n';
  const after = before
    .replace('line 2\n', 'new 2\nextra 2\n')
    .replace('line 14\n', 'new 14\n');
  expect(unifiedDiff('grid.ts', before, after)).toBe(
    '--- a/grid.ts\n+++ b/grid.ts\n@@ -1,5 +1,6 @@\n line 1\n-line 2\n+new 2\n+extra 2\n line 3\n line 4\n line 5\n' +
      '@@ -11,6 +12,6 @@\n line 11\n line 12\n line 13\n-line 14\n+new 14\n line 15\n line 16\n',
  );
  expect(unifiedDiff('empty.ts', '', 'added')).toContain(
    '@@ -0,0 +1,1 @@\n+added\n\\ No newline at end of file',
  );
  expect(unifiedDiff('empty.ts', 'removed\n', '')).toContain(
    '@@ -1,1 +0,0 @@\n-removed\n',
  );
  expect(unifiedDiff('same.ts', after, after)).toBe('');
});

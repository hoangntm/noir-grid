import { expect, test } from 'vitest';
import { installCommands } from '../src/commands.js';
import { Registry, rebase } from '../src/registry.js';
import { canonicalBase } from '../src/project.js';

const item = (name: string, dependencies: string[] = []) => ({
  name,
  type: 'registry:component',
  meta: { framework: 'react' },
  registryDependencies: dependencies,
});
const canonical = (name: string) => canonicalBase + '/react/' + name + '.json';

test('rebases canonical URLs only within the canonical registry directory', () => {
  expect(rebase(canonical('grid'), 'http://localhost/r')).toBe(
    'http://localhost/r/react/grid.json',
  );
  expect(
    rebase(canonicalBase + '-mirror/grid.json', 'http://localhost/r'),
  ).toBe(canonicalBase + '-mirror/grid.json');
});

test('resolves dependencies depth-first in order, deduplicating URLs and skipping cycles', async () => {
  const graph = {
    grid: item('grid', [canonical('left'), canonical('right')]),
    left: item('left', [canonical('theme')]),
    right: item('right', [canonical('theme'), canonical('grid')]),
    theme: item('theme'),
  };
  const reads: string[] = [];
  const registry = new Registry(
    'http://localhost/r/',
    '/tmp',
    'react',
    '0.0.0',
    async (url) => {
      reads.push(url);
      return graph[/([^/]+)\.json$/.exec(url)![1] as keyof typeof graph];
    },
  );
  expect(
    (await registry.resolve(['grid', canonical('theme')])).map(
      ({ name }) => name,
    ),
  ).toEqual(['theme', 'left', 'right', 'grid']);
  expect(reads).toEqual(
    ['grid', 'left', 'theme', 'right'].map(
      (name) => 'http://localhost/r/react/' + name + '.json',
    ),
  );
  expect(
    (await registry.resolve(['grid'], false)).map(({ name }) => name),
  ).toEqual(['grid']);
});

test.each([
  [item('grid', ['@namespace/foreign']), 'Unsupported registry dependency'],
  [{ ...item('grid'), meta: { framework: 'angular' } }, 'framework mismatch'],
  [
    {
      ...item('grid'),
      files: [{ path: 'grid.ts', type: 'registry:component' }],
    },
    'Invalid registry item',
  ],
])(
  'rejects malformed or incompatible registry payloads',
  async (value, message) => {
    const registry = new Registry(
      'http://localhost/r',
      '/tmp',
      'react',
      '0.0.0',
      async () => value,
    );
    await expect(registry.resolve(['grid'])).rejects.toMatchObject({
      code: 4,
      message: expect.stringContaining(message),
    });
  },
);

test.each(['npm', 'pnpm', 'yarn', 'bun'] as const)(
  'plans separate runtime and dev installs for %s',
  (manager) => {
    const items = [
      {
        name: 'grid',
        type: 'registry:component',
        dependencies: [
          '@noir-ui/grid-react@file:/tmp/grid.tgz',
          'existing@1.0.0',
        ],
        devDependencies: ['@noir-ui/grid-react@^0.1.0', 'example@^2.0.0'],
      },
    ];
    const action = manager === 'npm' ? 'install' : 'add';
    expect(
      installCommands(items, { dependencies: { existing: '*' } }, manager),
    ).toEqual([
      [manager, action, '@noir-ui/grid-react@file:/tmp/grid.tgz'],
      [manager, action, '-D', 'example@^2.0.0'],
    ]);
  },
);

test('rejects a package-manager option in the dependency list', () => {
  expect(() =>
    installCommands(
      [
        {
          name: 'grid',
          type: 'registry:component',
          dependencies: ['--prefix=/tmp'],
        },
      ],
      {},
      'npm',
    ),
  ).toThrow('Invalid npm dependency');
});

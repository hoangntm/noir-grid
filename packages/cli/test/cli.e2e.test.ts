import { execFile } from 'node:child_process';
import {
  cp,
  link,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { Ajv } from 'ajv';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { canonicalBase } from '../src/project.js';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../../../', import.meta.url));
const compiler = join(root, 'node_modules/typescript/bin/tsc');
const bin = join(root, 'packages/cli/dist/index.js');
const builder = join(root, 'registry/build.mjs');
let temp: string;
let registryDir: string;
let base: string;
let server: Server;
const requests: string[] = [];

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'noir-grid-e2e-'));
  registryDir = join(temp, 'public');
  await Promise.all([
    exec(
      process.execPath,
      [compiler, '-p', 'packages/cli/tsconfig.build.json'],
      { cwd: root },
    ),
    exec(process.execPath, [builder, '--out', registryDir, '--fixtures'], {
      cwd: root,
    }),
  ]);
  server = createServer(async (request, response) => {
    const path = request.url ?? '';
    requests.push(path);
    try {
      if (!/^\/r\/(?:index|(?:react|angular)\/[a-z-]+)\.json$/.test(path))
        throw new Error('Missing asset');
      const body = await readFile(join(registryDir, path));
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((success) => server.listen(0, '127.0.0.1', success));
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Expected an HTTP port');
  base = 'http://127.0.0.1:' + address.port + '/r';
}, 20_000);

afterAll(async () => {
  if (server)
    await new Promise<void>((success) => server.close(() => success()));
  if (temp) await rm(temp, { recursive: true, force: true });
});

async function cli(cwd: string, ...args: string[]) {
  return runCli(cwd, {}, args);
}

async function runCli(cwd: string, env: NodeJS.ProcessEnv, args: string[]) {
  try {
    const result = await exec(process.execPath, [bin, '--cwd', cwd, ...args], {
      env: { ...process.env, CI: 'true', NOIR_GRID_REGISTRY_URL: base, ...env },
    });
    return { ...result, code: 0 };
  } catch (error) {
    const failure = error as { code: number; stderr: string; stdout: string };
    if (typeof failure.code !== 'number') throw error;
    return {
      code: failure.code,
      stdout: failure.stdout,
      stderr: failure.stderr,
    };
  }
}

test.each(['react', 'angular'] as const)(
  'initializes, lists, adds and diffs a %s project over HTTP',
  async (framework) => {
    const cwd = join(temp, framework);
    const react = framework === 'react';
    const css = react ? 'src/app/globals.css' : 'client/src/styles.css';
    const components = react ? 'src/ui' : 'client/src/app/components';
    const ext = react ? '.tsx' : '.ts';
    await mkdir(join(cwd, react ? 'src/app' : 'client/src'), {
      recursive: true,
    });
    await writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({
        ...(react ? { packageManager: 'pnpm@11' } : {}),
        dependencies: react
          ? { react: '^19.0.0' }
          : { '@angular/core': '^20.0.0' },
        devDependencies: { tailwindcss: '^4.1.0' },
      }),
    );
    const originalCss = '@import "tailwindcss";\n';
    await writeFile(join(cwd, css), originalCss);
    if (react) {
      await writeFile(
        join(cwd, 'tsconfig.json'),
        '{ "compilerOptions": { "paths": { "@/*": ["src/*"] } } }',
      );
      await writeFile(
        join(cwd, 'components.json'),
        JSON.stringify({
          aliases: { components: '@/ui' },
          rsc: false,
          tailwind: { css },
        }),
      );
    } else {
      await writeFile(join(cwd, 'yarn.lock'), '');
      await writeFile(
        join(cwd, 'angular.json'),
        JSON.stringify({ projects: { app: { sourceRoot: 'client/src' } } }),
      );
    }
    const before = await cli(cwd, 'list', '--framework', framework, '--json');
    expect(before.code, before.stderr).toBe(0);
    expect(JSON.parse(before.stdout)).toHaveLength(3);
    expect(JSON.parse(before.stdout)[0]).toMatchObject({
      name: 'fixture-grid',
      installed: 'no',
    });
    expect((await cli(cwd, 'init', '--css', css, '--yes')).code).toBe(0);
    const config = JSON.parse(
      await readFile(join(cwd, 'noir-grid.json'), 'utf8'),
    );
    expect(config).toMatchObject({
      version: 1,
      framework,
      typescript: true,
      packageManager: react ? 'pnpm' : 'yarn',
      paths: { components },
      aliases: { components: react ? '@/ui' : null },
      tailwind: { version: 4, css },
      registry: base,
    });
    if (react) expect(config.rsc).toBe(false);
    else expect(config).not.toHaveProperty('rsc');

    const dryRun = await cli(cwd, 'add', 'fixture-grid', '--dry-run', '--json');
    expect(dryRun.code, dryRun.stderr).toBe(0);
    const directory = join(cwd, components, 'noir-grid');
    const grid = join(directory, 'fixture-grid' + ext);
    expect(JSON.parse(dryRun.stdout)).toMatchObject({
      files: [
        {
          path: components + '/noir-grid/fixture-part' + ext,
          action: 'create',
        },
        {
          path: components + '/noir-grid/fixture-grid' + ext,
          action: 'create',
        },
      ],
      css: { path: css, changed: true },
      commands: [
        [
          react ? 'pnpm' : 'yarn',
          'add',
          expect.stringContaining('@noir-ui/grid-' + framework + '@^'),
        ],
        [
          react ? 'pnpm' : 'yarn',
          'add',
          '-D',
          '@types/noir-grid-fixture@1.0.0',
        ],
      ],
    });
    await expect(readFile(grid)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(join(cwd, css), 'utf8')).toBe(originalCss);

    const added = await cli(
      cwd,
      'add',
      canonicalBase + '/' + framework + '/fixture-grid.json',
      '--no-install',
      '--yes',
    );
    expect(added.code, added.stderr).toBe(0);
    expect(added.stdout).toContain('This item is a test fixture.');
    expect(
      requests.filter(
        (path) => path === '/r/' + framework + '/fixture-theme.json',
      ),
    ).toHaveLength(2);
    const installed = await readFile(grid, 'utf8');
    expect(installed).toContain("from './fixture-part'");
    expect(installed).not.toContain('use client');
    const themedCss = await readFile(join(cwd, css), 'utf8');
    expect(themedCss).toContain('@theme inline');
    expect(themedCss).toContain('@media (prefers-reduced-motion: reduce)');
    const listed = await cli(cwd, 'list', '--json');
    expect(JSON.parse(listed.stdout)[0]).toMatchObject({ installed: 'yes' });
    const clean = await cli(cwd, 'diff', '--exit-code');
    expect(clean.code, clean.stderr).toBe(0);
    expect(clean.stdout).toContain('fixture-grid (up to date)');

    await writeFile(grid, installed + '// local edit\n');
    const patch = await cli(cwd, 'diff', 'fixture-grid', '--exit-code');
    expect(patch.code).toBe(8);
    expect(patch.stdout).toContain('-// local edit');
    const skip = await cli(cwd, 'add', 'fixture-grid', '--yes', '--no-install');
    expect(skip.code).toBe(0);
    expect(skip.stdout).toContain('skipped: modified locally');
    expect(await readFile(grid, 'utf8')).toContain('local edit');
    expect((await cli(cwd, 'add', 'fixture-grid', '--no-install')).code).toBe(
      5,
    );
    expect(
      (await cli(cwd, 'add', 'fixture-grid', '--overwrite', '--no-install'))
        .code,
    ).toBe(0);
    expect(await readFile(grid, 'utf8')).toBe(installed);
    expect(await readFile(join(cwd, css), 'utf8')).toBe(themedCss);
  },
  15_000,
);

test('supports file registries, path overrides, exit codes and config rewrites', async () => {
  const cwd = join(temp, 'edge-cases');
  await mkdir(cwd);
  expect((await cli(cwd, 'add', 'fixture-grid')).code).toBe(3);
  expect((await cli(cwd, 'init')).code).toBe(3);
  expect((await cli(cwd, 'list', '--framework', 'vue')).code).toBe(2);
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({
      dependencies: { react: '^18.0.0', '@angular/core': '^20.0.0' },
    }),
  );
  expect((await cli(cwd, 'init', '--yes')).code).toBe(5);
  expect((await cli(cwd, 'init', '--framework', 'react')).code).toBe(5);
  expect((await cli(cwd, 'init', '--framework', 'react', '--yes')).code).toBe(
    0,
  );
  const configPath = join(cwd, 'noir-grid.json');
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  config.userField = 'keep me';
  await writeFile(configPath, JSON.stringify(config));
  expect((await cli(cwd, 'init', '--yes')).code).toBe(3);
  expect(
    (await cli(cwd, 'init', '--framework', 'react', '--force', '--yes')).code,
  ).toBe(0);
  expect(JSON.parse(await readFile(configPath, 'utf8')).userField).toBe(
    'keep me',
  );

  const local = pathToFileURL(join(registryDir, 'r')).href;
  expect(
    (
      await cli(
        cwd,
        'add',
        'fixture-grid',
        '--registry',
        local,
        '--path',
        '../outside',
        '--no-install',
      )
    ).code,
  ).toBe(4);
  const result = await cli(
    cwd,
    'add',
    'fixture-grid',
    '--registry',
    local,
    '--path',
    'custom',
    '--no-install',
  );
  expect(result.code, result.stderr).toBe(0);
  expect(result.stdout).toContain('Add this CSS to your project stylesheet');
  await expect(
    readFile(join(cwd, 'custom/noir-grid/fixture-grid.tsx'), 'utf8'),
  ).resolves.toContain("'use client'");
  expect((await cli(cwd, 'add', 'missing')).code).toBe(4);
  expect((await cli(cwd, 'list', '--silent')).stdout).toBe('');
}, 15_000);

test('builds empty production catalogues and applies preview URL and package overrides', async () => {
  const output = join(temp, 'preview');
  const built = await exec(process.execPath, [
    builder,
    '--out',
    output,
    '--fixtures',
    '--base-url',
    base,
    '--dependency-spec',
    'react=file:/tmp/react.tgz,angular=file:/tmp/angular.tgz',
  ]);
  expect(built.stdout).toContain('6 registry items, 2 manifests and 1 index');
  const read = async (path: string) =>
    JSON.parse(await readFile(join(output, path), 'utf8'));
  const item = await read('r/react/fixture-grid.json');
  expect(item.registryDependencies).toEqual([
    base + '/react/fixture-part.json',
    base + '/react/fixture-theme.json',
  ]);
  expect(item.dependencies).toEqual([
    '@noir-ui/grid-react@file:/tmp/react.tgz',
  ]);
  const manifest = await read('r/react/registry.json');
  expect(manifest.items[0].files[0]).not.toHaveProperty('content');
  const production = await exec(process.execPath, [builder, '--out', output]);
  expect(production.stdout).toMatch(/Validated and built \d+ registry items/);
  const index = await read('r/index.json');
  for (const framework of ['react', 'angular']) {
    expect(
      index.frameworks[framework].items.every(
        (entry: { name: string }) => !entry.name.startsWith('fixture-'),
      ),
    ).toBe(true);
  }
  await expect(read('r/react/fixture-grid.json')).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

test.skipIf(process.platform === 'win32')(
  'runs the declared package manager and reports install failures after copying files',
  async () => {
    const cwd = join(temp, 'installer');
    const managerDir = join(cwd, 'manager');
    const log = join(cwd, 'install.log');
    await mkdir(managerDir, { recursive: true });
    await writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({
        packageManager: 'npm@10',
        dependencies: { react: '^19', '@noir-ui/grid-react': '0.0.0' },
      }),
    );
    await writeFile(
      join(managerDir, 'npm'),
      [
        '#!/bin/sh',
        'printf "%s\\n" "$@" > "$NOIR_GRID_TEST_INSTALL_LOG"',
        'exit "$NOIR_GRID_TEST_INSTALL_STATUS"',
        '',
      ].join('\n'),
      { mode: 0o755 },
    );
    expect((await cli(cwd, 'init', '--yes')).code).toBe(0);

    const env = {
      PATH: managerDir + delimiter + process.env.PATH,
      SHELL: '/bin/sh',
      NOIR_GRID_TEST_INSTALL_LOG: log,
      NOIR_GRID_TEST_INSTALL_STATUS: '1',
    };
    const failed = await runCli(cwd, env, ['add', 'fixture-grid', '--yes']);
    expect(failed.code).toBe(6);
    expect(failed.stderr).toContain(
      'npm install -D @types/noir-grid-fixture@1.0.0',
    );
    expect(await readFile(log, 'utf8')).toBe(
      'install\n-D\n@types/noir-grid-fixture@1.0.0\n',
    );
    const target = join(cwd, 'components/noir-grid/fixture-grid.tsx');
    expect(await readFile(target, 'utf8')).toContain("from './fixture-part'");

    const retried = await runCli(
      cwd,
      { ...env, NOIR_GRID_TEST_INSTALL_STATUS: '0' },
      ['add', 'fixture-grid', '--yes'],
    );
    expect(retried.code, retried.stderr).toBe(0);
    expect(retried.stdout).toContain('unchanged');
  },
);

test.skipIf(process.platform === 'win32')(
  'quotes argv in both manual install messages and renders inert JSON for unknown shells',
  async () => {
    const cwd = join(temp, 'install-quoting');
    const log = join(cwd, 'argv.txt');
    await mkdir(cwd);
    await writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({
        packageManager: 'npm@10',
        dependencies: { react: '^19' },
      }),
    );
    await writeFile(
      join(cwd, 'npm'),
      '#!/bin/sh\nprintf "%s\\n" "$@" > "$NOIR_GRID_TEST_INSTALL_LOG"\nexit 1\n',
      { mode: 0o755 },
    );
    const spec = "example@file:literal '$HOME' `printf label` $(printf suffix)";
    await writeFile(
      join(cwd, 'item.json'),
      JSON.stringify({
        name: 'quote-test',
        type: 'registry:component',
        meta: { framework: 'react' },
        dependencies: [spec],
      }),
    );
    const env = {
      PATH: cwd + delimiter + process.env.PATH,
      SHELL: '/bin/sh',
      NOIR_GRID_TEST_INSTALL_LOG: log,
    };
    expect((await cli(cwd, 'init', '--yes')).code).toBe(0);
    const args = ['add', './item.json', '--yes'];
    const skipped = await runCli(cwd, env, [...args, '--no-install']);
    expect(skipped.code, skipped.stderr).toBe(0);
    const command = skipped.stdout
      .split('\n')
      .find((line) => line.startsWith('npm install '));
    expect(command).toBeDefined();
    expect(command).toContain("'\\''");
    const manual = await exec('/bin/sh', ['-c', command!], { cwd, env }).catch(
      (error: unknown) => error,
    );
    expect(manual).toMatchObject({ code: 1 });
    expect(await readFile(log, 'utf8')).toBe('install\n' + spec + '\n');

    const failed = await runCli(cwd, env, args);
    expect(failed.code).toBe(6);
    expect(failed.stderr).toContain('Run ' + command);
    const unknown = await runCli(cwd, { ...env, SHELL: '/unknown/shell' }, [
      ...args,
      '--no-install',
    ]);
    expect(unknown.code).toBe(0);
    const [prefix, argv] = unknown.stdout.trim().split(' (JSON): ');
    expect(prefix).toBe('Manual install arguments');
    expect(JSON.parse(argv!)).toEqual(['npm', 'install', spec]);
  },
);

test.skipIf(process.platform === 'win32').each([
  ['hard', 'components/noir-grid/fixture-grid.tsx'],
  ['hard', 'src/styles.css'],
  ['symbolic', 'components/noir-grid/fixture-grid.tsx'],
  ['symbolic', 'src/styles.css'],
] as const)(
  'preserves the peer file when the %s link points to %s',
  async (kind, path) => {
    const cwd = await mkdtemp(join(temp, 'link-project-'));
    const outside = join(temp, 'peer-' + kind + '-' + path.split('/').at(-1));
    const original = '/* content in the peer file */\n';
    await mkdir(join(cwd, 'components/noir-grid'), { recursive: true });
    await mkdir(join(cwd, 'src'));
    await writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({
        dependencies: { react: '^19', tailwindcss: '^4' },
      }),
    );
    await writeFile(outside, original);
    const destination = join(cwd, path);
    const stylesheet = path.endsWith('.css');
    const args = [
      'init',
      '--components',
      'components',
      '--css',
      'src/styles.css',
      '--yes',
    ];
    expect((await cli(cwd, ...args)).code).toBe(0);
    if (kind === 'hard') await link(outside, destination);
    else await symlink(outside, destination);

    const result = await cli(
      cwd,
      'add',
      'fixture-grid',
      '--overwrite',
      '--no-install',
    );
    expect(result.code, result.stderr).toBe(kind === 'hard' ? 0 : 4);
    expect(await readFile(outside, 'utf8')).toBe(original);
    if (kind === 'hard') {
      expect(await readFile(destination, 'utf8')).toContain(
        stylesheet ? '@theme inline' : "from './fixture-part'",
      );
    } else {
      expect(result.stderr).toContain('Target must be a regular file');
      expect(await readFile(destination, 'utf8')).toBe(original);
    }
  },
);

test('rejects forced framework mismatches and identifiable JavaScript-only projects', async () => {
  const cwd = join(temp, 'framework-checks');
  const pkg = join(cwd, 'package.json');
  await mkdir(cwd);
  await writeFile(pkg, '{}');
  const absent = await cli(cwd, 'init', '--framework', 'react', '--yes');
  expect(absent.code).toBe(3);
  expect(absent.stderr).toContain('Selected framework react was not detected');
  await writeFile(pkg, JSON.stringify({ dependencies: { react: '^19' } }));
  expect((await cli(cwd, 'init', '--framework', 'angular', '--yes')).code).toBe(
    3,
  );
  await writeFile(join(cwd, 'jsconfig.json'), '{}');
  const javascript = await cli(cwd, 'init', '--framework', 'react', '--yes');
  expect(javascript.code).toBe(3);
  expect(javascript.stderr).toContain('requires a TypeScript project');
  await expect(readFile(join(cwd, 'noir-grid.json'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
  await writeFile(join(cwd, 'tsconfig.json'), '{}');
  expect((await cli(cwd, 'init', '--framework', 'react', '--yes')).code).toBe(
    0,
  );
});

test('uses the published config and index shapes and rejects nonstring file types', async () => {
  const cwd = join(temp, 'schema-checks');
  const localRegistry = join(cwd, 'registry');
  await mkdir(localRegistry, { recursive: true });
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({ dependencies: { react: '^19' } }),
  );
  expect((await cli(cwd, 'init', '--yes')).code).toBe(0);
  const configPath = join(cwd, 'noir-grid.json');
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  await writeFile(configPath, JSON.stringify({ ...config, $schema: 19 }));
  const invalidConfig = await cli(cwd, 'list');
  expect(invalidConfig.code).toBe(3);
  expect(invalidConfig.stderr).toContain('Invalid noir-grid.json');
  await writeFile(configPath, JSON.stringify(config));
  const validIndex = JSON.parse(
    await readFile(join(registryDir, 'r/index.json'), 'utf8'),
  );
  for (const index of [
    { version: 1, frameworks: { react: { items: [] } } },
    { ...validIndex, frameworks: { react: validIndex.frameworks.react } },
    {
      ...validIndex,
      frameworks: {
        ...validIndex.frameworks,
        angular: {
          ...validIndex.frameworks.angular,
          packages: { angular: 20 },
        },
      },
    },
  ]) {
    await writeFile(join(localRegistry, 'index.json'), JSON.stringify(index));
    const invalidIndex = await cli(cwd, 'list', '--registry', localRegistry);
    expect(invalidIndex.code).toBe(4);
    expect(invalidIndex.stderr).toContain('Invalid registry index');
  }
  await writeFile(
    join(cwd, 'item.json'),
    JSON.stringify({
      name: 'invalid-file',
      type: 'registry:component',
      meta: { framework: 'react' },
      files: [
        {
          path: 'invalid.ts',
          type: ['registry:component'],
          content: 'export {};',
        },
      ],
    }),
  );
  const invalidItem = await cli(cwd, 'add', './item.json', '--no-install');
  expect(invalidItem.code).toBe(4);
  expect(invalidItem.stderr).toContain('Invalid registry item');
});

test('reports absent and partially installed files as explicit item differences', async () => {
  const cwd = join(temp, 'missing-diff');
  await mkdir(cwd);
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({ dependencies: { react: '^19' } }),
  );
  expect((await cli(cwd, 'init', '--yes')).code).toBe(0);
  expect((await cli(cwd, 'diff', '--exit-code')).code).toBe(0);
  const first = {
    path: 'first.ts',
    type: 'registry:component',
    content: 'export {};\n',
  };
  await writeFile(
    join(cwd, 'item.json'),
    JSON.stringify({
      name: 'multiple-files',
      type: 'registry:component',
      meta: { framework: 'react' },
      files: [first, { ...first, path: 'second.ts' }],
    }),
  );
  const missing = await cli(
    cwd,
    'diff',
    './item.json',
    '--exit-code',
    '--json',
  );
  expect(missing.code).toBe(8);
  expect(
    JSON.parse(missing.stdout).map((file: { status: string }) => file.status),
  ).toEqual(['not installed', 'not installed']);
  await mkdir(join(cwd, 'components'));
  await writeFile(join(cwd, 'components', first.path), first.content);
  const partial = await cli(
    cwd,
    'diff',
    './item.json',
    '--exit-code',
    '--json',
  );
  expect(partial.code).toBe(8);
  expect(
    JSON.parse(partial.stdout).map((file: { status: string }) => file.status),
  ).toEqual(['up to date', 'not installed']);
  expect((await cli(cwd, 'diff', './item.json')).code).toBe(0);
});

async function scratchRegistry() {
  const cwd = await mkdtemp(join(temp, 'scratch-registry-'));
  await Promise.all([
    ...['build.mjs', 'schema', '__fixtures__'].map((entry) =>
      cp(join(root, 'registry', entry), join(cwd, 'registry', entry), {
        recursive: true,
      }),
    ),
    ...['react', 'angular'].map(async (framework) => {
      const directory = join(cwd, 'packages', framework);
      await mkdir(directory, { recursive: true });
      await cp(
        join(root, 'packages', framework, 'package.json'),
        join(directory, 'package.json'),
      );
    }),
    symlink(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction'),
  ]);
  const source = join(cwd, 'registry/__fixtures__/react');
  const manifestPath = join(source, 'registry.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const out = join(cwd, 'output');
  return {
    manifest,
    out,
    source,
    async build() {
      await writeFile(manifestPath, JSON.stringify(manifest));
      return exec(
        process.execPath,
        [join(cwd, 'registry/build.mjs'), '--fixtures', '--out', out],
        { cwd },
      );
    },
  };
}

test('exits nonzero on a manifest that violates the shadcn schema', async () => {
  const scratch = await scratchRegistry();
  scratch.manifest.items[0].dependencies = [123];
  await expect(scratch.build()).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringMatching(
      /registry\.json: schema validation failed: .*dependencies\/0 must be string/i,
    ),
  });
  await expect(
    readFile(join(scratch.out, 'r/index.json')),
  ).rejects.toMatchObject({ code: 'ENOENT' });
});

test('uses the declared dependency target to rewrite imports and index installed paths', async () => {
  const scratch = await scratchRegistry();
  const [grid, part] = scratch.manifest.items;
  part.files[0].target = '@components/noir-grid/renamed-part.tsx';
  await scratch.build();
  const item = JSON.parse(
    await readFile(join(scratch.out, 'r/react/fixture-grid.json'), 'utf8'),
  );
  expect(item.files[0].content).toContain("from './renamed-part'");
  const index = JSON.parse(
    await readFile(join(scratch.out, 'r/index.json'), 'utf8'),
  );
  expect(
    index.frameworks.react.items.find(
      (item: { name: string }) => item.name === 'fixture-part',
    ).files,
  ).toEqual(['noir-grid/renamed-part.tsx']);
  grid.registryDependencies = [];
  await expect(scratch.build()).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining(
      'no source file in the declared dependency graph',
    ),
  });
  part.files[0].target = '@lib/noir-grid/renamed-part.tsx';
  await expect(scratch.build()).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining('invalid install target'),
  });
});

test('rejects a relative import that would select a different file after installation', async () => {
  const scratch = await scratchRegistry();
  const [grid] = scratch.manifest.items;
  grid.files.push({
    path: 'fixture-grid/helper.ts',
    type: 'registry:component',
    target: '@components/noir-grid/helper.ts',
  });
  await writeFile(
    join(scratch.source, grid.files[0].path),
    "export { value } from './helper';\n",
  );
  await writeFile(
    join(scratch.source, 'fixture-grid/helper.ts'),
    "export const value = 'original';\n",
  );
  await scratch.build();

  grid.files[1].target = '@components/noir-grid/renamed-helper.ts';
  grid.files.push({
    path: 'fixture-grid/replacement.ts',
    type: 'registry:component',
    target: '@components/noir-grid/helper.ts',
  });
  await writeFile(
    join(scratch.source, 'fixture-grid/replacement.ts'),
    "export const value = 'replacement';\n",
  );

  await expect(scratch.build()).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining(
      'relative import ./helper resolves to a different file after installation',
    ),
  });
});

test.each(['react', 'angular'] as const)(
  'rejects an empty %s index item URL in the schema and diff',
  async (framework) => {
    const cwd = await mkdtemp(join(temp, 'empty-url-'));
    const localRegistry = join(cwd, 'registry');
    const components = join(cwd, 'components');
    await mkdir(localRegistry);
    await writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({
        dependencies:
          framework === 'react' ? { react: '^19' } : { '@angular/core': '^20' },
      }),
    );
    const init = await cli(cwd, 'init', '--components', 'components', '--yes');
    expect(init.code, init.stderr).toBe(0);

    const index = JSON.parse(
      await readFile(join(registryDir, 'r/index.json'), 'utf8'),
    );
    const schema = JSON.parse(
      await readFile(join(registryDir, 'schema/index.json'), 'utf8'),
    );
    const validate = new Ajv().compile(schema);
    expect(validate(index)).toBe(true);
    const item = index.frameworks[framework].items[0];
    await mkdir(join(components, 'noir-grid'), { recursive: true });
    await writeFile(join(components, item.files[0]), 'export {};\n');
    item.url = '';
    expect(validate(index)).toBe(false);
    expect(validate.errors?.[0]).toMatchObject({
      instancePath: '/frameworks/' + framework + '/items/0/url',
      keyword: 'minLength',
    });

    await writeFile(join(localRegistry, 'index.json'), JSON.stringify(index));
    const diff = await cli(cwd, 'diff', '--registry', localRegistry);
    expect(diff.code).toBe(4);
    expect(diff.stderr).toContain('Invalid registry index');
  },
);

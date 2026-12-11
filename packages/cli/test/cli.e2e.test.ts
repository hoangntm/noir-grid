import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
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
      PATH: managerDir + ':' + process.env.PATH,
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

import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import {
  detectComponents,
  detectFrameworks,
  detectManager,
  detectTailwind,
  majorVersion,
  safeProjectFile,
} from '../src/project.js';

let cwd: string;

beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), 'noir-grid-project-'));
});
afterEach(async () => {
  await rm(cwd, { recursive: true, force: true });
});

test('detects React dependencies, Angular devDependencies, Angular workspaces and mixed projects', () => {
  expect(detectFrameworks({ dependencies: { react: '^19' } }, false)).toEqual([
    'react',
  ]);
  expect(
    detectFrameworks({ devDependencies: { react: '^19' } }, false),
  ).toEqual([]);
  expect(
    detectFrameworks(
      { devDependencies: { '@angular/core': '~20.0.0' } },
      false,
    ),
  ).toEqual(['angular']);
  expect(detectFrameworks({ dependencies: { react: '^19' } }, true)).toEqual([
    'react',
    'angular',
  ]);
  expect(majorVersion('^18 || ^19')).toBe(18);
});

test('detects manager in precedence order and stops at a workspace boundary', async () => {
  const project = join(cwd, 'nested');
  await mkdir(project);
  await writeFile(join(cwd, 'pnpm-lock.yaml'), '');
  expect(
    await detectManager(project, { packageManager: 'npm@10' }, 'yarn/1'),
  ).toBe('npm');
  expect(await detectManager(project, {}, 'yarn/1')).toBe('pnpm');
  await writeFile(join(project, 'bun.lockb'), '');
  expect(await detectManager(project, {}, 'yarn/1')).toBe('bun');
  await rm(join(project, 'bun.lockb'));
  await mkdir(join(project, '.git'));
  expect(await detectManager(project, {}, 'yarn/1')).toBe('yarn');
  expect(await detectManager(project, {})).toBe('npm');
});

test('discovers Tailwind v4 and honors the preferred CSS entry point', async () => {
  await mkdir(join(cwd, 'src'));
  await writeFile(join(cwd, 'src/styles.css'), '/* @import "tailwindcss"; */');
  await writeFile(join(cwd, 'src/index.css'), "@import 'tailwindcss';");
  const pkg = { devDependencies: { tailwindcss: '>=4.1.0' } };
  expect(await detectTailwind(cwd, pkg, {})).toEqual({
    version: 4,
    css: 'src/index.css',
  });
  expect(
    await detectTailwind(
      cwd,
      pkg,
      { tailwind: { css: 'styles.css' } },
      'override.css',
    ),
  ).toEqual({ version: 4, css: 'override.css' });
  expect(
    await detectTailwind(cwd, { dependencies: { tailwindcss: '^3' } }, {}),
  ).toBeNull();
});

test('resolves shadcn and inferred React aliases from JSONC paths and Angular source roots', async () => {
  await mkdir(join(cwd, 'src'));
  await writeFile(
    join(cwd, 'tsconfig.json'),
    `{
    // Path map with a trailing comma.
    "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./src/*"], }, },
  }`,
  );
  expect(
    await detectComponents(
      cwd,
      'react',
      { aliases: { components: '@/ui' } },
      {},
    ),
  ).toEqual({ path: 'src/ui', alias: '@/ui' });
  expect(await detectComponents(cwd, 'react', {}, {})).toEqual({
    path: 'src/components',
    alias: '@/components',
  });
  expect(
    await detectComponents(
      cwd,
      'angular',
      {},
      {
        defaultProject: 'app',
        projects: {
          lib: { sourceRoot: 'lib' },
          app: { sourceRoot: 'projects/app/src' },
        },
      },
    ),
  ).toEqual({ path: 'projects/app/src/app/components', alias: null });
});

test('refuses symlinked files and parent directories that resolve outside the project', async () => {
  const project = join(cwd, 'project');
  await mkdir(project);
  await symlink(cwd, join(project, 'escape'), 'dir');
  await expect(
    safeProjectFile(project, 'escape/file.ts'),
  ).rejects.toMatchObject({ code: 4 });
  await expect(safeProjectFile(project, 'new/file.ts')).resolves.toBe(
    join(project, 'new/file.ts'),
  );
});

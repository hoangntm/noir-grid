import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';

export const canonicalBase = 'https://grid.noir.io.vn/r';
export const frameworks = ['react', 'angular'] as const;
const managers = ['npm', 'pnpm', 'yarn', 'bun'] as const;
export type Framework = (typeof frameworks)[number];
export type Manager = (typeof managers)[number];
export type Data = Record<string, unknown>;

export interface Config extends Data {
  $schema?: string;
  version: 1;
  framework: Framework;
  packageManager: Manager;
  typescript: true;
  rsc?: boolean;
  tailwind: { version: 4; css: string } | null;
  aliases?: { components?: string | null };
  paths: { components: string; ui?: string; lib?: string; hooks?: string };
  registry?: string;
}

export class CliError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

export function isRecord(value: unknown): value is Data {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function record(value: unknown): Data {
  return isRecord(value) ? value : {};
}

export function string(value: unknown): string | undefined {
  return typeof value === 'string' && value.length ? value : undefined;
}

export function strings(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((entry) => typeof entry === 'string')
  );
}

export function isFramework(value: unknown): value is Framework {
  return value === 'react' || value === 'angular';
}

function isManager(value: unknown): value is Manager {
  return managers.some((manager) => manager === value);
}

export function errorCode(error: unknown): unknown {
  return error instanceof Error && 'code' in error ? error.code : undefined;
}

export async function readOptional(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
    return false;
  }
}

function withoutJsonComments(text: string): string {
  // Match complete strings first so comment markers and commas inside them survive.
  return text
    .replace(
      /"(?:[^"\\]|\\[\s\S])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
      (token) => (token.startsWith('"') ? token : ' '),
    )
    .replace(/"(?:[^"\\]|\\[\s\S])*"|,(?=\s*[}\]])/g, (token) =>
      token.startsWith('"') ? token : '',
    );
}

export async function readProjectJson(
  path: string,
  jsonc = false,
): Promise<Data | undefined> {
  const content = await readOptional(path);
  return content === undefined
    ? undefined
    : parseProjectJson(content, path, jsonc);
}

export function parseProjectJson(
  content: string,
  path: string,
  jsonc = false,
): Data {
  try {
    const text = content.replace(/^\uFEFF/, '');
    const data: unknown = JSON.parse(jsonc ? withoutJsonComments(text) : text);
    if (isRecord(data)) return data;
  } catch {
    // Report the file that needs correction.
  }
  throw new CliError(3, 'Invalid project JSON in ' + path);
}

export async function loadConfig(
  cwd: string,
  required: boolean,
): Promise<Config | undefined> {
  const data = await readProjectJson(resolve(cwd, 'noir-grid.json'));
  if (!data) {
    if (required) throw new CliError(3, 'run noir-grid init first');
    return;
  }
  const paths = record(data.paths);
  const tailwind = record(data.tailwind);
  const aliases = record(data.aliases);
  if (
    (data.$schema !== undefined && typeof data.$schema !== 'string') ||
    data.version !== 1 ||
    !isFramework(data.framework) ||
    !isManager(data.packageManager) ||
    data.typescript !== true ||
    !string(paths.components) ||
    ['ui', 'lib', 'hooks'].some(
      (key) => paths[key] !== undefined && !string(paths[key]),
    ) ||
    (data.tailwind !== null &&
      (tailwind.version !== 4 || !string(tailwind.css))) ||
    (data.rsc !== undefined &&
      (data.framework !== 'react' || typeof data.rsc !== 'boolean')) ||
    (data.registry !== undefined && !string(data.registry)) ||
    (data.aliases !== undefined && !isRecord(data.aliases)) ||
    (aliases.components !== undefined &&
      aliases.components !== null &&
      typeof aliases.components !== 'string')
  ) {
    throw new CliError(3, 'Invalid noir-grid.json');
  }
  return data as Config;
}

export function projectRelative(cwd: string, path: string): string {
  const rel = relative(cwd, resolve(cwd, path));
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) {
    throw new CliError(4, 'Path is outside the project root: ' + path);
  }
  return rel.split(sep).join('/') || '.';
}

export async function safeProjectFile(
  cwd: string,
  path: string,
): Promise<string> {
  const file = resolve(cwd, projectRelative(cwd, path));
  if (file === cwd)
    throw new CliError(4, 'Target must be a regular file: ' + path);
  const root = await realpath(cwd);
  let parent = file;
  while (parent !== cwd) {
    let entry;
    try {
      entry = await lstat(parent);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
      parent = dirname(parent);
      continue;
    }
    if (parent === file && !entry.isFile()) {
      throw new CliError(4, 'Target must be a regular file: ' + path);
    }
    // A dangling link is an existing path too. Refuse it before writing.
    let actual;
    try {
      actual = await realpath(parent);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
      throw new CliError(4, 'Target contains a dangling link: ' + path);
    }
    projectRelative(root, actual);
    break;
  }
  return file;
}

export async function writeProjectFile(
  cwd: string,
  path: string,
  content: string,
  replace: boolean,
): Promise<void> {
  const file = await safeProjectFile(cwd, path);
  await mkdir(dirname(file), { recursive: true });
  await safeProjectFile(cwd, path);
  const parent = await realpath(dirname(file));
  projectRelative(await realpath(cwd), parent);
  const destination = join(parent, basename(file));
  if (!replace) {
    await writeFile(destination, content, { flag: 'wx' });
    return;
  }

  // Replace the directory entry so other links to its old inode are untouched.
  const mode = (await lstat(destination)).mode & 0o777;
  const scratch = await mkdtemp(join(parent, '.noir-grid-'));
  const temporary = join(scratch, basename(file));
  try {
    await writeFile(temporary, content, { flag: 'wx' });
    await chmod(temporary, mode);
    await rename(temporary, destination);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

export async function hasJavaScriptOnlyConfig(cwd: string): Promise<boolean> {
  if (!(await exists(resolve(cwd, 'jsconfig.json')))) return false;
  const files = await readdir(cwd, { withFileTypes: true });
  return !files.some(
    (file) =>
      (file.isFile() || file.isSymbolicLink()) &&
      /^tsconfig(?:\..+)?\.json$/.test(file.name),
  );
}

export function detectFrameworks(
  pkg: Data,
  angularProject: boolean,
): Framework[] {
  const found: Framework[] = [];
  if (string(record(pkg.dependencies).react)) found.push('react');
  if (angularProject || packageVersion(pkg, '@angular/core'))
    found.push('angular');
  return found;
}

export function packageVersion(pkg: Data, name: string): string | undefined {
  return (
    string(record(pkg.dependencies)[name]) ??
    string(record(pkg.devDependencies)[name])
  );
}

export function majorVersion(version?: string): number | undefined {
  const majors = version
    ?.split('||')
    .map(
      (range) => /^\s*(?:(?:[~^]|>=?|=)\s*)?v?(\d+)(?:\D|$)/.exec(range)?.[1],
    );
  return majors?.every((major) => major !== undefined)
    ? Math.min(...majors.map(Number))
    : undefined;
}

export async function detectManager(
  cwd: string,
  pkg: Data,
  userAgent?: string,
): Promise<Manager> {
  const declared = string(pkg.packageManager)?.split('@')[0];
  if (isManager(declared)) return declared;
  let directory = cwd;
  const lockfiles = [
    ['pnpm-lock.yaml', 'pnpm'],
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
    ['yarn.lock', 'yarn'],
    ['package-lock.json', 'npm'],
  ] as const;
  for (;;) {
    for (const [lock, manager] of lockfiles) {
      if (await exists(resolve(directory, lock))) return manager;
    }
    if (
      directory === dirname(directory) ||
      (await exists(resolve(directory, '.git'))) ||
      (await exists(resolve(directory, 'pnpm-workspace.yaml'))) ||
      (directory !== cwd &&
        (await readProjectJson(resolve(directory, 'package.json')))?.workspaces)
    )
      break;
    directory = dirname(directory);
  }
  const agent = userAgent?.split('/')[0];
  return isManager(agent) ? agent : 'npm';
}

export async function detectTailwind(
  cwd: string,
  pkg: Data,
  components: Data,
  override?: string,
) {
  const major = majorVersion(packageVersion(pkg, 'tailwindcss'));
  if (major === undefined || major < 4) return null;
  const configured = override ?? string(record(components.tailwind).css);
  if (configured)
    return { version: 4 as const, css: projectRelative(cwd, configured) };
  const candidates = [
    'src/app/globals.css',
    'app/globals.css',
    'src/styles.css',
    'src/index.css',
    'src/global.css',
    'styles/globals.css',
  ];
  for (const css of candidates) {
    const content = await readOptional(resolve(cwd, css));
    if (
      content &&
      /@import\s+["']tailwindcss["']/.test(
        content.replace(/\/\*[\s\S]*?\*\//g, ''),
      )
    ) {
      return { version: 4 as const, css };
    }
  }
  return null;
}

async function pathMappings(cwd: string) {
  const mappings: { alias: string; path: string }[] = [];
  const seen = new Set<string>();
  async function collect(file: string) {
    if (seen.has(file)) return;
    seen.add(file);
    const config = await readProjectJson(file, true);
    const options = record(config?.compilerOptions);
    const base = resolve(dirname(file), string(options.baseUrl) ?? '.');
    for (const [alias, paths] of Object.entries(record(options.paths))) {
      if (strings(paths)) {
        for (const path of paths)
          mappings.push({ alias, path: resolve(base, path) });
      }
    }
    const parents = strings(config?.extends)
      ? config.extends
      : [string(config?.extends)];
    for (const parent of parents) {
      if (parent?.startsWith('.')) {
        await collect(
          resolve(
            dirname(file),
            parent.endsWith('.json') ? parent : parent + '.json',
          ),
        );
      }
    }
  }
  const tsconfig = resolve(cwd, 'tsconfig.json');
  await collect(
    (await exists(tsconfig)) ? tsconfig : resolve(cwd, 'jsconfig.json'),
  );
  return mappings.sort(
    (a, b) =>
      Number(a.alias.includes('*')) - Number(b.alias.includes('*')) ||
      b.alias.indexOf('*') - a.alias.indexOf('*'),
  );
}

function substitute(
  pattern: string,
  target: string,
  value: string,
): string | undefined {
  const wildcard = pattern.indexOf('*');
  if (wildcard === -1) return pattern === value ? target : undefined;
  const prefix = pattern.slice(0, wildcard);
  const suffix = pattern.slice(wildcard + 1);
  if (
    !value.startsWith(prefix) ||
    !value.endsWith(suffix) ||
    value.length < prefix.length + suffix.length
  )
    return;
  return target.replace('*', () =>
    value.slice(prefix.length, value.length - suffix.length),
  );
}

export async function detectComponents(
  cwd: string,
  framework: Framework,
  components: Data,
  angular: Data,
  override?: string,
) {
  if (framework === 'angular') {
    const projects = record(angular.projects);
    const project =
      string(angular.defaultProject) ?? Object.keys(projects)[0] ?? '';
    const source = string(record(projects[project]).sourceRoot) ?? 'src';
    return {
      path: projectRelative(
        cwd,
        override ?? resolve(cwd, source, 'app/components'),
      ),
      alias: null,
    };
  }

  const mappings = await pathMappings(cwd);
  const configuredAlias = string(record(components.aliases).components);
  const resolved =
    configuredAlias &&
    mappings
      .map(({ alias, path }) => substitute(alias, path, configuredAlias))
      .find(Boolean);
  if (!override && configuredAlias && !resolved) {
    throw new CliError(
      3,
      'Cannot resolve components alias ' +
        configuredAlias +
        ' in tsconfig.json or jsconfig.json. Pass --components.',
    );
  }
  const fallback = (await exists(resolve(cwd, 'src')))
    ? 'src/components'
    : 'components';
  const path = projectRelative(cwd, override ?? (resolved || fallback));
  const inferred = mappings
    .map((mapping) =>
      substitute(mapping.path, mapping.alias, resolve(cwd, path)),
    )
    .find(Boolean);
  return {
    path,
    alias: override
      ? (inferred ?? null)
      : (configuredAlias ?? inferred ?? null),
  };
}

import { spawn } from 'node:child_process';
import { basename, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout, stderr } from 'node:process';
import { unifiedDiff } from './diff.js';
import { contentFor, cssBlock, mergeCss, targetPath } from './files.js';
import {
  canonicalBase,
  CliError,
  detectComponents,
  detectFrameworks,
  detectManager,
  detectTailwind,
  hasJavaScriptOnlyConfig,
  isFramework,
  loadConfig,
  majorVersion,
  packageVersion,
  parseProjectJson,
  projectRelative,
  readOptional,
  readProjectJson,
  record,
  safeProjectFile,
  writeProjectFile,
} from './project.js';
import type { Config, Data, Framework, Manager } from './project.js';
import { Registry } from './registry.js';
import type { IndexItem, RegistryItem } from './registry.js';

export interface Options {
  cwd: string;
  version: string;
  registry?: string;
  yes?: boolean;
  silent?: boolean;
  json?: boolean;
  framework?: string;
  components?: string;
  css?: string;
  force?: boolean;
  overwrite?: boolean;
  path?: string;
  'dry-run'?: boolean;
  'no-install'?: boolean;
  'exit-code'?: boolean;
}

const canPrompt = (options: Options) =>
  !options.silent &&
  stdin.isTTY &&
  stdout.isTTY &&
  process.env.CI === undefined;
const registryLocation = (options: Options, config?: Config) =>
  options.registry ??
  process.env.NOIR_GRID_REGISTRY_URL ??
  config?.registry ??
  canonicalBase;

function print(options: Options, message: string) {
  if (!options.silent && !options.json) stdout.write(message + '\n');
}

function json(options: Options, output: unknown) {
  if (!options.silent && options.json)
    stdout.write(JSON.stringify(output, null, 2) + '\n');
}

async function ask(question: string): Promise<string> {
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    return (await prompt.question(question)).trim();
  } finally {
    prompt.close();
  }
}

async function confirm(
  options: Options,
  question: string,
  flag: string,
  yesDefault = false,
) {
  if (options.yes) return yesDefault;
  if (!canPrompt(options))
    throw new CliError(
      5,
      question + ' Pass ' + flag + ' in non-interactive mode.',
    );
  return /^y(es)?$/i.test(await ask(question + ' [y/N] '));
}

async function getPackage(cwd: string): Promise<Data> {
  const pkg = await readProjectJson(resolve(cwd, 'package.json'));
  if (!pkg) throw new CliError(3, 'No package.json found in ' + cwd);
  return pkg;
}

export async function init(options: Options) {
  const { cwd } = options;
  const pkg = await getPackage(cwd);
  const configPath = await safeProjectFile(cwd, 'noir-grid.json');
  const previousContent = await readOptional(configPath);
  if (
    previousContent !== undefined &&
    !options.force &&
    (options.yes ||
      !canPrompt(options) ||
      !(await confirm(options, 'Overwrite noir-grid.json?', '--force')))
  ) {
    throw new CliError(
      3,
      'noir-grid.json already exists. Pass --force to overwrite it.',
    );
  }
  let previous;
  if (previousContent !== undefined) {
    try {
      previous = parseProjectJson(previousContent, configPath);
    } catch (error) {
      if (!(error instanceof CliError) || error.code !== 3) throw error;
    }
  }
  const angular = await readProjectJson(resolve(cwd, 'angular.json'));
  const detected = detectFrameworks(pkg, angular !== undefined);
  let framework = isFramework(options.framework)
    ? options.framework
    : detected[0];
  if (!options.framework && detected.length === 2) {
    if (!canPrompt(options))
      throw new CliError(
        5,
        'Multiple frameworks detected. Pass --framework react or --framework angular.',
      );
    if (!options.yes) {
      const answer =
        (await ask('Framework [react/angular] (react): ')) || 'react';
      if (!isFramework(answer))
        throw new CliError(2, 'Expected react or angular');
      framework = answer;
    }
  }
  if (!framework || !detected.includes(framework)) {
    throw new CliError(
      3,
      framework
        ? 'Selected framework ' +
            framework +
            ' was not detected in this project.'
        : 'unsupported project; React 19+ or Angular 20+ required',
    );
  }
  const components =
    (await readProjectJson(resolve(cwd, 'components.json'))) ?? {};
  if (
    (framework === 'react' && components.tsx === false) ||
    (await hasJavaScriptOnlyConfig(cwd))
  )
    throw new CliError(3, 'noir-grid requires a TypeScript project.');

  const major = majorVersion(
    packageVersion(pkg, framework === 'react' ? 'react' : '@angular/core'),
  );
  const minimum = framework === 'react' ? 19 : 20;
  if (major !== undefined && major < minimum) {
    const warning =
      'Detected ' +
      framework +
      ' ' +
      major +
      '. noir-grid requires ' +
      framework +
      ' ' +
      minimum +
      '+.';
    print(options, warning);
    if (
      !(await confirm(
        options,
        'Continue with this framework version?',
        '--yes',
        true,
      ))
    )
      return;
  }

  const tailwind = await detectTailwind(cwd, pkg, components, options.css);
  if (!tailwind) {
    print(
      options,
      'Registry items require Tailwind CSS v4 and a CSS entry point. You can use the npm primitives with styles.css instead.',
    );
    if (
      !(await confirm(
        options,
        'Continue without a Tailwind v4 CSS entry point?',
        '--yes',
        true,
      ))
    )
      return;
  }

  const { path, alias } = await detectComponents(
    cwd,
    framework,
    components,
    angular ?? {},
    options.components,
  );
  const config: Config = {
    ...previous,
    $schema: 'https://grid.noir.io.vn/schema/noir-grid.json',
    version: 1,
    framework,
    packageManager: await detectManager(
      cwd,
      pkg,
      process.env.npm_config_user_agent,
    ),
    typescript: true,
    tailwind,
    aliases: { ...record(previous?.aliases), components: alias },
    paths: { ...record(previous?.paths), components: path },
    registry: registryLocation(
      options,
      typeof previous?.registry === 'string' ? (previous as Config) : undefined,
    ),
  };
  if (framework === 'angular') delete config.rsc;
  else config.rsc = typeof components.rsc === 'boolean' ? components.rsc : true;
  await writeProjectFile(
    cwd,
    'noir-grid.json',
    JSON.stringify(config, null, 2) + '\n',
    previousContent !== undefined,
  );

  print(options, 'Wrote noir-grid.json. Next: noir-grid add grid');
}

interface PlannedFile {
  path: string;
  content: string;
  action: 'create' | 'overwrite' | 'skip' | 'unchanged';
}

function dependencyName(spec: string): string {
  const name = /^(@[a-z\d._-]+\/[a-z\d._-]+|[a-z\d][a-z\d._-]*)(?:@.+)?$/i.exec(
    spec,
  )?.[1];
  if (!name || [...spec].some((character) => character < ' ')) {
    throw new CliError(4, 'Invalid npm dependency: ' + JSON.stringify(spec));
  }
  return name;
}

export function installCommands(
  items: RegistryItem[],
  pkg: Data,
  manager: Manager,
): string[][] {
  const runtime = new Map<string, string>();
  const dev = new Map<string, string>();
  const installed = new Set(
    [
      'dependencies',
      'devDependencies',
      'optionalDependencies',
      'peerDependencies',
    ].flatMap((key) => Object.keys(record(pkg[key]))),
  );
  for (const item of items) {
    for (const [group, specs] of [
      [runtime, item.dependencies],
      [dev, item.devDependencies],
    ] as const) {
      for (const spec of specs ?? []) {
        const name = dependencyName(spec);
        if (!installed.has(name) && !group.has(name)) group.set(name, spec);
      }
    }
  }
  for (const name of runtime.keys()) dev.delete(name);
  const action = manager === 'npm' ? 'install' : 'add';
  const commands: string[][] = [];
  if (runtime.size) commands.push([manager, action, ...runtime.values()]);
  if (dev.size) commands.push([manager, action, '-D', ...dev.values()]);
  return commands;
}

function manualInstall(command: string[], label = ''): string {
  const shell = basename(process.env.SHELL ?? '');
  if (!['sh', 'bash', 'dash', 'zsh', 'ksh'].includes(shell)) {
    return 'Manual install arguments (JSON): ' + JSON.stringify(command);
  }
  const quoted = command
    .map((word) =>
      /^[A-Za-z0-9_@./-]+$/.test(word)
        ? word
        : "'" + word.replaceAll("'", "'\\''") + "'",
    )
    .join(' ');
  return label + quoted;
}

async function install(options: Options, command: string[]) {
  const [manager, ...args] = command as [Manager, ...string[]];
  let status;
  try {
    // Windows package-manager shims are batch files. Reject command characters before
    // asking the shell to run the shim. On other platforms pass argv directly.
    const windows = process.platform === 'win32';
    if (windows && args.some((arg) => !/^[\w@./:^~+\\-]+$/.test(arg))) {
      throw new Error(
        'Unsupported characters in a Windows package-manager argument',
      );
    }
    const child = spawn(
      manager,
      windows ? args.map((arg) => '"' + arg + '"') : args,
      {
        cwd: options.cwd,
        stdio: options.silent ? 'ignore' : 'inherit',
        shell: windows,
      },
    );
    status = await new Promise<number | null>((done, fail) => {
      child.once('error', fail);
      child.once('close', done);
    });
  } catch (error) {
    throw new CliError(
      6,
      'Dependency installation failed: ' +
        String(error) +
        '. ' +
        manualInstall(command, 'Run '),
    );
  }
  if (status !== 0)
    throw new CliError(
      6,
      'Dependency installation failed. ' + manualInstall(command, 'Run '),
    );
}

async function chooseItems(
  options: Options,
  registry: Registry,
): Promise<string[]> {
  if (!canPrompt(options))
    throw new CliError(2, 'Pass one or more registry items to add');
  const items = await registry.list();
  if (!items.length) return [];
  print(
    options,
    items.map((item, index) => index + 1 + '. ' + item.name).join('\n'),
  );
  const answer = await ask(
    'Select items by number, separated by commas (empty to cancel): ',
  );
  if (!answer) return [];
  return answer.split(',').map((input) => {
    const item = items[Number(input.trim()) - 1];
    if (!item) throw new CliError(2, 'Invalid item selection: ' + input);
    return item.name;
  });
}

export async function add(options: Options, args: string[]) {
  const { cwd } = options;
  const config = (await loadConfig(cwd, true))!;
  const registry = new Registry(
    registryLocation(options, config),
    cwd,
    config.framework,
    options.version,
  );
  const requested = args.length ? args : await chooseItems(options, registry);
  const items = await registry.resolve(requested);
  if (!items.length) return;

  const paths = {
    ...config.paths,
    components: options.path ?? config.paths.components,
  };
  const files = new Map<string, string>();
  for (const item of items) {
    for (const file of item.files ?? []) {
      const path = targetPath(cwd, paths, file);
      const content = contentFor(config, file);
      if (files.has(path) && files.get(path) !== content) {
        throw new CliError(4, 'Multiple registry files target ' + path);
      }
      files.set(path, content);
    }
  }
  const block = cssBlock(items);
  const cssPath =
    block && config.tailwind
      ? projectRelative(cwd, config.tailwind.css)
      : undefined;
  if (cssPath && files.has(cssPath))
    throw new CliError(
      4,
      'A registry file targets the managed CSS file: ' + cssPath,
    );
  const cssFile = cssPath ? await safeProjectFile(cwd, cssPath) : undefined;
  const beforeCss = cssFile ? await readOptional(cssFile) : undefined;
  const afterCss =
    cssFile && block ? mergeCss(beforeCss ?? '', block) : undefined;
  const commands = installCommands(
    items,
    await getPackage(cwd),
    config.packageManager,
  );
  const plan: PlannedFile[] = [];
  for (const [path, content] of files) {
    const local = await readOptional(await safeProjectFile(cwd, path));
    let action: PlannedFile['action'];
    if (local === undefined) action = 'create';
    else if (local === content) action = 'unchanged';
    else if (
      options.overwrite ||
      (!options['dry-run'] &&
        (await confirm(
          options,
          'Overwrite ' + path + '?',
          '--overwrite or --yes',
        )))
    )
      action = 'overwrite';
    else action = 'skip';
    plan.push({ path, content, action });
  }
  if (options['dry-run']) {
    const dryRun = {
      files: plan.map(({ path, action }) => ({ path, action })),
      css: block
        ? {
            path: cssPath ?? null,
            changed: cssFile ? beforeCss !== afterCss : true,
            content: block,
          }
        : null,
      commands,
    };
    json(options, dryRun);
    print(options, JSON.stringify(dryRun, null, 2));
    return;
  }
  for (const { path, content, action } of plan) {
    if (action === 'create' || action === 'overwrite') {
      await writeProjectFile(cwd, path, content, action === 'overwrite');
    }
    print(
      options,
      path +
        ' (' +
        (action === 'skip' ? 'skipped: modified locally' : action) +
        ')',
    );
  }
  if (cssPath && afterCss !== undefined && beforeCss !== afterCss) {
    await writeProjectFile(cwd, cssPath, afterCss, beforeCss !== undefined);
    print(options, 'Updated ' + cssPath);
  }
  if (block && !cssFile)
    print(options, 'Add this CSS to your project stylesheet:\n' + block);
  for (const command of commands) {
    if (options['no-install']) print(options, manualInstall(command));
    else await install(options, command);
  }
  for (const item of items) if (item.docs) print(options, item.docs);
}

async function indexFiles(
  cwd: string,
  components: string,
  item: IndexItem,
): Promise<boolean[]> {
  return Promise.all(
    item.files.map(
      async (path) =>
        (await readOptional(
          await safeProjectFile(cwd, components + '/' + path),
        )) !== undefined,
    ),
  );
}

export async function list(options: Options) {
  const { cwd } = options;
  const config = await loadConfig(cwd, !options.framework);
  const framework = (options.framework ?? config?.framework) as Framework;
  let components =
    config?.framework === framework ? config.paths.components : undefined;
  if (components === undefined) {
    const shadcn =
      (await readProjectJson(resolve(cwd, 'components.json'))) ?? {};
    const angular = (await readProjectJson(resolve(cwd, 'angular.json'))) ?? {};
    components = (await detectComponents(cwd, framework, shadcn, angular)).path;
  }
  const registry = new Registry(
    registryLocation(options, config),
    cwd,
    framework,
    options.version,
  );
  const result = [];
  for (const item of await registry.list()) {
    const present = await indexFiles(cwd, components, item);
    const installed = !present.some(Boolean)
      ? 'no'
      : present.every(Boolean)
        ? 'yes'
        : 'partial';
    const { name, type, description = '' } = item;
    result.push({ name, type, description, installed });
    print(options, [name, type, description, installed].join('\t'));
  }
  json(options, result);
}

export async function diff(
  options: Options,
  argument?: string,
): Promise<number> {
  const { cwd } = options;
  const config = (await loadConfig(cwd, true))!;
  const registry = new Registry(
    registryLocation(options, config),
    cwd,
    config.framework,
    options.version,
  );
  async function compare(item: RegistryItem) {
    const result = [];
    for (const file of item.files ?? []) {
      const path = targetPath(cwd, config.paths, file);
      const local = await readOptional(await safeProjectFile(cwd, path));
      const patch =
        local === undefined
          ? ''
          : unifiedDiff(path, local, contentFor(config, file));
      result.push({
        path,
        status:
          local === undefined
            ? 'not installed'
            : patch
              ? 'modified'
              : 'up to date',
        ...(patch && { diff: patch }),
      });
    }
    return result;
  }
  let differences = false;
  if (argument) {
    const [item] = await registry.resolve([argument], false);
    const files = await compare(item!);
    differences = files.some((file) => file.status !== 'up to date');
    for (const file of files) {
      if (file.diff) print(options, file.diff.slice(0, -1));
      else if (file.status === 'not installed')
        print(options, file.path + ' (not installed)');
    }
    json(options, files);
  } else {
    const result = [];
    for (const entry of await registry.list()) {
      if (
        !(await indexFiles(cwd, config.paths.components, entry)).some(Boolean)
      )
        continue;
      const [item] = await registry.resolve([entry.url], false);
      const files = await compare(item!);
      const status = files.some((file) => file.status === 'not installed')
        ? 'partially installed'
        : files.some((file) => file.status === 'modified')
          ? 'modified'
          : 'up to date';
      differences ||= status !== 'up to date';
      result.push({ name: entry.name, status });
      print(options, entry.name + ' (' + status + ')');
    }
    json(options, result);
  }
  return differences && options['exit-code'] ? 8 : 0;
}

export function reportError(error: unknown): number {
  const code =
    error instanceof CliError
      ? error.code
      : error instanceof Error &&
          'code' in error &&
          typeof error.code === 'string' &&
          /^E[A-Z]+$/.test(error.code)
        ? 7
        : 1;
  const message = error instanceof Error ? error.message : String(error);
  stderr.write(
    'noir-grid: ' + (code === 1 ? 'Unexpected error: ' : '') + message + '\n',
  );
  if (code === 1 && process.env.DEBUG === 'noir-grid' && error instanceof Error)
    stderr.write(error.stack + '\n');
  return code;
}

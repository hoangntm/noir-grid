import { posix } from 'node:path';
import { CliError, isRecord, projectRelative } from './project.js';
import type { Config } from './project.js';
import type { CssRule, RegistryFile, RegistryItem } from './registry.js';

export function targetPath(
  cwd: string,
  paths: Config['paths'],
  file: RegistryFile,
): string {
  const target = file.target?.replaceAll('\\', '/');
  const components = paths.components;
  const directories = {
    components,
    ui: paths.ui ?? components,
    lib: paths.lib ?? components,
    hooks: paths.hooks ?? components,
  };
  let result;
  if (!target) {
    const directory =
      file.type === 'registry:hook'
        ? directories.hooks
        : file.type === 'registry:lib'
          ? directories.lib
          : components;
    result = directory + '/' + posix.basename(file.path.replaceAll('\\', '/'));
  } else if (target.startsWith('~/')) {
    result = target.slice(2);
  } else {
    const match = /^@(components|ui|lib|hooks)\//.exec(target);
    result = match
      ? directories[match[1] as keyof typeof directories] +
        '/' +
        target.slice(match[0].length)
      : target;
  }
  if (
    /^[A-Za-z]:/.test(result) &&
    posix.sep === '/' &&
    process.platform !== 'win32'
  ) {
    throw new CliError(4, 'Invalid target path: ' + result);
  }
  const path = projectRelative(cwd, result);
  if (path === '.') throw new CliError(4, 'Target must be a file: ' + result);
  return path;
}

export function contentFor(config: Config, file: RegistryFile): string {
  const content = file.content.replace(/\r\n?/g, '\n');
  return config.framework === 'react' && config.rsc === false
    ? content.replace(
        /^(\uFEFF?(?:(?:\s+)|(?:\/\/[^\n]*\n)|(?:\/\*[\s\S]*?\*\/))*)['"]use client['"][ \t]*(?:;[ \t]*\n?|\n|$)/,
        '$1',
      )
    : content;
}

const start = '/* noir-grid:start — managed by @noir-ui/grid, do not edit */';
const end = '/* noir-grid:end */';

function mergeRules(
  target: Map<string, CssRule>,
  rules: Record<string, CssRule>,
) {
  for (const [key, value] of Object.entries(rules)) {
    const current = target.get(key);
    if (isRecord(current) && isRecord(value)) {
      const nested = new Map(Object.entries(current));
      mergeRules(nested, value);
      target.set(key, Object.fromEntries(nested));
    } else {
      target.set(key, value);
    }
  }
}

function renderRules(rules: Map<string, CssRule>, indent = ''): string[] {
  return [...rules].flatMap(([key, value]) =>
    typeof value === 'string'
      ? [indent + key + ': ' + value + ';']
      : [
          indent + key + ' {',
          ...renderRules(new Map(Object.entries(value)), indent + '  '),
          indent + '}',
        ],
  );
}

export function cssBlock(items: RegistryItem[]): string | undefined {
  const rules = new Map<string, CssRule>();
  for (const [mode, selector] of [
    ['theme', '@theme inline'],
    ['light', ':root'],
    ['dark', '.dark'],
  ] as const) {
    for (const item of items) {
      const vars = Object.entries(item.cssVars?.[mode] ?? {});
      if (vars.length) {
        mergeRules(rules, {
          [selector]: Object.fromEntries(
            vars.map(([key, value]) => [
              key.startsWith('--') ? key : '--' + key,
              value,
            ]),
          ),
        });
      }
    }
  }
  for (const item of items) mergeRules(rules, item.css ?? {});
  if (rules.size) return [start, ...renderRules(rules), end].join('\n');
}

export function mergeCss(source: string, block: string): string {
  const first = source.indexOf(start);
  const last = source.indexOf(end);
  if (first === -1 && last === -1) {
    const separator =
      !source || source.endsWith('\n\n')
        ? ''
        : source.endsWith('\n')
          ? '\n'
          : '\n\n';
    return source + separator + block + '\n';
  }
  if (
    first === -1 ||
    last < first ||
    source.indexOf(start, first + start.length) !== -1 ||
    source.indexOf(end, last + end.length) !== -1
  ) {
    throw new CliError(3, 'Invalid managed noir-grid CSS markers');
  }
  return source.slice(0, first) + block + source.slice(last + end.length);
}

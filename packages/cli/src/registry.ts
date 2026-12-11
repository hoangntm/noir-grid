import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import {
  canonicalBase,
  CliError,
  isRecord,
  readOptional,
  record,
  string,
  strings,
} from './project.js';
import type { Data, Framework } from './project.js';

const itemTypes = new Set([
  'registry:lib',
  'registry:block',
  'registry:component',
  'registry:ui',
  'registry:hook',
  'registry:theme',
  'registry:page',
  'registry:file',
  'registry:style',
  'registry:base',
  'registry:font',
  'registry:item',
]);
const validName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isHttp = (address: string) => /^https?:\/\//i.test(address);

export interface RegistryFile {
  path: string;
  type: string;
  content: string;
  target?: string;
}

export type CssRule = string | { [selector: string]: CssRule };

export interface RegistryItem {
  name: string;
  type: string;
  files?: RegistryFile[];
  cssVars?: {
    theme?: Record<string, string>;
    light?: Record<string, string>;
    dark?: Record<string, string>;
  };
  css?: Record<string, CssRule>;
  dependencies?: string[];
  devDependencies?: string[];
  registryDependencies?: string[];
  docs?: string;
}

export interface IndexItem {
  name: string;
  type: string;
  title?: string;
  description?: string;
  url: string;
  files: string[];
  dependencies: string[];
  registryDependencies: string[];
}

function file(value: unknown): value is RegistryFile {
  if (
    !isRecord(value) ||
    !string(value.path) ||
    typeof value.type !== 'string' ||
    !itemTypes.has(value.type) ||
    typeof value.content !== 'string'
  )
    return false;
  return value.type === 'registry:file' || value.type === 'registry:page'
    ? Boolean(string(value.target))
    : value.target === undefined || Boolean(string(value.target));
}

function cssRule(value: unknown): value is CssRule {
  return (
    typeof value === 'string' ||
    (isRecord(value) && Object.values(value).every(cssRule))
  );
}

function dependencies(value: Data): boolean {
  return ['dependencies', 'devDependencies', 'registryDependencies'].every(
    (key) => value[key] === undefined || strings(value[key]),
  );
}

function validCssVars(value: unknown): boolean {
  return (
    value === undefined ||
    (isRecord(value) &&
      [value.theme, value.light, value.dark].every(
        (part) =>
          part === undefined ||
          (isRecord(part) &&
            Object.values(part).every((entry) => typeof entry === 'string')),
      ))
  );
}

function validateItem(
  value: unknown,
  framework: Framework,
  address: string,
): RegistryItem {
  if (
    !isRecord(value) ||
    !validName.test(string(value.name) ?? '') ||
    !itemTypes.has(string(value.type) ?? '') ||
    !dependencies(value) ||
    (value.files !== undefined &&
      (!Array.isArray(value.files) || !value.files.every(file))) ||
    (value.docs !== undefined && typeof value.docs !== 'string') ||
    (value.css !== undefined &&
      (!isRecord(value.css) || !Object.values(value.css).every(cssRule))) ||
    !validCssVars(value.cssVars)
  ) {
    throw new CliError(4, 'Invalid registry item at ' + address);
  }
  if (record(value.meta).framework !== framework) {
    throw new CliError(
      4,
      'Registry framework mismatch at ' +
        address +
        ' (expected ' +
        framework +
        ')',
    );
  }
  return value as unknown as RegistryItem;
}

function indexItem(value: unknown): value is IndexItem {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.type === 'string' &&
    typeof value.url === 'string' &&
    value.url.length > 0 &&
    strings(value.files) &&
    strings(value.registryDependencies) &&
    strings(value.dependencies) &&
    (value.title === undefined || typeof value.title === 'string') &&
    (value.description === undefined || typeof value.description === 'string')
  );
}

function catalogue(value: unknown): value is { items: IndexItem[] } {
  return (
    isRecord(value) &&
    typeof value.registry === 'string' &&
    isRecord(value.packages) &&
    Object.values(value.packages).every(
      (version) => typeof version === 'string',
    ) &&
    Array.isArray(value.items) &&
    value.items.every(indexItem)
  );
}

export function rebase(address: string, base: string): string {
  return address === canonicalBase || address.startsWith(canonicalBase + '/')
    ? base + address.slice(canonicalBase.length)
    : address;
}

function asUrl(location: string, cwd: string): string {
  try {
    if (isHttp(location) || location.startsWith('file:'))
      return new URL(location).href;
    if (location.includes('://')) throw new Error('unsupported protocol');
    return pathToFileURL(resolve(cwd, location)).href;
  } catch {
    throw new CliError(4, 'Invalid registry address: ' + location);
  }
}

type ReadJson = (url: string) => Promise<unknown>;

export class Registry {
  readonly base: string;

  constructor(
    location: string,
    private readonly cwd: string,
    readonly framework: Framework,
    version: string,
    private readonly read: ReadJson = (url) => fetchJson(url, version),
  ) {
    const url = new URL(asUrl(location, cwd));
    if (url.search || url.hash)
      throw new CliError(
        4,
        'Registry base cannot contain a query or fragment: ' + location,
      );
    this.base = url.href.replace(/\/+$/, '');
  }

  private url(argument: string): string {
    if (isHttp(argument) || argument.startsWith('file:'))
      return asUrl(rebase(argument, this.base), this.cwd);
    if (/^\.\.?[/\\]/.test(argument) || isAbsolute(argument))
      return asUrl(argument, this.cwd);
    if (!validName.test(argument))
      throw new CliError(2, 'Invalid registry item argument: ' + argument);
    return this.base + '/' + this.framework + '/' + argument + '.json';
  }

  async resolve(
    arguments_: string[],
    includeDependencies = true,
  ): Promise<RegistryItem[]> {
    const found: RegistryItem[] = [];
    const visited = new Set<string>();
    const visit = async (address: string) => {
      if (visited.has(address)) return;
      visited.add(address);
      const item = validateItem(
        await this.read(address),
        this.framework,
        address,
      );
      if (includeDependencies) {
        for (const dependency of item.registryDependencies ?? []) {
          if (!isHttp(dependency)) {
            throw new CliError(
              4,
              'Unsupported registry dependency ' +
                dependency +
                '. Use the shadcn CLI for this item.',
            );
          }
          await visit(this.url(dependency));
        }
      }
      found.push(item);
    };
    for (const argument of arguments_) await visit(this.url(argument));
    return found;
  }

  async list(): Promise<IndexItem[]> {
    const data = record(await this.read(this.base + '/index.json'));
    if (typeof data.version === 'number' && data.version !== 1)
      throw new CliError(
        4,
        'Unsupported registry index version: ' + data.version,
      );
    const { react, angular } = record(data.frameworks);
    if (
      data.version !== 1 ||
      typeof data.$schema !== 'string' ||
      data.name !== 'noir-grid' ||
      typeof data.homepage !== 'string' ||
      !catalogue(react) ||
      !catalogue(angular)
    ) {
      throw new CliError(4, 'Invalid registry index for ' + this.framework);
    }
    return (this.framework === 'react' ? react : angular).items;
  }
}

async function fetchJson(url: string, version: string): Promise<unknown> {
  let content: string | undefined;
  if (url.startsWith('file:')) {
    try {
      content = await readOptional(fileURLToPath(url));
    } catch (error) {
      throw new CliError(
        4,
        'Cannot read registry file ' + url + ': ' + String(error),
      );
    }
    if (content === undefined)
      throw new CliError(4, 'Registry file not found: ' + url);
  } else {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await delay(250 * 2 ** (attempt - 1));
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(15_000),
          headers: {
            Accept: 'application/json',
            'User-Agent': 'noir-grid-cli/' + version,
          },
        });
        if (response.ok) {
          content = await response.text();
          break;
        }
        await response.body?.cancel();
        if (response.status >= 500 && attempt < 2) continue;
        throw new CliError(
          4,
          'Registry returned HTTP ' + response.status + ' for ' + url,
        );
      } catch (error) {
        if (attempt === 2 || error instanceof CliError) {
          throw error instanceof CliError
            ? error
            : new CliError(
                4,
                'Could not fetch registry item from ' +
                  url +
                  ': ' +
                  String(error),
              );
        }
      }
    }
  }
  try {
    return JSON.parse(content ?? '');
  } catch {
    throw new CliError(4, 'Invalid registry JSON at ' + url);
  }
}

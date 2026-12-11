import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, posix, relative, resolve, sep } from 'node:path';
import { stdout } from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv from 'ajv';
import ts from 'typescript';

const registryDir = fileURLToPath(new URL('.', import.meta.url));
const site = 'https://grid.noir.io.vn';
const canonicalBase = site + '/r';
const shadcn = 'https://ui.shadcn.com/schema/';
const itemName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    'base-url': { type: 'string', default: canonicalBase },
    'dependency-spec': { type: 'string' },
    fixtures: { type: 'boolean' },
  },
});
const out = resolve(values.out ?? resolve(registryDir, '../apps/web/public'));
const base = values['base-url'].replace(/\/+$/, '');
const baseUrl = new URL(base);
if (!/^https?:$/.test(baseUrl.protocol) || baseUrl.search || baseUrl.hash)
  throw new Error('Expected an HTTP(S) --base-url');
if (values.fixtures && !values.out)
  throw new Error('--fixtures requires an explicit --out');
const overrides = new Map();
for (const entry of values['dependency-spec']?.split(',') ?? []) {
  const match = /^(react|angular)=(.+)$/.exec(entry);
  if (!match)
    throw new Error('Expected --dependency-spec react=<spec>,angular=<spec>');
  overrides.set(match[1], match[2]);
}

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
// The upstream draft URI uses HTTPS; draft-07 is bundled under its HTTP ID.
ajv.addMetaSchema(
  ajv.getSchema('http://json-schema.org/draft-07/schema#').schema,
  'https://json-schema.org/draft-07/schema',
);
for (const file of ['registry-item.json', 'registry.json']) {
  ajv.addSchema(
    await readJson(resolve(registryDir, 'schema/vendor', file)),
    shadcn + file,
  );
}
const schemas = {};
for (const name of ['index', 'noir-grid']) {
  schemas[name] = await readJson(
    resolve(registryDir, 'schema', name + '.schema.json'),
  );
  ajv.addSchema(schemas[name]);
}

function validate(schema, data, path) {
  if (!ajv.validate(schema, data))
    throw new Error(path + ': schema validation failed: ' + ajv.errorsText());
}

const scriptExtensions = [
  '.ts',
  '.tsx',
  '.d.ts',
  '.js',
  '.jsx',
  '.mts',
  '.d.mts',
  '.mjs',
  '.cts',
  '.d.cts',
  '.cjs',
];
const jsSubstitutions = {
  '.js': ['.ts', '.tsx', '.d.ts', '.js'],
  '.jsx': ['.tsx', '.jsx'],
  '.mjs': ['.mts', '.d.mts', '.mjs'],
  '.cjs': ['.cts', '.d.cts', '.cjs'],
};

function findModule(files, path) {
  const extension = posix.extname(path);
  const substitutions =
    Object.hasOwn(jsSubstitutions, extension) && jsSubstitutions[extension];
  if (substitutions) {
    const stem = path.slice(0, -extension.length);
    for (const suffix of substitutions) {
      const file = files.get(stem + suffix);
      if (file) return { file, suffix, extension };
    }
    return;
  }
  if (files.has(path)) return { file: files.get(path) };
  for (const suffix of scriptExtensions) {
    const file = files.get(path + suffix);
    if (file) return { file, suffix, extension: '' };
  }
}

const installPrefix = '@components/';
const targetPattern = /^noir-grid\/[A-Za-z0-9][A-Za-z0-9._-]*$/;

function collectFiles(sourceItems, manifestPath) {
  const sources = new Map();
  const targets = new Map();
  const perItem = new Map();
  for (const [name, item] of sourceItems) {
    const files = [];
    for (const file of item.files ?? []) {
      const path = posix.normalize(file.path);
      if (
        posix.isAbsolute(path) ||
        path === '..' ||
        path.startsWith('../') ||
        path.includes('\\') ||
        sources.has(path)
      ) {
        throw new Error(
          manifestPath + ': invalid or duplicate source path ' + file.path,
        );
      }
      if (
        !file.target ||
        !file.target.startsWith(installPrefix) ||
        !targetPattern.test(file.target.slice(installPrefix.length)) ||
        posix.extname(path) !== posix.extname(file.target)
      ) {
        throw new Error(
          manifestPath +
            ': invalid install target for ' +
            file.path +
            '; expected @components/noir-grid/<file> with the source extension',
        );
      }
      const installed = file.target.slice(installPrefix.length);
      const key = installed.toLowerCase();
      if (targets.has(key))
        throw new Error(
          manifestPath + ': duplicate install target ' + file.target,
        );
      const entry = { file, path, installed, name };
      sources.set(path, entry);
      targets.set(key, entry);
      files.push(entry);
    }
    perItem.set(name, files);
  }
  return {
    sources,
    targets: new Map(
      [...targets.values()].map((entry) => [entry.installed, entry]),
    ),
    perItem,
  };
}

function rewriteImports(
  content,
  path,
  entry,
  framework,
  adapter,
  files,
  dependencies,
) {
  const source = ts.createSourceFile(
    path,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const edits = [];
  const packages =
    framework === 'react'
      ? [adapter, 'react']
      : [adapter, '@angular/core', '@angular/common'];
  function visit(node) {
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      specifier = node.moduleReference.expression;
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument)
    ) {
      specifier = node.argument.literal;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require'))
    ) {
      specifier = node.arguments[0];
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const name = specifier.text;
      const prefix = '@/registry/' + framework + '/';
      const targetDir = posix.dirname(entry.installed);
      const verifyInstalled = (relativeImport) => {
        const path = posix.normalize(posix.join(targetDir, relativeImport));
        const resolved = findModule(files.targets, path);
        if (!resolved || !dependencies.has(resolved.file.name)) {
          throw new Error(
            entry.path +
              ': import ' +
              name +
              ' has no installed file in the declared dependency graph',
          );
        }
        return resolved.file;
      };
      if (name.startsWith(prefix)) {
        const path = name.slice(prefix.length);
        const owner = path.split('/')[0];
        const resolved =
          path === posix.normalize(path) && findModule(files.sources, path);
        if (
          !resolved ||
          owner !== resolved.file.name ||
          !dependencies.has(owner)
        ) {
          throw new Error(
            entry.path +
              ': import ' +
              name +
              ' has no source file in the declared dependency graph',
          );
        }
        const installed = posix.basename(resolved.file.installed);
        if (resolved.suffix && !installed.endsWith(resolved.suffix)) {
          throw new Error(
            entry.path +
              ': install target changes the module extension for ' +
              name,
          );
        }
        const target = resolved.suffix
          ? installed.slice(0, -resolved.suffix.length) + resolved.extension
          : installed;
        const replacement = './' + target;
        if (verifyInstalled(replacement) !== resolved.file) {
          throw new Error(
            entry.path +
              ': rewritten import ' +
              replacement +
              ' resolves to the wrong file for ' +
              name,
          );
        }
        edits.push([
          specifier.getStart(source) + 1,
          specifier.getEnd() - 1,
          replacement,
        ]);
      } else if (/^\.\.?\//.test(name)) {
        const sourcePath = posix.join(posix.dirname(entry.path), name);
        const resolved = findModule(files.sources, sourcePath);
        if (resolved?.file !== verifyInstalled(name)) {
          throw new Error(
            entry.path +
              ': relative import ' +
              name +
              ' resolves to a different file after installation',
          );
        }
      } else if (!packages.includes(name)) {
        throw new Error(entry.path + ': forbidden import ' + name);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  for (const [start, end, replacement] of edits.reverse()) {
    content = content.slice(0, start) + replacement + content.slice(end);
  }
  return content.replace(/\r\n?/g, '\n');
}

function assertInside(root, path) {
  const rel = relative(root, path);
  if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) {
    throw new Error(
      'Source file must be inside its manifest directory: ' + path,
    );
  }
}

const outputs = new Map();
const index = {
  $schema: site + '/schema/index.json',
  version: 1,
  name: 'noir-grid',
  homepage: site,
  frameworks: {},
};
for (const framework of ['react', 'angular']) {
  const sourceDir = resolve(
    registryDir,
    values.fixtures ? '__fixtures__' : '.',
    framework,
  );
  const manifestPath = resolve(sourceDir, 'registry.json');
  const manifestUrl = canonicalBase + '/' + framework;
  const { name: adapter, version } = await readJson(
    resolve(registryDir, '../packages', framework, 'package.json'),
  );
  const manifest = await readJson(manifestPath);
  validate(shadcn + 'registry.json', manifest, manifestPath);
  if (
    manifest.name !== 'noir-grid-' + framework ||
    !manifest.homepage ||
    manifest.$schema !== shadcn + 'registry.json' ||
    !Array.isArray(manifest.items) ||
    manifest.include
  ) {
    throw new Error(
      manifestPath + ': expected an inline, framework-specific root manifest',
    );
  }
  const sourceItems = new Map();
  for (const item of manifest.items) {
    if (
      !itemName.test(item.name) ||
      item.name === 'registry' ||
      sourceItems.has(item.name) ||
      item.meta?.framework !== framework
    ) {
      throw new Error(
        manifestPath + ': invalid or duplicate item ' + item.name,
      );
    }
    sourceItems.set(item.name, item);
  }

  const closures = new Map();
  const active = new Set();
  const itemUrls = new Map(
    [...sourceItems.keys()].map((name) => [
      manifestUrl + '/' + name + '.json',
      name,
    ]),
  );
  function checkDependencies(name) {
    if (closures.has(name)) return closures.get(name);
    if (active.has(name))
      throw new Error(manifestPath + ': dependency cycle through ' + name);
    active.add(name);
    const closure = new Set([name]);
    for (const dependency of sourceItems.get(name).registryDependencies ?? []) {
      const child = itemUrls.get(dependency);
      if (!child)
        throw new Error(
          manifestPath + ': ' + name + ' has invalid dependency ' + dependency,
        );
      for (const dependency of checkDependencies(child))
        closure.add(dependency);
    }
    active.delete(name);
    closures.set(name, closure);
    return closure;
  }
  for (const name of sourceItems.keys()) checkDependencies(name);

  const files = collectFiles(sourceItems, manifestPath);
  const publishedItems = [];
  const catalogueItems = [];
  for (const [name, source] of sourceItems) {
    const rewrite = (value) =>
      value.startsWith(canonicalBase + '/')
        ? base + value.slice(canonicalBase.length)
        : value;
    const token = '{{' + framework.toUpperCase() + '_VERSION}}';
    const dependency = (value) =>
      value.replaceAll(token, () => overrides.get(framework) ?? '^' + version);
    const item = {
      $schema: shadcn + 'registry-item.json',
      ...source,
      ...(source.dependencies && {
        dependencies: source.dependencies.map(dependency),
      }),
      ...(source.devDependencies && {
        devDependencies: source.devDependencies.map(dependency),
      }),
      ...(source.registryDependencies && {
        registryDependencies: source.registryDependencies.map(rewrite),
      }),
    };
    if (source.files) {
      const sourceRoot = await realpath(sourceDir);
      item.files = await Promise.all(
        files.perItem.get(name).map(async (entry) => {
          const path = resolve(sourceDir, entry.path);
          assertInside(sourceDir, path);
          assertInside(sourceRoot, await realpath(path));
          return {
            ...entry.file,
            content: rewriteImports(
              await readFile(path, 'utf8'),
              path,
              entry,
              framework,
              adapter,
              files,
              closures.get(name),
            ),
          };
        }),
      );
    }
    const path = 'r/' + framework + '/' + name + '.json';
    validate(shadcn + 'registry-item.json', item, path);
    outputs.set(path, item);
    publishedItems.push({
      ...item,
      ...(item.files && {
        files: item.files.map((file) => ({ ...file, content: undefined })),
      }),
    });
    catalogueItems.push({
      name,
      type: item.type,
      title: item.title,
      description: item.description,
      url: rewrite(manifestUrl + '/' + name + '.json'),
      registryDependencies: item.registryDependencies ?? [],
      dependencies: item.dependencies ?? [],
      files: files.perItem.get(name).map((entry) => entry.installed),
    });
  }
  const path = 'r/' + framework + '/registry.json';
  const published = { ...manifest, items: publishedItems };
  validate(shadcn + 'registry.json', published, path);
  outputs.set(path, published);
  index.frameworks[framework] = {
    registry: rewriteRegistryUrl(manifestUrl + '/registry.json'),
    packages: { [adapter]: version },
    items: catalogueItems,
  };
}

function rewriteRegistryUrl(url) {
  return base + url.slice(canonicalBase.length);
}

validate(
  site + '/schema/index.json',
  JSON.parse(JSON.stringify(index)),
  'r/index.json',
);
outputs.set('r/index.json', index);
for (const [name, schema] of Object.entries(schemas))
  outputs.set('schema/' + name + '.json', schema);

await rm(resolve(out, 'r'), { recursive: true, force: true });
await Promise.all(
  [...outputs].map(async ([name, data]) => {
    const path = resolve(out, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(data, null, 2) + '\n');
  }),
);
const count = Object.values(index.frameworks).reduce(
  (sum, result) => sum + result.items.length,
  0,
);
stdout.write(
  `Validated and built ${count} registry items, 2 manifests and 1 index.\n`,
);

import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, posix, relative, resolve, sep } from 'node:path';
import { stdout } from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';

// Reuse the workspace's lockfile-pinned copy rather than add an importer.
const require = createRequire(import.meta.url);
const Ajv = createRequire(require.resolve('eslint'))('ajv');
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
const ajv = new Ajv({ allErrors: true, schemaId: 'auto' });
// The upstream draft URI uses HTTPS; draft-07 is bundled under its HTTP ID.
ajv.addSchema(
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
    throw new Error(path + ': ' + ajv.errorsText());
}

function rewriteImports(content, path, framework, adapter) {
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
      const parts = name.slice(prefix.length).split('/');
      if (
        name.startsWith(prefix) &&
        parts.length === 2 &&
        parts.every(
          (part) => /^[\w.-]+$/.test(part) && part !== '.' && part !== '..',
        )
      ) {
        edits.push([
          specifier.getStart(source) + 1,
          specifier.getEnd() - 1,
          './' + parts[1],
        ]);
      } else if (!packages.includes(name) && !/^\.\.?\//.test(name)) {
        throw new Error(path + ': forbidden import ' + name);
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

  const complete = new Set();
  const active = new Set();
  const itemUrls = new Map(
    [...sourceItems.keys()].map((name) => [
      manifestUrl + '/' + name + '.json',
      name,
    ]),
  );
  function checkDependencies(name) {
    if (complete.has(name)) return;
    if (active.has(name))
      throw new Error(manifestPath + ': dependency cycle through ' + name);
    active.add(name);
    for (const dependency of sourceItems.get(name).registryDependencies ?? []) {
      const child = itemUrls.get(dependency);
      if (!child)
        throw new Error(
          manifestPath + ': ' + name + ' has invalid dependency ' + dependency,
        );
      checkDependencies(child);
    }
    active.delete(name);
    complete.add(name);
  }
  for (const name of sourceItems.keys()) checkDependencies(name);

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
        source.files.map(async (file) => {
          const path = resolve(sourceDir, file.path);
          assertInside(sourceDir, path);
          assertInside(sourceRoot, await realpath(path));
          return {
            ...file,
            content: rewriteImports(
              await readFile(path, 'utf8'),
              path,
              framework,
              adapter,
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
      files: (item.files ?? []).map((file) =>
        file.target?.startsWith('@components/')
          ? file.target.slice('@components/'.length)
          : posix.basename(file.path.replaceAll('\\', '/')),
      ),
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

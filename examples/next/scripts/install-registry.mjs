import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const output = mkdtempSync(join(tmpdir(), 'noir-grid-next-'));
const destination = new URL('../components/noir-grid/', import.meta.url);
const readItem = (name) =>
  JSON.parse(readFileSync(join(output, 'r/react', `${name}.json`), 'utf8'));
const rules = (entries) =>
  Object.entries(entries)
    .map(([key, value]) =>
      typeof value === 'string'
        ? `${key}: ${value};\n`
        : `${key} {\n${rules(value)}}\n`,
    )
    .join('');
const variables = (entries) =>
  Object.fromEntries(
    Object.entries(entries).map(([key, value]) => [`--${key}`, value]),
  );

try {
  execFileSync(process.execPath, [
    fileURLToPath(new URL('../../../registry/build.mjs', import.meta.url)),
    '--out',
    output,
  ]);
  mkdirSync(destination, { recursive: true });
  const installed = new Set();
  function install(name) {
    if (installed.has(name)) return;
    const item = readItem(name);
    for (const dependency of item.registryDependencies ?? [])
      install(basename(dependency, '.json'));
    for (const { target, content } of item.files ?? []) {
      writeFileSync(new URL(basename(target), destination), content);
    }
    if (item.cssVars) {
      const { theme, light, dark } = item.cssVars;
      writeFileSync(
        new URL(`${name}.css`, destination),
        rules({
          '@theme inline': variables(theme),
          ':root': variables(light),
          '.dark': variables(dark),
          ...item.css,
        }),
      );
    }
    installed.add(name);
  }
  install('dashboard');
} finally {
  rmSync(output, { recursive: true, force: true });
}

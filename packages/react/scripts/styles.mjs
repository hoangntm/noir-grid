import { readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';

const paths = ['../../../docs/design/grid-theme.css', '../src/components.css'];
const sheets = await Promise.all(
  paths.map((path) => readFile(new URL(path, import.meta.url), 'utf8')),
);
await writeFile(
  new URL('../dist/styles.css', import.meta.url),
  sheets.join('\n'),
);

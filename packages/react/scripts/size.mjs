import console from 'node:console';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const entry = new URL('../dist/index.js', import.meta.url);
const source = await readFile(entry, 'utf8');
if (!/^['"]use client['"];/.test(source))
  throw new Error('Missing use client directive');

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(entry)],
  external: ['@noir-ui/grid-core', 'react', 'react-dom'],
  define: { 'process.env.NODE_ENV': '"production"' },
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  write: false,
});
const size = gzipSync(outputFiles[0].contents, { level: 9 }).length;
const limit = 7000;
console.log(
  `Full grid-react entry excluding core and React peers | ${size} bytes min+gzip | limit < ${limit} bytes`,
);
if (size >= limit) process.exitCode = 1;

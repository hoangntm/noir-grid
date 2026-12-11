import console from 'node:console';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
if (Object.keys(manifest.dependencies ?? {}).length > 0) {
  throw new Error('Grid core must have zero runtime dependencies');
}
const { outputFiles } = await build({
  entryPoints: [manifest.exports['.'].default],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  write: false,
});
const size = gzipSync(outputFiles[0].contents, { level: 9 }).length;
const limit = 8000;
console.log(
  `Full grid-core entry | ${size} bytes min+gzip | limit < ${limit} bytes`,
);
if (size >= limit) process.exitCode = 1;

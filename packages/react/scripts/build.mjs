import { rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('dist', { recursive: true, force: true });
await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  external: ['@noir-ui/grid-core', 'react', 'react-dom'],
  target: 'es2022',
  // Trailing underscores mark internal adapter properties. Public keys stay intact.
  mangleProps: /_$/,
});

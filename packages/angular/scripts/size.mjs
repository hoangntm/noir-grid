import { build } from 'esbuild';

await build({
  entryPoints: ['dist/fesm2022/noir-ui-grid-angular.mjs'],
  outfile: '.turbo/size/angular.mjs',
  bundle: true,
  packages: 'external',
  format: 'esm',
  minify: true,
  target: 'es2022',
});

import { build } from 'esbuild';

await build({
  entryPoints: ['dist/fesm2022/noir-ui-grid-angular.mjs'],
  outfile: '.turbo/size/angular.mjs',
  bundle: true,
  external: ['@angular/core', '@angular/common', '@noir-ui/grid-core'],
  format: 'esm',
  minify: true,
  target: 'es2022',
});

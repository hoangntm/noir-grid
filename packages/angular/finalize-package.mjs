import { globSync, readFileSync, writeFileSync } from 'node:fs';

const manifestPath = 'dist/package.json';
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

// ng-packagr adds tslib even when the ES2022 output does not import it.
for (const bundle of globSync('dist/**/*.mjs')) {
  if (/['"]tslib(?:\/[^'"]*)?['"]/.test(readFileSync(bundle, 'utf8'))) {
    throw new Error(`The Angular build imports tslib in ${bundle}.`);
  }
}

delete manifest.dependencies?.tslib;
const coreManifest = JSON.parse(readFileSync('../core/package.json', 'utf8'));
manifest.dependencies[coreManifest.name] = '^' + coreManifest.version;
delete manifest.publishConfig.directory;
delete manifest.main;
manifest.types = './index.d.ts';
manifest.exports['./styles.css'] = './styles.css';
if (Object.keys(manifest.publishConfig).length === 0) {
  delete manifest.publishConfig;
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

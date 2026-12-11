# @noir-ui/grid-core

The DOM-independent grid engine provides responsive layouts, pointer and keyboard
previews, history, and persistence. The public contract is documented in
[API.md](../../docs/spec/API.md).

## Engineering checks

- `pnpm test --coverage` enforces 90% lines, branches, functions, and statements
  for the core source.
- `pnpm --filter @noir-ui/grid-core bench` measures the p95 of 1,000 drag updates
  after 400 warm-up frames on a dense 200-item, 12-column grid. Ten percent of
  items are static. Every measured frame displaces a collider and compacts
  the preview. Both vertical and horizontal runs must finish below 2 ms p95
  locally. CI uses a 4 ms ceiling to allow for shared runner performance.
- `pnpm --filter @noir-ui/grid-core build` followed by
  `pnpm --filter @noir-ui/grid-core size` checks the full published ESM entry
  against an 8,000-byte minified and gzipped limit. esbuild bundles and minifies
  every export, and Node's gzip measures it without a separate size-limit
  dependency.

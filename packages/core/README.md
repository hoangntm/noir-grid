# @noir-ui/grid-core

The DOM-independent grid engine provides responsive layouts, pointer and keyboard
previews, history, and persistence. The public contract is documented in
[API.md](../../docs/spec/API.md).

## Engineering checks

- `pnpm test --coverage` enforces 90% lines, branches, functions, and statements
  for the core source.
- `pnpm --filter @noir-ui/grid-core bench` measures 1,000 updates after 400
  warm-up frames on a dense 200-item, 12-column grid with 10% static items.
  The cell, pointer and position drag workloads and the pointer resize
  workload all displace a collider and compact the preview. The local limits
  are 2 ms p95 for updates, 16 ms for the sparse keyboard step and 5 ms for
  normalization of 200 overlapping items. CI doubles those limits for shared
  runners. The 100- and 400-item normalization runs expose scaling.
- `pnpm --filter @noir-ui/grid-core build` followed by
  `pnpm --filter @noir-ui/grid-core size` checks the full published ESM entry
  against an 11,000-byte minified and gzipped limit. esbuild bundles a consumer
  entry that imports and retains the package namespace. Node's gzip measures
  the result without a separate size-limit dependency.

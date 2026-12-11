# noir-grid

Accessible drag-and-drop dashboard grids for React and Angular. The open-source CLI copies components into your project so you own the code.

**Status: pre-alpha.** The workspace and package skeletons are in place.

- [Product requirements](docs/spec/PRD.md)
- [Package and API specification](docs/spec/API.md)
- [Registry and CLI specification](docs/spec/REGISTRY.md)
- [Open questions](docs/spec/OPEN_QUESTIONS.md)

## Development

Use Node 24 from `.nvmrc` and the pnpm version declared in `package.json`.

```sh
pnpm install
pnpm build
pnpm test
pnpm lint
pnpm typecheck
pnpm exec playwright install chromium
pnpm e2e
```

Use `pnpm format` to format source and `pnpm --filter @noir-ui/grid-web dev` to preview the site locally.

[MIT license](LICENSE)

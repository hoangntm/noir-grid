# noir-grid registry

The [registry specification](../docs/spec/REGISTRY.md) defines source manifests,
file targets, and the published JSON contract. Each framework can have an empty
`items` array until its component sources are ready.

- `pnpm build` publishes the validated registry and CLI schemas in `apps/web/dist`.
- `pnpm registry:build` generates local assets in `apps/web/public`. Pass
  `--out <dir>` to choose a different asset directory. The builder owns its
  output's `r/` tree and replaces it on every successful validation.
- `pnpm registry:build --fixtures --out <dir>` builds the test-only items.
  The website build publishes only the framework manifests and their real items.
- `--base-url <url>` changes the published item, dependency, and framework
  manifest URLs. `--dependency-spec react=<spec>,angular=<spec>` overrides the
  adapter versions injected into manifest tokens.

Validation uses the [vendored shadcn schemas](schema/vendor/README.md), the
project's index schema, and the Ajv already pinned through workspace ESLint.
The CLI ships with zero runtime dependencies.

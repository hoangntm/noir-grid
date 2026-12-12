# noir-grid — Registry & CLI Specification

| | |
|---|---|
| Status | Draft for 🚦 G0 gate review |
| Date | 2026-12-11 |
| Implemented by | G4a/G4b (registry sources), G5 (registry build + CLI), G5b (CLI e2e) |
| Related | [`API.md`](./API.md), [`PRD.md`](./PRD.md), [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md) |

The key words **MUST**, **SHOULD** and **MAY** follow RFC 2119.

---

## 1. shadcn schema baseline (checked online)

| Source | Value |
|---|---|
| `https://ui.shadcn.com/schema/registry.json` | Fetched 2026-12-11. JSON Schema draft-07. Server `last-modified: Tue, 08 Dec 2026 01:13:24 GMT`, `etag "8d06a3e6e28064f5528c0db98d26130b"` (registry-item schema) |
| `https://ui.shadcn.com/schema/registry-item.json` | Fetched 2026-12-11 (same deploy) |
| Docs read | `/docs/registry/registry-json`, `/docs/registry/registry-item-json`, `/docs/registry/getting-started`, `/docs/registry/namespace` (Markdown versions, 2026-12-11) |
| `shadcn` CLI on npm | **4.24.1** (`latest` on 2026-12-11) |
| Import transformer inspected | `@shadcn/registry@0.3.1`, `dist/transformers/transform-import.js` |

Facts from that baseline that this spec depends on:

1. **`registry.json`** has `$schema`, `name` and `homepage` (required at the root), optional `include` (relative paths to other `registry.json` files), and `items` (each one a registry-item). Either `items` or `include` is required. **Item names must be unique across the resolved registry.**
2. **registry-item** requires `name` and `type`. The `type` enum is `registry:lib | block | component | ui | hook | theme | page | file | style | base | font | item`. Optional fields: `title`, `description`, `author`, `dependencies`, `devDependencies`, `registryDependencies`, `files[]` (`path`, `content`, `type`, `target`; `target` is required for `registry:file`/`registry:page`), `tailwind` (deprecated, v3 only), `cssVars` (`theme`, `light`, `dark`), `css`, `envVars`, `meta` (free-form object), `docs` (Markdown shown after install), `categories`, plus style/base/font-only fields.
3. **`files[].target` placeholders** `@components/`, `@ui/`, `@lib/`, `@hooks/` resolve to the matching `aliases.*` directory in the user's `components.json`, whatever import prefix the project uses. `~/` means the project root.
4. **`registryDependencies`** entries can be: a bare name (resolves to **shadcn's own** registry), `@namespace/name`, `owner/repo/name`, a full URL, or a local path. → Our items MUST use **full URLs**.
5. **Import rewriting.** Relative specifiers (`./x`, `../x`) are left alone. `@/registry/<style>/{ui,components,lib,hooks}/…` and `@/{components,lib,hooks}/…` are rewritten to the user's aliases. Remote installs also map bare `@/` to `@/registry/new-york/`. Package imports (`@noir-ui/grid-react`) are untouched.
6. The CLI sends `Accept: application/vnd.shadcn.v1+json, application/json;q=0.9` and `User-Agent: shadcn`. `shadcn build` writes `public/r/<name>.json` plus a flattened `registry.json`.

If shadcn changes any of these, G5 updates this section, and the weekly compatibility job (§8.4) catches it.

---

## 2. Repository layout

```
registry/
  react/
    registry.json                 # shadcn registry manifest (React)
    grid/grid.tsx
    grid-item/grid-item.tsx
    drag-handle/drag-handle.tsx
    resize-handle/resize-handle.tsx
    grid-placeholder/grid-placeholder.tsx
    widget-card/widget-card.tsx
    toolbox/toolbox.tsx
    layout-persist/use-layout-persist.ts
    dashboard/dashboard.tsx
    grid-theme/                    # no source files (cssVars/css only); README.md for maintainers
  angular/
    registry.json                 # shadcn-schema registry manifest (Angular)
    grid/grid.ts
    grid-item/grid-item.ts
    drag-handle/drag-handle.ts
    resize-handle/resize-handle.ts
    grid-placeholder/grid-placeholder.ts
    widget-card/widget-card.ts
    toolbox/toolbox.ts
    layout-persist/layout-persist.ts
    dashboard/dashboard.ts
    grid-theme/
  schema/
    noir-grid.schema.json         # JSON Schema of noir-grid.json (published at /schema/noir-grid.json)
    index.schema.json             # JSON Schema of /r/index.json (published at /schema/index.json)
    vendor/registry.json          # pinned copy of the shadcn schemas used by the build validator
    vendor/registry-item.json
  tsconfig.json                   # typechecks registry sources; paths: "@/registry/*" → "./*"
```

**Why two manifests instead of one.** Both frameworks have an item called `grid`, and shadcn requires item names to be unique within one resolved registry (§1.1). So each framework is its own shadcn-schema registry (`noir-grid-react`, `noir-grid-angular`). `/r/index.json` (§6.3) is the cross-framework catalogue that the CLI uses.

---

## 3. Authoring rules for registry sources

1. **Installed location.** Every file of every item installs into **one folder**: `@components/noir-grid/<file>`. React resolves `@components/` from the user's `components.json` (shadcn) or `noir-grid.json` (our CLI). Angular resolves it from `noir-grid.json` only.
2. **Imports.**
   - npm imports: **only** `@noir-ui/grid-react` (React) or `@noir-ui/grid-angular` (Angular), plus `react` / `@angular/core` / `@angular/common`. Never import `@noir-ui/grid-core` directly. The adapters re-export it (API.md §2), so users don't need a second dependency, and pnpm strict mode stays happy.
   - Cross-item imports in source are written as `@/registry/<framework>/<item>/<file>` (typechecked through `registry/tsconfig.json` paths). The **build rewrites them to `./<file>`** in the emitted `content`. That is valid because every target is in the same folder, and relative imports pass through both shadcn and our CLI untouched (§1.5).
   - Any other `@/…` import is a build error. So are deep imports into adapter packages.
3. **No shadcn/ui dependencies** (`button`, `utils`/`cn`, `lucide-react`, …). Class joining is inline (`[a, b].filter(Boolean).join(' ')`), and icons are inline SVG. This keeps installs working in projects without shadcn's base items and keeps the project independent (MASTER_PROMPT §0.3).
4. **Styling.** Tailwind v4 utilities that read theme variables with the v4 syntax, e.g. `bg-(--grid-item-bg)`, `rounded-(--grid-item-radius)`. No hard-coded colours. Each component also keeps the adapter's `noir-grid*` class and `data-*` hooks, so the npm `styles.css` and the registry styles target the same DOM contract.
5. **React:** every file that uses hooks, context or handlers starts with `'use client'`. `widget-card.tsx` has no hooks, so it stays a Server Component and just renders client children. Exports are named only (no default exports), and the file name is kebab-case.
6. **Angular:** file names follow the Angular 20 style guide (no `.component` suffix). Standalone + `OnPush`. Selectors use the fixed prefix **`ui-`** (`ui-grid`, `ui-grid-item`, …; see OPEN_QUESTIONS Q1). Styled components compose the adapter's directive primitives via `hostDirectives` (API.md §17.2), never by re-implementing behaviour.
7. Sources MUST pass `tsc --noEmit` (strict), ESLint, and an a11y e2e in the examples (G4a/G4b).

---

## 4. Item catalogue (v1)

`BASE = https://grid.noir.io.vn/r`. `RV = ^<current version of @noir-ui/grid-react>` and `AV = ^<current version of @noir-ui/grid-angular>`, both injected by the build (`^0.1.0` at launch). Every item has `author: "noir-grid <https://grid.noir.io.vn>"`, `meta.framework`, and `categories: ["grid"]` plus the extras listed.

### 4.1 React (`registry/react/registry.json`, name `noir-grid-react`)

| Item | `type` | Files → `target` | `dependencies` | `registryDependencies` | Exports |
|---|---|---|---|---|---|
| `grid` | `registry:component` | `grid/grid.tsx` → `@components/noir-grid/grid.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid-item.json`, `BASE/react/grid-placeholder.json`, `BASE/react/grid-theme.json` | `Grid` (styled wrapper over the adapter `Grid`; renders items in reading order), `GridProps` |
| `grid-item` | `registry:component` | `grid-item/grid-item.tsx` → `@components/noir-grid/grid-item.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid-theme.json` | `GridItem`, `GridItemProps` |
| `drag-handle` | `registry:component` | `drag-handle/drag-handle.tsx` → `@components/noir-grid/drag-handle.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid-theme.json` | `DragHandle` (button, 24×24 min hit area, inline grip SVG) |
| `resize-handle` | `registry:component` | `resize-handle/resize-handle.tsx` → `@components/noir-grid/resize-handle.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid-theme.json` | `ResizeHandle` (`handle` prop, all 8 directions positioned), `ResizeHandles` (renders the item's effective handles) |
| `grid-placeholder` | `registry:component` | `grid-placeholder/grid-placeholder.tsx` → `@components/noir-grid/grid-placeholder.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid-theme.json` | `GridPlaceholder` |
| `widget-card` | `registry:component` | `widget-card/widget-card.tsx` → `@components/noir-grid/widget-card.tsx` | — | `BASE/react/grid-item.json`, `BASE/react/drag-handle.json`, `BASE/react/resize-handle.json` | `WidgetCard` (header with title + drag handle, body slot, resize handles) |
| `toolbox` | `registry:component` | `toolbox/toolbox.tsx` → `@components/noir-grid/toolbox.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid.json`, `BASE/react/grid-theme.json` | `Toolbox`, `ToolboxItem` (uses `useDropSource`; floating preview; Enter adds) |
| `layout-persist` | `registry:hook` | `layout-persist/use-layout-persist.ts` → `@components/noir-grid/use-layout-persist.ts` | `@noir-ui/grid-react@RV` | — | `useLayoutPersist({ grid, key?, storage?: 'local' \| 'session', onSave?, onLoad?, debounceMs = 300 })`: saves `engine.serialize()` on `layoutChange`, restores with `engine.restore()` on mount, falls back silently on `INVALID_SERIALIZED`/`UNSUPPORTED_VERSION`, SSR-safe (no storage access during render) |
| `dashboard` | `registry:block` | `dashboard/dashboard.tsx` → `@components/noir-grid/dashboard.tsx` | `@noir-ui/grid-react@RV` | `BASE/react/grid.json`, `BASE/react/widget-card.json`, `BASE/react/toolbox.json`, `BASE/react/layout-persist.json`, `BASE/react/grid-theme.json` | `Dashboard` (complete example: toolbox + grid + persisted layout + undo/redo + reset, `DEFAULT_BREAKPOINTS`), extra categories `["grid","dashboard"]` |
| `grid-theme` | `registry:theme` | none | — | — | `cssVars.theme`, `cssVars.light`, `cssVars.dark`, `css` (§5) |

### 4.2 Angular (`registry/angular/registry.json`, name `noir-grid-angular`)

Same items, names, types, `registryDependencies` structure (with `/r/angular/` URLs) and targets, with these files and exports:

| Item | Files → `target` | `dependencies` | Exports (selector) |
|---|---|---|---|
| `grid` | `grid/grid.ts` → `@components/noir-grid/grid.ts` | `@noir-ui/grid-angular@AV` | `UiGrid` (`ui-grid`; forwards the grid directive inputs, models and outputs; renders widgets in committed reading order, the placeholder and live region), `UiGridItemTemplate` (`ng-template[uiGridItem]`; implicit context is the committed `LayoutItem`) |
| `grid-item` | `grid-item/grid-item.ts` → `@components/noir-grid/grid-item.ts` | `@noir-ui/grid-angular@AV` | `UiGridItem` (`ui-grid-item`; `hostDirectives: NoirGridItemDirective`, input `id` aliased) |
| `drag-handle` | `drag-handle/drag-handle.ts` → `@components/noir-grid/drag-handle.ts` | `@noir-ui/grid-angular@AV` | `UiDragHandle` (`button[uiDragHandle]`; `hostDirectives: NoirDragHandleDirective`) |
| `resize-handle` | `resize-handle/resize-handle.ts` → `@components/noir-grid/resize-handle.ts` | `@noir-ui/grid-angular@AV` | `UiResizeHandle` (`ui-resize-handle` or `button[uiResizeHandle]`, input `handle`), `UiResizeHandles` (renders a native keyboard control for resize-only widgets in handle mode) |
| `grid-placeholder` | `grid-placeholder/grid-placeholder.ts` → `@components/noir-grid/grid-placeholder.ts` | `@noir-ui/grid-angular@AV` | `UiGridPlaceholder` (`ui-grid-placeholder`) |
| `widget-card` | `widget-card/widget-card.ts` → `@components/noir-grid/widget-card.ts` | — | `UiWidgetCard` (`ui-widget-card`, input `title`, content projection) |
| `toolbox` | `toolbox/toolbox.ts` → `@components/noir-grid/toolbox.ts` | `@noir-ui/grid-angular@AV` | `UiToolbox` (`ui-toolbox`), `UiToolboxItem` (`button[uiToolboxItem]`; aliases `noirDropSource` to `uiToolboxItem`, `noirDropSourceGrid` to `grid`, and `noirDropSourceLabel` to `label`; forwards `dropped`) |
| `layout-persist` | `layout-persist/layout-persist.ts` → `@components/noir-grid/layout-persist.ts` | `@noir-ui/grid-angular@AV` | `injectLayoutPersist(grid: NoirGridDirective, opts)`: same options and behaviour as React; storage touched only in `afterNextRender` |
| `dashboard` | `dashboard/dashboard.ts` → `@components/noir-grid/dashboard.ts` | `@noir-ui/grid-angular@AV` | `UiDashboard` (`ui-dashboard`) |
| `grid-theme` | none | — | identical `cssVars`/`css` to React |

The Angular `type` values match React (`registry:component`, `registry:hook` for layout-persist, `registry:block` for dashboard, `registry:theme`). The fields that matter for Angular are `meta.framework: "angular"` and `meta.angular: ">=20.0.0"` (§7).

Pass one `<ng-template uiGridItem let-item>` to `UiGrid`. The grid instantiates it in committed reading order and tracks each widget by ID. Use `[id]="item.id"` on the rendered `ui-grid-item` so its directive can apply preview geometry during interactions.

### 4.3 Example manifest entry (source form)

```json
{
  "$schema": "https://ui.shadcn.com/schema/registry.json",
  "name": "noir-grid-react",
  "homepage": "https://grid.noir.io.vn",
  "items": [
    {
      "name": "grid",
      "type": "registry:component",
      "title": "Grid",
      "description": "Accessible drag-and-resize dashboard grid (keyboard, screen reader, RTL).",
      "author": "noir-grid <https://grid.noir.io.vn>",
      "dependencies": ["@noir-ui/grid-react@{{REACT_VERSION}}"],
      "registryDependencies": [
        "https://grid.noir.io.vn/r/react/grid-item.json",
        "https://grid.noir.io.vn/r/react/grid-placeholder.json",
        "https://grid.noir.io.vn/r/react/grid-theme.json"
      ],
      "files": [
        { "path": "grid/grid.tsx", "type": "registry:component", "target": "@components/noir-grid/grid.tsx" }
      ],
      "categories": ["grid"],
      "meta": { "framework": "react" },
      "docs": "Docs: https://grid.noir.io.vn/docs/react"
    }
  ]
}
```

`{{REACT_VERSION}}` / `{{ANGULAR_VERSION}}` are the only template tokens. The build replaces them with `^<version>` read from `packages/react/package.json` / `packages/angular/package.json`. File `path` values are relative to the manifest's directory.

---

## 5. `grid-theme` contract

`grid-theme` is a `registry:theme` item with no files. It installs CSS variables only. **Names and semantics are fixed here. Values are decided in G3 (`DESIGN.md`).**

| Variable (`--grid-*`) | Purpose |
|---|---|
| `--grid-bg` | Grid container background |
| `--grid-line` | Optional cell guide lines (blueprint look) |
| `--grid-item-bg`, `--grid-item-fg`, `--grid-item-border`, `--grid-item-radius`, `--grid-item-shadow` | Item surface |
| `--grid-item-shadow-active` | Item while dragging/resizing/lifted |
| `--grid-placeholder-bg`, `--grid-placeholder-border` | Placeholder (≥ 3:1 non-text contrast, WCAG 1.4.11) |
| `--grid-handle-fg`, `--grid-handle-bg-hover` | Drag/resize handles |
| `--grid-accent` | The single accent colour |
| `--grid-focus-ring`, `--grid-focus-ring-offset` | `:focus-visible` outline (≥ 2 px, ≥ 3:1) |
| `--grid-transition-duration`, `--grid-transition-easing` | `transform` transitions |
| `--grid-z-active` | z-index of the moving item |

Emitted shape:

```json
{
  "cssVars": {
    "theme": { "color-grid-accent": "var(--grid-accent)" },
    "light": { "grid-bg": "<G3>", "grid-item-bg": "<G3>", "...": "..." },
    "dark":  { "grid-bg": "<G3>", "grid-item-bg": "<G3>", "...": "..." }
  },
  "css": {
    "@media (prefers-reduced-motion: reduce)": { ":root": { "--grid-transition-duration": "0ms" } }
  }
}
```

Geometry variables (`--grid-cols`, `--grid-row-height`, `--grid-gap-x`, `--grid-gap-y`) are **not** theme variables. The adapters set them inline on the container from the engine options (API.md §16.4).

The prebuilt `@noir-ui/grid-react/styles.css` and `@noir-ui/grid-angular/styles.css` define the same variables with the same G3 default values, for projects without Tailwind.

---

## 6. Build output

### 6.1 URLs

| URL | Content | Schema |
|---|---|---|
| `https://grid.noir.io.vn/r/react/<item>.json` | One registry-item with `files[].content` inlined | shadcn `registry-item.json` |
| `https://grid.noir.io.vn/r/angular/<item>.json` | Same for Angular | shadcn `registry-item.json` |
| `https://grid.noir.io.vn/r/react/registry.json` | Flattened React registry (items **without** `content`) | shadcn `registry.json` |
| `https://grid.noir.io.vn/r/angular/registry.json` | Flattened Angular registry | shadcn `registry.json` |
| `https://grid.noir.io.vn/r/index.json` | Cross-framework catalogue for the CLI | noir-grid `index.schema.json` (§6.3) |
| `https://grid.noir.io.vn/schema/noir-grid.json` | JSON Schema of `noir-grid.json` | JSON Schema draft-07 |
| `https://grid.noir.io.vn/schema/index.json` | JSON Schema of `/r/index.json` | JSON Schema draft-07 |

`grid.hoangntm.cv` serves the same files. Its emitted JSON still contains canonical `grid.noir.io.vn` URLs, so the mirror is only an alternative entry point.

Headers (Cloudflare Workers static assets): `Content-Type: application/json; charset=utf-8`, `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=300, must-revalidate`. No content negotiation is required: the URLs end in `.json`.

### 6.2 Build steps (G5 script, e.g. `pnpm registry:build`)

1. Read `registry/{react,angular}/registry.json`. Validate the source manifests against the vendored shadcn schemas (ajv as a devDependency of the build tooling only).
2. For each item and file: read the source, rewrite cross-item imports (§3.2), and reject forbidden imports. Inline the result as `content`. Replace the version tokens.
3. Check that every `registryDependencies` URL points to an item in the same framework registry (no dangling or cross-framework links), and that there are no cycles.
4. Write `<out>/r/<fw>/<item>.json` (validated against `registry-item.json`), `<out>/r/<fw>/registry.json` (validated against `registry.json`), and `<out>/r/index.json` (validated against `index.schema.json`). Output is deterministic: stable key order, 2-space indent, trailing newline.
5. `--out` defaults to `apps/web/public`. `--base-url <url>` rewrites `https://grid.noir.io.vn/r` in every emitted URL (preview deploys, local e2e). `--dependency-spec react=<spec>,angular=<spec>` overrides the injected npm specs (for example `file:/abs/noir-ui-grid-react-0.1.0.tgz`) so e2e tests work before anything is published.

The build uses its own script rather than `shadcn build`, because the import rewrite (§3.2), the version injection and the index generation aren't available in `shadcn build`. Its output MUST still satisfy the shadcn schemas.

### 6.3 `/r/index.json`

```json
{
  "$schema": "https://grid.noir.io.vn/schema/index.json",
  "version": 1,
  "name": "noir-grid",
  "homepage": "https://grid.noir.io.vn",
  "frameworks": {
    "react": {
      "registry": "https://grid.noir.io.vn/r/react/registry.json",
      "packages": { "@noir-ui/grid-react": "0.1.0" },
      "items": [
        {
          "name": "grid",
          "type": "registry:component",
          "title": "Grid",
          "description": "…",
          "url": "https://grid.noir.io.vn/r/react/grid.json",
          "registryDependencies": ["https://grid.noir.io.vn/r/react/grid-item.json", "…"],
          "dependencies": ["@noir-ui/grid-react@^0.1.0"],
          "files": ["noir-grid/grid.tsx"]
        }
      ]
    },
    "angular": { "registry": "https://grid.noir.io.vn/r/angular/registry.json", "packages": { "@noir-ui/grid-angular": "0.1.0" }, "items": [] }
  }
}
```

`files` lists install paths relative to `@components/` (used by `list` to detect installed items and by `diff`). `version` follows the same policy as the serialized-layout version: an integer bumped only for breaking changes, and the CLI refuses an index with a higher major version (exit 4).

---

## 7. How Angular items fit a shadcn-shaped schema

- Angular items are valid shadcn registry-items: same fields, same `type` enum, `target` placeholders, URL `registryDependencies`. They pass the same validator.
- Framework identity lives in `meta`: `{ "framework": "angular", "angular": ">=20.0.0" }` (React: `{ "framework": "react", "react": ">=19.0.0" }`). shadcn ignores `meta`. Our CLI requires `meta.framework` to match `noir-grid.json.framework` (exit 4 on mismatch).
- **Supported installer for Angular is `@noir-ui/grid` only.** `npx shadcn add …/angular/*.json` isn't supported: it needs a `components.json`, which Angular projects normally don't have, and its React-oriented transforms aren't meant for Angular. It may happen to work, but it isn't tested.
- `.ts` files use `type: "registry:component"`, which has no React semantics in the schema; the `target` decides placement.

---

## 8. shadcn compatibility: `npx shadcn@latest add https://grid.noir.io.vn/r/react/grid.json`

### 8.1 Preconditions (user project)

A React project with a shadcn `components.json` (created by `npx shadcn@latest init`), Tailwind CSS v4, React 19, and TypeScript.

### 8.2 What must happen

1. shadcn fetches `grid.json`, then recursively fetches `grid-item.json`, `grid-placeholder.json` and `grid-theme.json` by URL.
2. It writes `grid.tsx`, `grid-item.tsx` and `grid-placeholder.tsx` to `<aliases.components>/noir-grid/` (through the `@components/` target placeholder). Relative imports between them stay valid without any transform.
3. It installs `@noir-ui/grid-react@^0.1.0` with the project's package manager.
4. It merges `grid-theme` `cssVars` into the CSS file from `components.json` (`tailwind.css`): `:root`, `.dark`, and `@theme inline` entries. It adds the reduced-motion `css` rule.
5. `'use client'` is kept, or stripped when `rsc: false`, by shadcn's own RSC transform. Either is correct.
6. The command exits 0, and `next build` (or `vite build`) then passes with no type errors and no hydration warnings when `<Grid>` is rendered.

### 8.3 Design choices that guarantee it

- Absolute URL `registryDependencies` (bare names would resolve against shadcn's registry, §1.4).
- Relative imports only (§3.2). No reliance on the user's import alias.
- Single install folder through `@components/`, so no assumption about `ui`/`lib` aliases.
- No dependency on shadcn base items (`utils`, `button`) or icon libraries, so `transformIcons` and `cn` rewriting have nothing to touch.
- Tailwind v4 variable syntax (`bg-(--grid-item-bg)`), so it works regardless of `tailwind.cssVariables` and `baseColor`.
- Optional namespace use: users can add `"registries": { "@noir-grid": "https://grid.noir.io.vn/r/react/{name}.json" }` to `components.json` and run `npx shadcn add @noir-grid/dashboard`. Submitting to the shadcn registry index is OPEN_QUESTIONS Q3.

### 8.4 Verification (G5b)

- e2e: `create-next-app@latest` (TS, Tailwind, App Router) → `npx shadcn@latest init -d` → `npx shadcn@latest add <BASE>/react/grid.json --yes` against a local registry built with `--base-url http://localhost:<port>/r --dependency-spec react=file:<tgz>` → render `<Grid>` in a page → `next build` → Playwright smoke (drag + keyboard). The same for `dashboard.json`.
- After release: the same job against production URLs, plus a **weekly scheduled CI job** running `shadcn@latest` so upstream changes are caught.

---

## 9. CLI `@noir-ui/grid`

### 9.1 Invocation and runtime

- `npx @noir-ui/grid@latest <command> [options]` (bin `noir-grid`). Node ≥ 20 (`engines.node: ">=20"`). ESM.
- **Runtime dependencies: target 0.** Uses `node:util` `parseArgs`, `node:readline/promises` for prompts, global `fetch`, `node:child_process` for installs, and `node:fs/promises`. Any dependency G5 adds needs a justification in its PR (MASTER_PROMPT §4.2 "as few dependencies as possible").
- Interactive prompts only when `stdin` and `stdout` are TTYs and `CI` is not set. Otherwise the CLI is non-interactive (§9.8).

### 9.2 Global flags

| Flag | Meaning |
|---|---|
| `--cwd <dir>` | Project directory (default `process.cwd()`) |
| `--registry <url>` | Registry base URL (overrides env and config, §9.6) |
| `-y, --yes` | Accept defaults for every prompt |
| `--silent` | Only errors on stderr |
| `--json` | Machine-readable output on stdout (`list`, `diff`, `add --dry-run`) |
| `-h, --help`, `-v, --version` | Standard |

### 9.3 `init`

```
noir-grid init [--framework react|angular] [--components <dir>] [--css <file>] [--force] [--yes]
```

1. Find `package.json` in `--cwd` (exit 3 if missing). If `noir-grid.json` exists: exit 3 unless `--force` (overwrite) or the user confirms.
2. **Framework detection:** `@angular/core` in dependencies/devDependencies or an `angular.json` present → `angular`. Otherwise `react` in dependencies → `react`. Both → prompt (default `react`), or require `--framework` in non-interactive mode (exit 5). Neither → exit 3 ("unsupported project; React 19+ or Angular 20+ required"). Detected major below 19 / 20 → warning (continue on confirm, default No; `--yes` continues).
3. **Package manager detection,** first match wins: `package.json#packageManager` → lockfile in cwd or the nearest ancestor up to the git/workspace root (`pnpm-lock.yaml` → pnpm, `bun.lock` / `bun.lockb` → bun, `yarn.lock` → yarn, `package-lock.json` → npm) → `npm_config_user_agent` prefix → `npm`.
4. **Tailwind detection:** `tailwindcss` in dependencies/devDependencies with major ≥ 4 → version 4. CSS entry: `--css`, else `components.json#tailwind.css` if present, else the first existing file among `src/app/globals.css`, `app/globals.css`, `src/styles.css`, `src/index.css`, `src/global.css`, `styles/globals.css` that contains `@import "tailwindcss"`. Tailwind missing or < 4 → warning that registry components need Tailwind v4, suggesting the npm primitives + `styles.css` instead. Continue only on confirm (default No); `--yes` continues with `tailwind: null`.
5. **Components path:**
   - React with `components.json`: reuse `aliases.components` and resolve it to a directory through `tsconfig.json` / `jsconfig.json` `compilerOptions.paths` (`"@/*": ["./src/*"]` → `src/components`). Also reuse `rsc`.
   - React without `components.json`: default `src/components` if `src/` exists, else `components`. Alias from tsconfig paths if one maps to that directory, else `null`.
   - Angular: `<sourceRoot of the default project in angular.json>/app/components` (fallback `src/app/components`).
   - `--components` overrides all of these.
6. Write `noir-grid.json` (§9.5). Print the next step (`noir-grid add grid`). `init` installs nothing.

### 9.4 `add`

```
noir-grid add <items...> [--overwrite] [--path <dir>] [--yes] [--dry-run] [--no-install]
```

1. Requires `noir-grid.json` (exit 3: "run noir-grid init first").
2. **Item arguments:** a bare name → `<base>/<framework>/<name>.json`; `http(s)://…` → used as-is (rebased per §9.6 if it starts with the canonical base); `./path.json` / absolute path → read from disk. Zero arguments → interactive multi-select from `/r/index.json` (non-interactive: exit 2).
3. **Resolution:** fetch each item and validate it against the shadcn registry-item schema (a minimal built-in validator for the fields used; exit 4 on failure). Check `meta.framework` (exit 4 on mismatch). Resolve `registryDependencies` recursively: URLs are rebased (§9.6), deduplicated by final URL, and cycles are ignored through a visited set. Bare names and `@namespace/…` dependencies are **not supported** (exit 4 with a message to use the shadcn CLI). The install order is a post-order DFS (dependencies first), siblings in declared order.
4. **Target paths,** per file:
   - `target` starting with `@components/` → `<paths.components>/<rest>`. `@ui/`, `@lib/`, `@hooks/` → `paths.ui`/`paths.lib`/`paths.hooks`, falling back to `<paths.components>/<rest>`. `~/` → project root. Any other relative target is relative to the project root.
   - No `target` → by `type`: `registry:hook` → `paths.hooks ?? paths.components`, `registry:lib` → `paths.lib ?? paths.components`, everything else → `paths.components`, using the file's basename.
   - `--path <dir>` replaces `paths.components` for this run (relative to `--cwd`).
   - Any resolved path outside the project root → exit 4 (path-traversal guard).
5. **Content transforms** (in order): (a) React with `rsc: false` → drop a leading `'use client'` directive; (b) normalize line endings to `\n`. Nothing else: imports are already relative.
6. **Writing:** missing file → write it. Identical content → skip ("unchanged"). Different content → prompt "Overwrite <path>?" (default No). `--overwrite` overwrites without asking. `--yes` takes the default (skip, reported as "skipped: modified locally"). Directories are created as needed.
7. **CSS** (`cssVars`, `css`; requires `tailwind.css`): written into one managed block in the CSS file, delimited by `/* noir-grid:start — managed by @noir-ui/grid, do not edit */` and `/* noir-grid:end */`. The block holds `@theme inline { … }`, `:root { … }`, `.dark { … }` and the `css` rules, serialized deterministically. Re-running replaces the block in place. If `tailwind` is null, print the CSS to stdout with instructions.
8. **npm dependencies:** union of `dependencies` (and `devDependencies` with `-D`) across all resolved items. Skip packages already listed in `package.json` (any range). Install with `npm install` / `pnpm add` / `yarn add` / `bun add` in `--cwd`. `--no-install` prints the command instead.
9. `docs` strings from items are printed at the end. `--dry-run` prints the plan (files with create/overwrite/skip, CSS, deps) and writes nothing.

### 9.5 `diff`

```
noir-grid diff [item] [--exit-code]
```

- With `item`: fetch it (resolution as in `add`, **without** dependencies), compute target paths and transforms, and print a unified diff (local → registry) for each file that exists locally and differs. Missing local files are listed as "not installed".
- Without `item`: for every item in `/r/index.json` for the framework that has at least one file present locally, report `up to date` / `modified` / `partially installed`.
- The diff algorithm is a small built-in Myers implementation (no dependency).
- Exit 0, or exit **8** when differences exist and `--exit-code` is passed.

### 9.6 `list`

```
noir-grid list [--framework react|angular] [--json]
```

Fetches `/r/index.json` and prints `name`, `type`, `description` and `installed` (yes / partial / no, judged from `files`). It works without `noir-grid.json` when `--framework` is given.

### 9.7 `noir-grid.json`

```json
{
  "$schema": "https://grid.noir.io.vn/schema/noir-grid.json",
  "version": 1,
  "framework": "react",
  "packageManager": "pnpm",
  "typescript": true,
  "rsc": true,
  "tailwind": { "version": 4, "css": "src/app/globals.css" },
  "aliases": { "components": "@/components" },
  "paths": { "components": "src/components" },
  "registry": "https://grid.noir.io.vn/r"
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| `$schema` | string | no | Editor support |
| `version` | `1` | yes | Config format version (same bump policy as §6.3) |
| `framework` | `"react" \| "angular"` | yes | |
| `packageManager` | `"npm" \| "pnpm" \| "yarn" \| "bun"` | yes | Detected at init; editable |
| `typescript` | `true` | yes | v1 supports TypeScript projects only (OPEN_QUESTIONS Q13) |
| `rsc` | boolean | React only | Default `true`; `false` strips `'use client'` |
| `tailwind` | `{ version: 4, css: string } \| null` | yes | `null` = no Tailwind; CSS is printed instead of written |
| `aliases.components` | `string \| null` | no | Import alias for messages/docs only (imports are relative) |
| `paths.components` | string | yes | Directory `@components/` resolves to, relative to the config file |
| `paths.ui`, `paths.lib`, `paths.hooks` | string | no | For `@ui/`, `@lib/`, `@hooks/` targets (unused by v1 items) |
| `registry` | string (URL or path) | no | Default `https://grid.noir.io.vn/r` |

Unknown fields are preserved on rewrite and ignored otherwise.

### 9.8 Registry location and `NOIR_GRID_REGISTRY_URL`

- **Base URL precedence:** `--registry` > `NOIR_GRID_REGISTRY_URL` > `noir-grid.json#registry` > `https://grid.noir.io.vn/r`.
- The value may be `https://…`, `http://…` (for localhost e2e), `file:///abs/dir`, or a filesystem path. Trailing slashes are removed.
- **Rebasing:** any URL (argument or `registryDependencies`) that starts with the canonical `https://grid.noir.io.vn/r` is rewritten to the active base, so a locally built registry resolves its own dependencies. Other URLs are fetched as-is.
- **Requests:** `fetch` with a 15 s timeout, 2 retries with backoff on network errors and 5xx, no retry on 4xx. Headers: `Accept: application/json`, `User-Agent: noir-grid-cli/<version>`. No auth and no telemetry.

### 9.9 Non-interactive behaviour

Without a TTY, or with `CI` set: any prompt with a safe default takes it if `--yes` was passed. Otherwise the CLI exits **5** and names the flag that resolves it (`--framework`, `--overwrite`, `--yes`, `--force`).

### 9.10 Exit codes

| Code | Meaning |
|---|---|
| 0 | Success (including "nothing to do") |
| 1 | Unexpected internal error (bug; stack trace with `DEBUG=noir-grid`) |
| 2 | Usage error (unknown command/flag, bad arguments) |
| 3 | Project/config error (no `package.json`, unsupported framework, missing or invalid `noir-grid.json`, `noir-grid.json` already exists) |
| 4 | Registry error (network failure after retries, 404, invalid JSON/schema, framework mismatch, unsupported dependency address, unsupported index version, path traversal) |
| 5 | Input required in non-interactive mode |
| 6 | Dependency installation failed (files were written; the manual command is printed) |
| 7 | File system error (permission denied, disk full) |
| 8 | `diff --exit-code` found differences |

### 9.11 CLI tests (G5 / G5b)

- Unit: detection matrices (frameworks, lockfiles, `packageManager`, Tailwind/CSS discovery, tsconfig paths), target resolution, rebasing, CSS block merge idempotency, diff output, exit codes.
- e2e (temporary projects, local registry through `NOIR_GRID_REGISTRY_URL=file://…`): Next.js (`create-next-app`) and Angular (`ng new --zoneless` plus a zone.js variant) → `init --yes` → `add dashboard --yes` → app build passes. Run with npm, pnpm, yarn and bun. Also the shadcn path from §8.4.

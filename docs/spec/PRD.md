# noir-grid — Product Requirements (PRD)

| | |
|---|---|
| Status | Draft for 🚦 G0 gate review |
| Phase | G0 — Spec & API |
| Date | 2026-12-11 |
| Companion specs | [`API.md`](./API.md) (engine + adapters + a11y contract), [`REGISTRY.md`](./REGISTRY.md) (registry + CLI), [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md) |
| Source brief | `MASTER_PROMPT.md` §1–§5, §7, §10 |

> The locked decisions in `MASTER_PROMPT.md` §2 (React 19+, Angular 20+, pnpm + Turborepo, Tailwind v4 + `--grid-*` CSS variables, Astro website, Vitest/Playwright, Changesets + npm Trusted Publishing, Cloudflare Workers, MIT) are taken as given. This PRD does not change them; anything that pulls against them is filed in `OPEN_QUESTIONS.md`.

---

## 1. Problem

Teams building dashboards in React or Angular have two mature options: `react-grid-layout` and `angular-gridster2`. Both work well with a mouse. Neither can be operated from the keyboard or with a screen reader (§6 has the evidence), so most dashboards built on them fail WCAG 2.2 AA (2.1.1 Keyboard and 2.5.7 Dragging Movements) as soon as layout editing is a real feature. Each library is also tied to one framework, so a company that runs both frameworks gets two different behaviours and two sets of bugs. And both ship as closed npm components, so restyling a handle or a placeholder means fighting the library's CSS instead of editing your own code.

## 2. Product statement

**noir-grid** is a free, MIT-licensed dashboard grid for React and Angular. Users drag items onto a grid and resize them across any number of cells. The project rests on three ideas:

1. **One engine, two identical adapters.** `@noir-ui/grid-core` is a pure TypeScript engine with no DOM access and no runtime dependencies. The React and Angular adapters are thin layers over it, so a given input sequence produces the same layout in both frameworks.
2. **You own the UI code (the shadcn/ui model).** The styled components (grid, item, handles, placeholder, widget card, toolbox, dashboard block, theme) are copied into the user's project by a CLI (`@noir-ui/grid`) or by `npx shadcn add`. Only the engine and the adapter primitives come from npm.
3. **Accessibility comes first.** Every layout operation has a keyboard path and a pointer path that doesn't require dragging. Every operation is announced through `aria-live`. Reduced motion and RTL are part of the core contract, not add-ons.

The project also ships a website at `grid.noir.io.vn`, built to Awwwards-submission quality, where the page itself is built with noir-grid ("The page is the grid").

## 3. Goals and non-goals

### 3.1 Goals (v1 = 0.1.0)

| # | Goal | Measured by (see §8) |
|---|---|---|
| G-1 | Deterministic, framework-agnostic layout engine (collision, compaction, breakpoints, history, serialization) | M-3, M-4, M-5 |
| G-2 | React 19+ and Angular 20+ adapters with matching behaviour, including SSR (Next.js App Router, Angular SSR) and zoneless Angular | M-6, M-7 |
| G-3 | Full keyboard and screen-reader operation that meets WCAG 2.2 AA for the grid widget | M-8 |
| G-4 | Code-ownership distribution: 10 registry items per framework, installable with `npx @noir-ui/grid add` and, for React, with `npx shadcn add <url>` | M-1, M-2 |
| G-5 | Pointer Events for mouse, touch and pen; drag threshold; auto-scroll; external drop from a toolbox | M-6, M-7 |
| G-6 | Theming through Tailwind v4 and `--grid-*` CSS variables, plus prebuilt `styles.css` files for projects without Tailwind | M-2 |
| G-7 | A showcase website that meets the §5.3 quality bar and can be submitted to Awwwards | M-9, M-10 |

### 3.2 Non-goals for v1

- **Vue, Svelte, Solid, Web Components adapters.** These are planned for v2 (§4.2). The engine API is designed so they can be added without engine changes.
- **Nested grids** (a grid inside a grid item that items can move between). Users can nest separate grids, but items can't cross between them in v1.
- **Moving items between two different grids** (multi-grid DnD). Only external drop (toolbox → grid) is in v1.
- **Free-form / pixel layouts** or masonry with variable row height. v1 is a strict cell grid.
- **Horizontal-scroll grids** (gridster's `ScrollHorizontal`/`HorizontalFixed` types). v1 grids grow vertically only.
- **Virtualization** of off-screen items. The performance target is 200 items without it.
- **Server-side persistence.** `layout-persist` writes to `localStorage` or calls a callback. Storing layouts is up to the app.
- **Custom compaction plug-ins.** v1 has `vertical | horizontal | none` with a precisely specified algorithm. A plug-in API may come later.
- **JavaScript-only (non-TypeScript) projects in the CLI**, and Tailwind v3 projects. See `OPEN_QUESTIONS.md`.
- **Swap mode** (gridster's `swap`) as a separate option. Hop-over behaviour in the engine covers the common "move down past a neighbour" case (`API.md` §6.5).

## 4. Scope

### 4.1 v1 (0.1.0) — in scope

| Area | Contents |
|---|---|
| npm packages | `@noir-ui/grid-core`, `@noir-ui/grid-react`, `@noir-ui/grid-angular`, `@noir-ui/grid` (CLI, bin `noir-grid`) |
| Engine | Items with min/max/static/draggable/resizable; collision with push or `preventCollision`; `vertical`/`horizontal`/`none` compaction; `maxRows`; responsive breakpoints with per-breakpoint layouts and derivation; interaction state machine (drag, resize, external drop; pointer and keyboard); undo/redo; versioned serialize/restore; events; typed errors |
| Adapters | React hooks (`useGrid`, `useGridItem`, `useDropSource`) plus headless `<Grid>`/`<GridItem>`/`<DragHandle>`/`<ResizeHandle>`/`<GridPlaceholder>`. Angular `noirGrid`/`noirGridItem`/`noirDragHandle`/`noirResizeHandle`/`noirDropSource` directives plus `<noir-grid>`/`<noir-grid-item>` components using signals |
| Registry (×2 frameworks) | `grid`, `grid-item`, `drag-handle`, `resize-handle`, `grid-placeholder`, `widget-card`, `toolbox`, `layout-persist`, `dashboard`, `grid-theme` |
| CLI | `init`, `add`, `diff`, `list`; `NOIR_GRID_REGISTRY_URL`; framework, package-manager and Tailwind detection |
| a11y | Keyboard map, live-region announcements (English templates, overridable), tap-to-place pointer alternative, focus management, reduced motion, RTL |
| Website | `/`, `/docs/*`, `/playground`, `/blocks`, `/changelog` per MASTER_PROMPT §5.2 |
| Examples | `examples/next` (App Router), `examples/angular` (standalone, zoneless) |

### 4.2 v2 candidates (not committed)

- Adapters for Vue 3 (Composition API) and Svelte 5 (runes). The core API is already framework-neutral, and these would follow the same `subscribe`/`getSnapshot` pattern.
- Nested grids and dragging between grids.
- SSR breakpoint selection with CSS container queries instead of an `initialBreakpoint` hint (see `OPEN_QUESTIONS.md`).
- A pluggable compactor API and a "swap" option.
- Localized announcement packs beyond English (the template mechanism already exists in v1).
- Registry selector-prefix rewriting for Angular and JS-project support in the CLI.
- Submitting `@noir-grid` to the shadcn registry index.

## 5. Target users and personas

| Persona | Context | Needs | What noir-grid gives them |
|---|---|---|---|
| **Priya — product engineer (React/Next.js)** | Builds a SaaS analytics dashboard with shadcn/ui and Tailwind v4 | Drop-in grid that matches her design system, SSR without hydration warnings, layout saved per user | `npx shadcn add …/grid.json`; components live in her repo; `layout-persist`; SSR-safe positioning |
| **Minh — enterprise Angular developer** | Maintains an Angular 20 internal portal, moving to zoneless and signals | A gridster replacement that works with signals and OnPush and passes the company's accessibility audit | Signal-based `[(items)]`, zoneless-compatible, keyboard + screen-reader support |
| **Sam — accessibility lead / QA** | Has to sign off on WCAG 2.2 AA | Documented keyboard model, predictable announcements, no drag-only operations | Shared a11y contract (`API.md` §18), axe-clean examples, tap-to-place |
| **Lena — design-system / platform team** | Supports both React and Angular product teams | One behaviour across frameworks; themable through tokens | Shared engine; `--grid-*` variables; `grid-theme` item |
| **Contributor / evaluator** | Compares options on GitHub or the website | Clear docs, playground, migration guide | Playground with code export; migration guides from gridster2 / react-grid-layout |

## 6. Competitive comparison

Data was gathered on **2026-12-11** from the npm registry, the bundlephobia API, the GitHub REST API, each project's README, and a `grep` of each package's published dist files. "Not found" means the feature was absent from the README and the dist grep turned up no supporting code (for example, no `keydown` handler). These entries are marked † because a negative result from source inspection can't be fully confirmed.

| Dimension | **angular-gridster2** | **react-grid-layout** | **noir-grid v1 (target)** |
|---|---|---|---|
| Latest version (date) | 22.0.0 (2026-06-26) | 2.4.0 (2026-12-01) | 0.1.0 |
| Frameworks | Angular only. Each major tracks one Angular major (22.x requires `@angular/core ^22`; older majors live on branches) | React only. 2.x README says React 18+ (peer range `>=16.3.0`) | React 19+ **and** Angular 20+ on one shared engine |
| License | MIT | MIT | MIT |
| Distribution model | Closed npm component, styled by library CSS | Closed npm component + CSS files to import | npm engine/primitives + **source copied into your project** (CLI or `npx shadcn add`) |
| Runtime deps | `tslib`; peers `@angular/core`, `@angular/common`, `rxjs` | `react-draggable`, `react-resizable`, `clsx`, `fast-equals` | core: **0**; React adapter: core only; Angular adapter: core only |
| Bundle (bundlephobia, min / min+gzip) | 82.9 kB / 17.1 kB | 96.7 kB / 31.2 kB (incl. deps) | core < 11 kB min+gzip (hard budget); adapter budgets proposed in OPEN_QUESTIONS |
| Framework-agnostic core | No | Yes: `react-grid-layout/core` (pure layout functions, 2.x) | Yes: `@noir-ui/grid-core` with a full engine (state machine, history, events) |
| Keyboard operation | Not found † | Not found † | **Yes**: lift/move/resize/drop/cancel (`API.md` §18) |
| Screen-reader announcements | Not found † | Not found † (only `aria-hidden` usages in dist) | **Yes**: `aria-live` templates, focus management |
| Non-drag pointer alternative (WCAG 2.5.7) | Not found † | Not found † | **Yes**: tap-to-place |
| Input events | Mouse + touch events (no Pointer Events found in dist †) | Mouse + touch via `react-draggable` (no Pointer Events found †) | Pointer Events (mouse, touch, pen) |
| RTL | Yes (`dirType: LTR/RTL`) | Not found † | Yes, built into the coordinate model |
| Responsive breakpoints | Mobile breakpoint (single-column below a width) | Yes, with separate layouts per breakpoint | Yes: per-breakpoint layouts, authored + derived |
| Compaction | Many modes (`compactUp`, `compactLeft`, combined, `compactGrid`, …) | vertical / horizontal / none + pluggable `Compactor` | vertical / horizontal / none (deterministic, spec'd) |
| Collision handling | `pushItems`, `swap`, `swapWhileDragging` | push, `preventCollision`, `allowOverlap` | push with hop-over, `preventCollision` |
| Static items | Yes (per-item drag/resize disable) | Yes (`static`) | Yes |
| External drop | Yes (`enableEmptyCellDrop`) | Yes (`isDroppable`, HTML5 DnD `onDropDragOver`) | Yes (Pointer-Events toolbox + keyboard "add") |
| Resize handles | Yes (configurable) | 8 directions (`resizeHandles`) | 8 directions |
| Undo/redo | Not found † | Not found † | Built in |
| Versioned serialization | Not found † (app serializes item array) | Not found † (app serializes layout array) | `serialize()`/`restore()` with `version` + migrations |
| SSR | Not documented † | Documented (`measureBeforeMount`, container width hook) | SSR-exact initial positions via CSS `calc()`; no hydration mismatch |
| Positioning | CSS transform (`useTransformPositioning`) or top/left | CSS transforms (default) | Transform only (after measurement) |
| Maintenance signal (GitHub, 2026-12-11) | 1,351 stars, 367 open issues + PRs, last push 2026-10-12 | 22,504 stars, 26 open issues + PRs, last push 2026-12-07 | New project |

The < 11 kB limit gives the full namespace room to grow from the 10,366 B min+gzip measured after the dedicated size pass, while staying well below the 17.1 kB and 31.2 kB comparison bundles in the table.

**Takeaways.** react-grid-layout is the de-facto React choice. Its 2.x rewrite added hooks and a pure core, so we compete on **a11y, cross-framework parity, ownership and SSR polish**, not on raw features. angular-gridster2 has more layout modes than we will ship in v1. We compete on **signals/zoneless, a11y and a smaller dependency surface**. The migration guides (`/docs/migration`) must map the most common options from both libraries to noir-grid (`cols`/`rowHeight`/`margin` → `cols`/`rowHeight`/`gap`, `compactType` → `compact`, `isDraggable` → `draggable`, gridster `cols/rows` item fields → `w/h`, and so on).

## 7. Key user journeys (v1 acceptance-level)

1. **Install (React, shadcn project).** `npx shadcn@latest add https://grid.noir.io.vn/r/react/dashboard.json` installs the whole block. `next build` passes with no hydration warnings.
2. **Install (Angular).** `npx @noir-ui/grid@latest init`, then `add dashboard`, then `ng build` passes, with or without zone.js.
3. **Edit with a mouse or touch.** Drag the handle past the threshold. Other items move out of the way in real time with a placeholder shown, and auto-scroll kicks in near the edges. Release to commit, or press Esc to cancel.
4. **Edit with the keyboard.** Tab to an item, press Space to lift, use arrows to move and Shift+arrows to resize (each step is announced), then Enter to drop or Esc to cancel. Focus stays on the item.
5. **Edit with a single pointer and no dragging.** Tap the handle to lift, tap a cell to place it, then tap the handle again to drop.
6. **Add from a toolbox.** Drag a widget from the toolbox into the grid, or focus it and press Enter to add it at the first free spot.
7. **Responsive.** Resizing the container switches breakpoints. Layouts that were never authored are derived automatically. Edits on mobile stay on mobile.
8. **Persist.** `layout-persist` saves the `serialize()` output to localStorage and restores it on reload. Data from an older format version is migrated.

## 8. Success metrics

Release-gating metrics come from MASTER_PROMPT §5.3 and §10. Engineering metrics come from §3.2 and §7.

### 8.1 Release gates (must hold for 0.1.0)

| ID | Metric | Target | Source | Verified in |
|---|---|---|---|---|
| M-1 | Packages on npm, installable by npm, pnpm, yarn, bun | 4/4 packages × 4 PMs smoke-installed | §10 | G7 smoke test |
| M-2 | `npx @noir-ui/grid init && add dashboard` on a fresh Next.js app and a fresh Angular app; `npx shadcn add https://grid.noir.io.vn/r/react/grid.json` | Exit 0 + app build passes | §10, §4.1 | G5b CLI e2e |
| M-3 | Engine update time, 200 items, worst-case layout | < 2 ms per `updateInteraction` (p95, benchmark) | §3.2, §7 G2 | G2 benchmark |
| M-4 | `@noir-ui/grid-core` size / deps | Full namespace < 11 kB min+gzip, 0 runtime deps | §3.1, §7 G2 | G2 CI size check |
| M-5 | Core unit-test coverage | ≥ 90 % lines + property-based tests for collision/compaction | §7 G2 | G2 CI |
| M-6 | Adapter e2e (drag, resize, keyboard, breakpoint) | Green in Chromium, WebKit, Firefox | §7 G4a/G4b, §5.3 | G4a/G4b Playwright |
| M-7 | SSR: no hydration errors (Next.js), zoneless Angular works | 0 console hydration errors; zoneless example e2e green | §3.3, §3.4, §7 G4b | G4a/G4b |
| M-8 | Accessibility | axe: 0 serious/critical on examples and website; WCAG 2.2 AA manual checklist (2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.4.11, 2.5.7, 2.5.8, 4.1.3) passed; VoiceOver + NVDA smoke | §5.3, §3.5 | G4, G6 |
| M-9 | Website performance (mobile) | Lighthouse ≥ 95 in all 4 categories; LCP < 2.0 s; CLS < 0.05; INP < 200 ms | §5.3 | G6 |
| M-10 | Motion / rendering | 60 fps drag on MacBook Air and a mid-range iPhone; correct rendering in Safari, Chrome, Firefox, mobile; reduced-motion variant | §5.3 | G6 |
| M-11 | Docs & CI | README, docs (all §5.2 pages), changelog complete; CI green on `main` | §10 | G7 |
| M-12 | Live domains | `grid.noir.io.vn` and `grid.hoangntm.cv` serve the site and `/r/*` registry JSON | §10, §4.1 | G7 |

### 8.2 Post-launch indicators (tracked, not gating)

- Weekly npm downloads of `@noir-ui/grid-core` (counts both adapters), GitHub stars, and registry JSON fetches (Cloudflare analytics on `/r/*`).
- Issues tagged `a11y` with less than a 14-day median time to first response.
- Awwwards submission made (G7 deliverable).

## 9. Constraints and assumptions

- Node ≥ 20 for the CLI. Browsers: current Safari, Chrome, Firefox, and their mobile versions (Baseline 2024: Pointer Events, ResizeObserver, `inset-inline-start`).
- The `@noir-ui` npm scope is assumed to be available. If it isn't, work stops and the owner is asked (MASTER_PROMPT §3.1). No silent rename.
- The project is fully independent of `noir-chart` and any other repo (MASTER_PROMPT §0.3): no shared tokens, code or design system.
- All code, comments and docs are written in English. Reports to the owner are in Vietnamese.

## 10. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| shadcn CLI changes its registry/transform behaviour | `npx shadcn add` breaks | Registry files use only relative imports and `@components/` targets (`REGISTRY.md` §3). G5b runs `shadcn@latest` in CI weekly |
| Hop/push algorithm feels different from RGL | Migration friction | Algorithm is precisely specified (`API.md` §6), the playground shows it, and the migration guide calls out the differences |
| SSR breakpoint mismatch on phones causes a layout shift | CLS > 0.05 on the website | `initialBreakpoint` hint; the website hero uses a fixed breakpoint above the fold (G3/G6) |
| Angular 20→22 API drift (signals, zoneless) | Adapter breakage | CI matrix over Angular 20 and latest; only stable APIs used (`input`, `model`, `output`, `afterNextRender`) |
| Full namespace bundle reaches the 11 kB min+gzip budget | G2 acceptance fails | Accessibility helpers are tree-shakeable. CI checks the entire namespace with esbuild and gzip. |

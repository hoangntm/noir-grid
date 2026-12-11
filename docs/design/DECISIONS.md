# noir-grid — Design and site architecture decisions

|             |                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Phase       | G3 — Design direction                                                                                                                 |
| Date        | 2026-12-11                                                                                                                            |
| Status      | Recommendations for the Coordinator (G3 gate). G6 implements the accepted ones.                                                       |
| Quality bar | MASTER_PROMPT §5.3: Lighthouse ≥ 95 in all four categories, LCP < 2.0 s, CLS < 0.05, INP < 200 ms on mobile; WCAG 2.2 AA; 60 fps drag |

## 1. Angular islands on the Astro site: AnalogJS or Angular Elements

**Recommendation: AnalogJS (`@analogjs/astro-angular`) with Angular hydration on, islands loaded `client:visible`, and no Angular on the landing page.** Keep Angular Elements as the documented fallback if the G6 spike (§1.5) fails.

### 1.1 Where the site needs Angular

| Page                                                       | Angular content                                                                                     | Loading                                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `/`                                                        | None. The landing is React islands only; the Angular adapter appears as code in the engine section. | —                                                                                              |
| `/docs/angular`, and the Angular tab of every docs example | Live examples built with `@noir-ui/grid-angular`                                                    | `client:visible`                                                                               |
| `/playground`                                              | The Angular preview when the visitor switches Framework to Angular                                  | Mounted on demand (`client:only` island rendered when the switch is set; React is the default) |
| `/blocks`                                                  | The Angular `dashboard` block when the framework switch is set to Angular                           | Mounted on demand                                                                              |

Keeping Angular off `/` means the page with the strictest performance budget (the landing) never pays for a second framework.

### 1.2 Facts checked on 2026-12-11

- `@analogjs/astro-angular@3.1.0` (published 2026-12-10). Peer dependencies: `@angular/*` `^20.0.0 || ^21.0.0 || ^22.0.0`, `vite` `^6 || ^7 || ^8`. The site's `astro@7.5.0` depends on `vite ^8.4.1`, so the ranges meet.
- Its client renderer (`client-ngh.js`) boots each island with `createApplication({ providers: [provideZonelessChangeDetection(), provideClientHydration(), …] })` and `createComponent(..., { hostElement })`, reusing the server DOM when it finds it. Its server renderer uses `@angular/platform-server` with `provideZonelessChangeDetection()`. Angular hydration is on by default (`useAngularHydration !== false`). Components can add `static clientProviders` / `renderProviders`.
- `@angular/elements@22.3.3` is current. Elements are client-rendered custom elements; Astro passes them through as plain HTML tags with no server render.

### 1.3 Comparison

| Criterion                        | AnalogJS `astro-angular`                                                                                                                                  | Angular Elements                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **SSR**                          | Yes. Islands render to HTML on the server; content and the grid's server positions exist at first paint.                                                  | No. The element is empty (or shows hand-written fallback markup) until JS runs.                                     |
| **Hydration**                    | Non-destructive Angular hydration (`provideClientHydration`); DOM reused.                                                                                 | None; the element renders on `connectedCallback`, replacing any fallback.                                           |
| **CLS**                          | 0 by construction when the server layout matches (`API.md` §16.5 positions are identical on server and client).                                           | Needs a reserved box per example and a fallback that matches exactly, or it shifts.                                 |
| **Zoneless**                     | Built in (`provideZonelessChangeDetection` on both sides), matching G4b's zoneless requirement.                                                           | Possible (`createApplication` with zoneless providers), configured by hand.                                         |
| **Bundle on a docs page**        | Angular runtime (core, platform-browser, the adapter) as shared Vite chunks, downloaded when the first island becomes visible.                            | Similar runtime plus `@angular/elements`, shipped as one prebuilt bundle per element set.                           |
| **Several examples on one page** | One `createApplication` per island; runtime code shared, bootstrap cost per island.                                                                       | One custom-element registration; each element instance is cheap. Slight edge for pages with many examples.          |
| **Build integration**            | Angular compiled inside Astro's Vite pipeline: one `astro build`, one dev server, HMR.                                                                    | A second toolchain (Angular CLI or esbuild) that emits a bundle Astro serves as a static script.                    |
| **Inputs and outputs**           | Props map to `input()`s; outputs are bridged by the integration.                                                                                          | Attributes/properties map to inputs; outputs become DOM events.                                                     |
| **Lighthouse ≥ 95**              | Feasible: no Angular on `/`; docs islands are `client:visible`, so Lighthouse loads them only if they start in the viewport; SSR keeps LCP and CLS clean. | Feasible on performance if lazy, but the empty-until-JS examples risk CLS and an SEO/accessibility gap with JS off. |
| **Maintenance risk**             | Community project; must track Astro and Angular majors. Current release supports Angular 20–22 and Vite 8, one day old at the time of writing.            | First-party Angular package; stable API.                                                                            |

### 1.4 Why AnalogJS

Docs examples are read content. Server-rendered examples show the grid in place before any JS loads, keep CLS at 0, work with JS off, and match the React islands' behaviour (Astro's React integration also SSRs and hydrates). The single Vite build keeps G6's tooling to one pipeline. The cost difference against Elements is small because both ship the same Angular runtime, and both load lazily. The main risk is version drift, which a pinned version plus a CI smoke test covers.

### 1.5 Conditions for G6 (spike before building docs)

1. Add `@analogjs/astro-angular` (pinned exact) with `useAngularHydration: true`. Render one `@noir-ui/grid-angular` grid (4 widgets, `DEFAULT_BREAKPOINTS`) on a test docs page with `client:visible`.
2. Pass: no hydration errors (`NG0500`-series) in the console, no `zone.js` in the bundle, keyboard lift/move/drop works after hydration, CLS 0 for the island, and the page's Lighthouse mobile performance ≥ 95.
3. Record the Angular island JS (gzip) for the page in the PR. Flag anything over 60 KB gzip.
4. If any of 2 fails and is not fixable within the spike, switch to Angular Elements: one `noir-grid-example` custom element built with `createApplication` + zoneless providers, a fixed-height server fallback that reproduces the layout (the same build-time CSS as §2), and `client:visible`-equivalent lazy loading via `IntersectionObserver`.

## 2. "The page is the grid" without CLS

**Decision:** every landing section is authored as noir-grid layouts, but only grids that the visitor can change are hydrated.

- **Authoring:** each section's widgets have an `lg` layout; `md` and `sm` are derived by `@noir-ui/grid-core` at build time and then authored where derivation reads badly (`WIREFRAMES.md`).
- **Static sections** (headings, facts, code, footer): compiled at build time to CSS Grid with per-breakpoint `grid-area` rules in container queries on the section's grid container, using the page-grid thresholds (`DESIGN.md` › Layout). No JS. Same pixels as the engine (same column and gap maths).
- **Interactive grids** (hero, keyboard demo, breakpoint stage, blocks preview, playground): React islands using `@noir-ui/grid-react`. The adapter's pre-measure CSS (`API.md` §16.5) is exact only for `initialBreakpoint`; a static site cannot know the visitor's width. So the build also emits container-query rules that position each item for each breakpoint while `[data-grid-measured="false"]`. They override the adapter's inline pre-measure styles (they need `!important`, which is scoped to that attribute state). After measurement the engine writes transforms that land on the same pixels, so there is no shift.
- **Proposal P1 (for G4a/G4b):** an adapter option to skip inline pre-measure positioning and expose per-item custom properties instead (`--grid-x`, `--grid-y`, `--grid-w`, `--grid-h`), so sites can write these rules without `!important`. This is OPEN_QUESTIONS Q16(b) done by the site; the adapter change can wait for v2 if G4 prefers.
- **Hero island directive:** `client:idle={{ timeout: 500 }}`. The intro waits for it (`MOTION.md` §1.2, with a 1200 ms deadline after first paint).

## 3. Motion libraries

- **GSAP core only, lazy, landing only.** One `gsap.timeline` runs the hero intro at `md`/`lg` (`MOTION.md` §1). It is dynamically imported only when the intro will play (not on phones, not under reduced motion, not on repeat visits). No ScrollTrigger: the breakpoint moment uses CSS `position: sticky` and an `IntersectionObserver` (0 KB, no pin-spacer CLS). Everything else is CSS transitions.
- **Licence:** GSAP ships under its "Standard no-charge license" (`gsap@3.15.1`), not an OSI licence. It is free for commercial use and used only by the website (`apps/web`), never by a published `@noir-ui/*` package. **Coordinator decision D3** below.
- **Alternative if D3 says no:** the Web Animations API can run the same timeline (keyframes with `offset`, `animation.finish()` for interrupts) at 0 KB; it costs more code for labels and `matchMedia` reverts.

## 4. Fonts

Archivo and Martian Mono, both SIL OFL 1.1, self-hosted from `@fontsource-variable/archivo` and `@fontsource-variable/martian-mono` (devDependencies of `apps/web` only; the files are copied into the build). Latin subset, weight axis only: 34.9 KB + 23.6 KB WOFF2. Archivo preloaded. Metric-matched fallbacks generated at build time (Astro fonts API, or `fontaine`). No Google Fonts requests at runtime. Licence files ship in the site's `/fonts/` folder next to the WOFF2 files.

## 5. Themes

`<html class="dark">` toggles the dark theme, the same convention as shadcn, so the site, the registry `grid-theme` (`.dark` block) and users' apps share one switch. An inline head script applies the stored choice or `prefers-color-scheme` before first paint and sets `color-scheme`. Both themes are tested in Lighthouse, axe and Playwright screenshots.

## 6. Coordinator decisions needed

| #   | Decision                                                                                     | Options                                                                       | Recommendation                                                                                                              |
| --- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| D1  | Angular islands                                                                              | AnalogJS · Angular Elements                                                   | **AnalogJS**, with the §1.5 spike as the first G6 task and Elements as fallback                                             |
| D2  | Adapter option for per-breakpoint SSR positioning (P1)                                       | Add in G4a/G4b · v2 · never                                                   | **v2**; the site uses scoped container-query overrides in v1                                                                |
| D3  | GSAP on the website                                                                          | GSAP core (Standard no-charge license) · Web Animations API                   | **GSAP core**, lazy, landing only                                                                                           |
| D4  | DOM/theme contract additions (THEME.md §5: T1–T6)                                            | Accept all · accept some                                                      | **Accept all**; they touch the DOM contract and theme contract, not the TypeScript API                                      |
| D5  | `/blocks` content                                                                            | Show the one v1 block + item index · add more blocks to the G4 registry scope | **One block + item index** for v1; more blocks (for example an analytics or an ops dashboard) as a post-0.1.0 registry task |
| D6  | Hero control label "Reset" (MASTER_PROMPT §5.2) vs "Reset layout" (copy rule: verb + object) | Either                                                                        | **Reset layout**                                                                                                            |

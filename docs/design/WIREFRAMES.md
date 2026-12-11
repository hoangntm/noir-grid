# noir-grid — Wireframes

|                   |                                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase             | G3 — Design direction                                                                                                                                                                     |
| Date              | 2026-12-11                                                                                                                                                                                |
| System            | `DESIGN.md` (tokens, components, voice) · `docs/design/MOTION.md` (moments) · `docs/design/THEME.md` (component theme)                                                                    |
| Reference renders | `docs/design/reference/specimen-hero-1440-dark.png`, `specimen-hero-1440-light.png`, `specimen-hero-390-dark.png` (a static G3 specimen of the hero, not a comp to trace pixel for pixel) |

How to read the grids: every box is a noir-grid widget at its real coordinates (`x y w h` in cells, 0-based, as in the layout JSON). Column numbers run across the top. One text row of the drawing is half a grid row. Widgets marked `static` cannot be moved. Every widget, static or not, shows its coordinate tag on hover (`DESIGN.md` › Blueprint Language).

Breakpoints are the page grid's: `lg` 12 columns (≥ 1200 px), `md` 8 columns (768–1199 px), `sm` 4 columns (< 768 px); rowHeight 64 / 64 / 56; gap 24 / 16 / 16 (`DESIGN.md` › Layout). Desktop drawings are `lg`, mobile drawings are `sm`; `md` is shown where it differs in more than proportion.

Copy on this page is final draft copy for G6. Words in ⟨angle brackets⟩ are values G6 reads from the repo or CI at build time (never typed by hand). Nothing else may be invented: no testimonials, user counts, star counts or benchmark numbers that CI has not produced.

---

## 0. Direction contract (landing)

**THESIS.** The landing is a working drawing of a dashboard: every element is a widget on noir-grid's own column grid, and the first thing a visitor can do is rearrange it with a mouse, a finger or the keyboard. It refuses the category default of a dark hero with a glowing product screenshot and a fake analytics dashboard.

**OWN-WORLD.** Drafting film (#F3F4F5) or night graphite (#0D1014), graphite ink, 1px object and construction lines, one Redline (#C8341A / #FF6B4A) for whatever is changing. Square corners, CAD grips, dashed hidden-line placeholders, hatching for blocked, coordinate tags in Martian Mono, words in Archivo. Recognisable with every word removed: column lines, grips and a dashed red outline.

**STORY.** The visitor understands that this is a dashboard grid for React and Angular, believes it is accessible because they can operate it from the keyboard and read what a screen reader hears, sees that the code ends up in their repo, and copies the install command.

**FIRST VIEWPORT.** At 1440 × 900: a 64 px header, the hero grid's column bubbles, then an 8-row grid. The static title widget (6 × 5) holds the h1 at 68 px and the lead; under it the install widget with the command and "Copy command" (the primary action, inside the fold at every width); a one-row spec strip; to the right the live Layout JSON (3 × 8), Screen reader output, Keyboard map and History widgets. At 390 × 844: title, install and the top of the spec strip.

**FORM.** The world and the first-surface experience are pinned by the brief, so no direction roll ran. seed: none (pinned) — "The page is the grid" ("Toàn bộ landing được dựng bằng chính noir-grid. Mỗi section là một tập widget đặt trên lưới"), "kỹ thuật, kiểu bản vẽ kiến trúc / blueprint", "Đường lưới 1px mảnh, khi hover hiện nhãn toạ độ `x:3 y:1 · w:4 h:2`", "Lưới cột lộ dần từ trái sang. Các widget rơi vào ô, va nhau và tự dồn chỗ" (MASTER_PROMPT §5.2).

**FINISH.** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

---

## 1. `/` Landing

Seven sections, each one noir-grid layout on the continuous page grid, each one or two screens tall at 1440 × 900. Page title: `noir-grid — Accessible dashboard grid for React and Angular`. Meta description: `Drag, resize and rearrange dashboard widgets with a mouse, touch or the keyboard. Open-source grid for React 19+ and Angular 20+, MIT licensed.`

### Header (all pages)

```
lg  noir-grid   Docs  Playground  Blocks  Changelog                     v⟨version⟩  [GitHub]  [◐]
sm  noir-grid                                                             [GitHub]  [Menu]
```

- Skip link first in tab order: "Skip to content".
- Wordmark links to `/`. GitHub mark links to `https://github.com/hoangntm/noir-grid` with `aria-label="noir-grid on GitHub"`. Version tag ⟨version⟩ links to `/changelog`.
- Theme toggle label: "Switch to dark theme" / "Switch to light theme".

### 1.1 Hero `#top`

Desktop (`lg`):

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ title  h1 + lead ────────────────────┐ ┌─ json ───────────┐ ┌─ reader ─────────┐
│ x:0 y:0 w:6 h:5 static                │ │ x:6 y:0 w:3 h:8  │ │ x:9 y:0 w:3 h:2  │
│                                       │ │ live JSON,       │ │                  │
│                                       │ │ one line per     │ └──────────────────┘
│                                       │ │ widget           │ ┌─ keys ───────────┐
│                                       │ │                  │ │ x:9 y:2 w:3 h:3  │
│                                       │ │                  │ │                  │
│                                       │ │                  │ │                  │
│                                       │ │                  │ │                  │
└───────────────────────────────────────┘ │ [Copy layout     │ └──────────────────┘
┌─ install ─────────────────────────────┐ │   JSON]          │ ┌─ history ────────┐
│ x:0 y:5 w:6 h:2                       │ │ [Reset layout]   │ │ x:9 y:5 w:3 h:3  │
│ $ npx … init  [Copy command]          │ │                  │ │ [Undo] [Redo]    │
└───────────────────────────────────────┘ │                  │ │                  │
┌─ spec strip ──────────────────────────┐ │                  │ │                  │
└───────────────────────────────────────┘ └──────────────────┘ └──────────────────┘
```

Tablet (`md`): the right column moves under the title; the JSON widget stays beside the title.

```
0        1        2        3        4        5        6        7
┌─ title ──────────────────────────────────┐ ┌─ json ─────────────────┐
│ x:0 y:0 w:5 h:5 static                   │ │ x:5 y:0 w:3 h:8        │
│                                          │ │                        │
│                                          │ │                        │
│                                          │ │                        │
│                                          │ │                        │
│                                          │ │                        │
│                                          │ │                        │
│                                          │ │                        │
└──────────────────────────────────────────┘ │                        │
┌─ install ────────────────────────────────┐ │                        │
│ x:0 y:5 w:5 h:2                          │ │                        │
│                                          │ │                        │
└──────────────────────────────────────────┘ │                        │
┌─ spec strip ─────────────────────────────┐ │                        │
└──────────────────────────────────────────┘ └────────────────────────┘
┌─ reader ────────────────────────┐ ┌─ history ───────────────────────┐
│ x:0 y:8 w:4 h:2                 │ │ x:4 y:8 w:4 h:2                 │
│                                 │ │                                 │
└─────────────────────────────────┘ └─────────────────────────────────┘
┌─ keys ──────────────────────────────────────────────────────────────┐
│ x:0 y:10 w:8 h:2                                                    │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

Mobile (`sm`):

```
0         1         2         3
┌─ title ─────────────────────────────┐
│ x:0 y:0 w:4 h:5 static              │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ install ───────────────────────────┐
│ x:0 y:5 w:4 h:3                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ spec strip 2×2 ────────────────────┐
│ x:0 y:8 w:4 h:2                     │
│                                     │
└─────────────────────────────────────┘
┌─ reader ────────────────────────────┐
│ x:0 y:10 w:4 h:2                    │
│                                     │
└─────────────────────────────────────┘
┌─ keys ──────────────────────────────┐
│ x:0 y:12 w:4 h:4                    │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ history ───────────────────────────┐
│ x:0 y:16 w:4 h:2                    │
│                                     │
└─────────────────────────────────────┘
┌─ json ──────────────────────────────┐
│ x:0 y:18 w:4 h:8                    │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
```

Widget by widget:

| Widget           | Content                                                                                                                                                                                                                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title` (static) | **h1:** Accessible dashboard grid for React and Angular · **Lead:** Drag and resize widgets with a mouse, a finger or the keyboard. Screen readers announce every change, and the component code lands in your repo.                                                                            |
| `install`        | Title: Install · Command field: `npx @noir-ui/grid@latest init` with **Copy command** (primary) · Text link: **Read the docs** → `/docs` · Helper (Small, Ink Muted): Detects React or Angular, your package manager and Tailwind.                                                              |
| `spec`           | Four cells: License · MIT — Core dependencies · 0 — React · 19+ — Angular · 20+. At `sm` a 2 × 2 table.                                                                                                                                                                                         |
| `json`           | Title: Layout JSON · Body: the live hero layout, one item per two lines, Code type, changed lines in Redline for 600 ms · Footer: **Copy layout JSON** (primary), **Reset layout** (secondary).                                                                                                 |
| `reader`         | Title: Screen reader · Body (Body type, `aria-hidden`, mirrors the grid's live region): before any interaction "Press Space or Enter on a widget to pick it up."; after the intro "Dropped Keyboard at column 10, row 3, 3 by 3. 1 other widget moved."; then the visitor's real announcements. |
| `keys`           | Title: Keyboard · Keycap rows: `Space` `Enter` Pick up · `←` `↑` `→` `↓` Move · `Shift` + arrows Resize · `Enter` Drop · `Esc` Cancel.                                                                                                                                                          |
| `history`        | Title: History · Body: "No changes yet." / "1 change since you arrived." / "⟨n⟩ changes since you arrived." · Buttons: **Undo**, **Redo** (secondary; disabled when the engine says so).                                                                                                        |

Grid behaviour: all widgets but `title` are draggable by their handle and resizable from the `se` grip, with `minW`/`minH` set so their content never clips (`json` min 3 × 6, `keys` min 3 × 3, `reader` min 3 × 2, `history` min 3 × 2, `install` min 4 × 2, `spec` min 4 × 1; `sm` uses min w 2 where content allows). Region label: "Hero dashboard". Undo history starts empty after the intro.

### 1.2 Keyboard `#keyboard`

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h2 + line ───────────┐ ┌─ demo grid (8 cols inside) ──────────────────┐
│ x:0 y:0 w:5 h:2                │ │ x:5 y:0 w:7 h:6                              │
│                                │ │ Sales · Traffic                              │
└────────────────────────────────┘ │ Orders · Notes                               │
┌─ keys  keycaps + Pause ────────┐ │                                              │
│ x:0 y:2 w:5 h:4                │ │                                              │
│                                │ │                                              │
│                                │ │                                              │
│                                │ │                                              │
│                                │ │                                              │
│                                │ │                                              │
└────────────────────────────────┘ └──────────────────────────────────────────────┘
┌─ caption  "Screen reader" + live text ──────────────────────────────────────────┐
└─────────────────────────────────────────────────────────────────────────────────┘
┌─ fact 1 ────────────────┐ ┌─ fact 2 ────────────────┐ ┌─ fact 3 ────────────────┐
│ x:0 y:7 w:4 h:2         │ │ x:4 y:7 w:4 h:2         │ │ x:8 y:7 w:4 h:2         │
│                         │ │                         │ │                         │
└─────────────────────────┘ └─────────────────────────┘ └─────────────────────────┘
```

Mobile:

```
0         1         2         3
┌─ heading ───────────────────────────┐
│ x:0 y:0 w:4 h:3                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ demo grid (4 cols inside) ─────────┐
│ x:0 y:3 w:4 h:6                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ caption ───────────────────────────┐
│ x:0 y:9 w:4 h:2                     │
│                                     │
└─────────────────────────────────────┘
┌─ keys + Pause ──────────────────────┐
│ x:0 y:11 w:4 h:3                    │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ fact 1 ────────────────────────────┐
│ x:0 y:14 w:4 h:2                    │
│                                     │
└─────────────────────────────────────┘
┌─ fact 2 ────────────────────────────┐
│ x:0 y:16 w:4 h:2                    │
│                                     │
└─────────────────────────────────────┘
┌─ fact 3 ────────────────────────────┐
│ x:0 y:18 w:4 h:2                    │
│                                     │
└─────────────────────────────────────┘
```

| Widget    | Content                                                                                                                                                                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| heading   | **h2:** Move widgets with the keyboard · **Line:** Tab to a widget, Space to pick it up, arrows to move, Shift and arrows to resize, Enter to drop. Escape puts it back.                                                                                                                           |
| demo grid | A separate grid (8 columns inside the widget at `lg`, 4 at `sm`; rowHeight 48; gap [12, 12]) labelled "Keyboard demo grid". Starting layout: Sales `0,0 4×2`, Traffic `4,0 4×2`, Orders `0,2 3×2`, Notes `3,2 5×2`. Widgets are outline boxes with their title and coordinate tag; no fake charts. |
| keys      | On-screen keycaps (Tab, Shift, Space, Enter, Esc, arrows in an inverted T) · Button: **Pause demo** / **Play demo** / **Replay demo**.                                                                                                                                                             |
| caption   | Label Mono "Screen reader" + the caption in Lead type (`aria-hidden`). Reserved height: two lines.                                                                                                                                                                                                 |
| fact 1    | **Places widgets without dragging** — Tap the handle, then tap the cell you want. Pointer users never have to drag, as WCAG 2.5.7 requires.                                                                                                                                                        |
| fact 2    | **Keeps focus on the moved widget** — After a drop, focus returns to the widget you moved, so the next key continues from there.                                                                                                                                                                   |
| fact 3    | **Snaps when motion is reduced** — With reduced motion on, widgets jump to their cells. The placeholder and announcements still show each step.                                                                                                                                                    |

### 1.3 Breakpoints `#breakpoints`

Desktop (the section is 240 vh tall with motion allowed; the stage is sticky, `MOTION.md` §2):

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h2 + line ──────────────────┐
│ x:0 y:0 w:6 h:2                       │
│                                       │ ┌─ segmented  Desktop | Tablet | Mobile ┐
└───────────────────────────────────────┘ └───────────────────────────────────────┘
┌─ stage  (sticky) ───────────────────────────────────────────────────────────────┐
│ x:0 y:2 w:12 h:7                                                                │
│ |<—— 1280 px · 12 columns ——>|        Scale 1:1.25                              │
│ ┌ frame: the 7 hero widgets as outline boxes,                                   │
│ │ coordinate tags always on, derived ones tagged "· derived"                    │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

Mobile:

```
0         1         2         3
┌─ heading ───────────────────────────┐
│ x:0 y:0 w:4 h:3                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ segmented ─────────────────────────┐
└─────────────────────────────────────┘
┌─ stage (no sticky) ─────────────────┐
│ x:0 y:4 w:4 h:8                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
```

| Widget            | Content                                                                                                                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| heading           | **h2:** One widget set, three breakpoints · **Line:** Each breakpoint keeps its own layout. Layouts you never edited are derived from the nearest one, and edits on a phone stay on the phone.                                                                                              |
| segmented control | Desktop · 12 columns / Tablet · 8 columns / Mobile · 4 columns. `aria-label="Breakpoint"`.                                                                                                                                                                                                  |
| stage             | The frame with dimension text `1280 px · 12 columns`, `820 px · 8 columns`, `390 px · 4 columns`; scale text `Scale 1:⟨1/k⟩`; the seven hero widgets as outline boxes with tags (derived layouts tagged `· derived`). Region label: "Breakpoint preview". The boxes are not draggable here. |

### 1.4 Code ownership `#registry`

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h2 + line ──────────────────┐ ┌─ files added ────┐ ┌─ shadcn ─────────┐
│ x:0 y:0 w:6 h:2                       │ │ x:6 y:0 w:3 h:6  │ │ x:9 y:0 w:3 h:3  │
│                                       │ │                  │ │                  │
└───────────────────────────────────────┘ │                  │ │                  │
┌─ cli  commands + note ────────────────┐ │                  │ │                  │
│ x:0 y:2 w:6 h:4                       │ │                  │ └──────────────────┘
│                                       │ │                  │ ┌─ theme vars ─────┐
│                                       │ │                  │ │ x:9 y:3 w:3 h:3  │
│                                       │ │                  │ │                  │
│                                       │ │                  │ │                  │
│                                       │ │                  │ │                  │
└───────────────────────────────────────┘ └──────────────────┘ └──────────────────┘
┌─ registry items strip (10 chips) ───────────────────────────────────────────────┐
│ x:0 y:6 w:12 h:2                                                                │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

Mobile: one column in reading order (heading, cli, files added, shadcn, theme vars, items).

| Widget      | Content                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| heading     | **h2:** The component code is yours · **Line:** The CLI copies the grid, widget card, handles and theme into your project. Only the engine and the adapter come from npm.                                                                                                                                                                                                                           |
| cli         | Title: CLI · Commands (Code, each with **Copy command** as an icon button labelled "Copy command"): `npx @noir-ui/grid@latest init`, `npx @noir-ui/grid@latest add dashboard` · Under them: real CLI output captured by G6 from the released CLI, not typed.                                                                                                                                        |
| files added | Title: Files added · Tree for React (Angular via a React \| Angular segmented control): `components/noir-grid/` → `grid.tsx`, `grid-item.tsx`, `drag-handle.tsx`, `resize-handle.tsx`, `grid-placeholder.tsx`, `widget-card.tsx`, `toolbox.tsx`, `use-layout-persist.ts`, `dashboard.tsx` (Angular: the same names with `.ts`, `layout-persist.ts`). Paths follow the project's `components` alias. |
| shadcn      | Title: Works with shadcn · `npx shadcn@latest add https://grid.noir.io.vn/r/react/grid.json` with **Copy command** · Line: The registry follows the shadcn schema, so the shadcn CLI installs it too.                                                                                                                                                                                               |
| theme vars  | Title: Theme with CSS variables · Code: `--grid-accent`, `--grid-item-bg`, `--grid-placeholder-border`, `--grid-focus-ring` with their values · Text link: **Read the theming guide** → `/docs/theming`.                                                                                                                                                                                            |
| items       | Label Mono "Registry items" + ten chips in Code type: grid · grid-item · drag-handle · resize-handle · grid-placeholder · widget-card · toolbox · layout-persist · dashboard · grid-theme. Each chip links to its docs anchor.                                                                                                                                                                      |

### 1.5 Engine `#engine`

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h2 + line ──────────────────┐
│ x:0 y:0 w:6 h:2                       │
│                                       │
└───────────────────────────────────────┘
┌─ React  Dashboard.tsx ────────────────┐ ┌─ Angular  dashboard.ts ───────────────┐
│ x:0 y:2 w:6 h:5                       │ │ x:6 y:2 w:6 h:5                       │
│                                       │ │                                       │
│                                       │ │                                       │
│                                       │ │                                       │
│                                       │ │                                       │
│                                       │ │                                       │
│                                       │ │                                       │
│                                       │ │                                       │
└───────────────────────────────────────┘ └───────────────────────────────────────┘
┌─ engine facts strip ────────────────────────────────────────────────────────────┐
└─────────────────────────────────────────────────────────────────────────────────┘
```

Mobile: heading, React code, Angular code, facts strip as a 2-column table.

| Widget      | Content                                                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| heading     | **h2:** One engine for React and Angular · **Line:** `@noir-ui/grid-core` is plain TypeScript with no DOM access. Both adapters call it, so the same input gives the same layout.                                                                                  |
| React       | Code block titled `dashboard.tsx`: the smallest compiling example from `examples/next` (G6 copies it from the repo; ≤ 16 lines).                                                                                                                                   |
| Angular     | Code block titled `dashboard.component.ts`: the matching example from `examples/angular` (≤ 16 lines).                                                                                                                                                             |
| facts strip | Core dependencies · 0 — Core size · ⟨size-limit result⟩ gzip — Update with 200 widgets · ⟨benchmark p95⟩ — SSR · Next.js App Router, Angular SSR — Direction · LTR and RTL — History · Undo and redo. Cells whose CI number is missing are omitted, not estimated. |

### 1.6 Blocks `#blocks`

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h2 + line ──────────────────┐
│ x:0 y:0 w:6 h:2                       │
│                                       │
└───────────────────────────────────────┘
┌─ dashboard block, live mini (client:visible) ───────┐ ┌─ block info + command ──┐
│ x:0 y:2 w:8 h:6                                     │ │ x:8 y:2 w:4 h:3         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ └─────────────────────────┘
│                                                     │ ┌─ items it uses ─────────┐
│                                                     │ │ x:8 y:5 w:4 h:3         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
└─────────────────────────────────────────────────────┘ └─────────────────────────┘
```

Mobile: heading, info, preview (live, `client:visible`), items.

| Widget        | Content                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| heading       | **h2:** Start from the dashboard block · **Line:** One file with a toolbox, a grid, saved layouts, undo and redo. Install it, then edit it like your own code.                  |
| preview       | The `dashboard` registry block running live at reduced scale, region label "Dashboard block preview". Its widgets show the block's own demo content as shipped in the registry. |
| info          | Title: dashboard · `npx @noir-ui/grid@latest add dashboard` + **Copy command** · Text link: **See all blocks** → `/blocks`.                                                     |
| items it uses | Label Mono "Includes" + list: grid, widget-card, toolbox, layout-persist, grid-theme.                                                                                           |

### 1.7 Close and footer

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ close  h2 + command + 2 actions ───────────────────┐ ┌─ links ─────────────────┐
│ x:0 y:0 w:8 h:4                                     │ │ x:8 y:0 w:4 h:4         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
└─────────────────────────────────────────────────────┘ └─────────────────────────┘
┌─ footer title block ────────────────────────────────────────────────────────────┐
│ x:0 y:4 w:12 h:2                                                                │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

| Widget             | Content                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| close              | **h2:** Add the grid in one command · command field `npx @noir-ui/grid@latest init` with **Copy command** · **Read the docs** (secondary button) · **Open the playground** (text link).                                                    |
| links              | Docs · Playground · Blocks · Changelog · Source on GitHub.                                                                                                                                                                                 |
| footer title block | Cells: noir-grid — MIT License — v⟨version⟩, ⟨release date⟩ — Source · github.com/hoangntm/noir-grid — grid.noir.io.vn. Second line (Small, Ink Muted): React is a trademark of Meta Platforms, Inc. Angular is a trademark of Google LLC. |

Landing word count at draft: about 560 words outside code, keys and JSON, within the 60–80 words a screen budget.

---

## 2. `/docs` (shell + one article)

Read surface: the same column grid and the same tokens, no widgets moving, no coordinate tags on prose. Live examples inside articles are grid widgets and keep the full widget behaviour.

Desktop (`lg`):

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ contents (sticky┐ ┌─ article  h1, lead, body, examples ───┐ ┌─ on this page (st┐
│ x:0 y:0 w:3 h:10 │ │ x:3 y:0 w:6 h:10                      │ │ x:9 y:0 w:3 h:5  │
│                  │ │                                       │ │                  │
│                  │ │ max 68ch                              │ │                  │
│                  │ │                                       │ │                  │
│                  │ │ [React | Angular] code tabs           │ │                  │
│                  │ │ live example widget (island)          │ │                  │
│                  │ │                                       │ │                  │
│                  │ │ ← Previous    Next →                  │ │                  │
│                  │ │                                       │ └──────────────────┘
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
│                  │ │                                       │
└──────────────────┘ └───────────────────────────────────────┘
```

Mobile (`sm`):

```
0         1         2         3
┌─ On this page ▾ (disclosure) ───────┐
└─────────────────────────────────────┘
┌─ article ───────────────────────────┐
│ x:0 y:1 w:4 h:10                    │
│ contents live in the Menu sheet     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
```

**Contents** (sticky, Small type, groups in Label Mono):

- Get started: Introduction · Installation · CLI
- Frameworks: React · Angular
- Reference: Core API · Theming · Accessibility
- Guides: Migrate from angular-gridster2 · Migrate from react-grid-layout

The current page is Ink with a 5 px Redline square before it (a grip). Others are Ink Muted; hover Ink.

**On this page** lists h2s; the section in view is Ink with the same grip marker. Below `lg` it becomes a disclosure button "On this page" at the top of the article.

**Article furniture:** h1 (Headline), lead (Lead), body (Body Docs, max 68ch), h2 with a hover anchor link ("Link to this section"), code blocks with a filename header and **Copy code**, React | Angular segmented tabs (choice remembered site-wide), tables with 1px Line rows and Label Mono headers, notes as a widget-like box (1px Rule border, Label Mono "Note"), prev/next links at the end ("Previous: Theming", "Next: Migrate from angular-gridster2"), and "Edit this page on GitHub".

### 2.1 Article draft: `/docs/accessibility`

- **h1:** Accessibility
- **Lead:** Every layout change in noir-grid works from the keyboard, works without dragging, and is announced to screen readers. This page lists exactly what users can do and what they hear.
- **h2 Keyboard map** — the table from `API.md` §18.1 (Key · When · Action), with keys as keycaps.
- **h2 What screen readers hear** — the announcement table from `API.md` §18.4 (Event · Default message · Example) and how to override it (`announcements` prop / input). Live example: a 4-widget grid with a visible caption mirror.
- **h2 Moving without dragging** — tap-to-place in three steps, and why a drag handle is required for WCAG 2.5.7.
- **h2 Focus** — where focus goes after a drop, a removal and a toolbox add (`API.md` §18.5).
- **h2 Reduced motion** — what changes under `prefers-reduced-motion` and the `--grid-transition-duration` variable.
- **h2 Right-to-left** — arrow keys follow visual direction; coordinates stay logical.
- **h2 Checklist for your app** — give every widget a `label`; keep the drag handle; give the grid region a label; do not bind undo shortcuts globally; test with VoiceOver and NVDA.

---

## 3. `/playground`

Operate surface. The canvas is a noir-grid instance; the options panel edits `GridOptions` live; the export panel prints code for the current state. State is mirrored in the URL query so a configuration can be shared.

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ options panel ──┐ ┌─ canvas  live grid, bubbles, row lines ────────────────────┐
│ x:0 y:0 w:3 h:9  │ │ x:3 y:0 w:9 h:6                                            │
│ framework        │ │ [Add widget] [Undo] [Redo]                                 │
│ cols, rowHeight  │ │ [Reset layout] [Copy link]                                 │
│ gap x / y        │ │                                                            │
│ compact          │ │                                                            │
│ preventCollision │ │                                                            │
│ maxRows          │ │                                                            │
│ resize handles   │ │                                                            │
│ dir, breakpoints │ │                                                            │
│                  │ │                                                            │
│                  │ └────────────────────────────────────────────────────────────┘
│                  │ ┌─ export  [React | Angular | JSON]  code + [Copy code] ─────┐
│                  │ │ x:3 y:6 w:9 h:3                                            │
│                  │ │                                                            │
│                  │ │                                                            │
│                  │ │                                                            │
└──────────────────┘ └────────────────────────────────────────────────────────────┘
```

Mobile (options open in a full-height sheet from **Options**; the canvas stays visible above the fold):

```
0         1         2         3
┌─ toolbar + [Options] ───────────────┐
└─────────────────────────────────────┘
┌─ canvas ────────────────────────────┐
│ x:0 y:1 w:4 h:7                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
┌─ export ────────────────────────────┐
│ x:0 y:8 w:4 h:5                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
└─────────────────────────────────────┘
```

| Region        | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| options panel | h1 (visually hidden on `lg`, "Playground"). Controls with visible labels: **Framework** React \| Angular · **Columns** number 1–24 · **Row height** range 24–160 px + number · **Gap** x and y numbers 0–48 px · **Compaction** vertical \| horizontal \| none · **Prevent collision** switch · **Max rows** number or "No limit" · **Resize handles** eight checkboxes drawn at the eight handle positions around a square · **Direction** LTR \| RTL · **Breakpoints** switch ("Use default breakpoints") · **Drag** and **Resize** switches. Every control is a native input; ranges and switches show their value. |
| canvas        | Toolbar: **Add widget** (auto-placed, focus moves to it), **Undo**, **Redo**, **Reset layout**, **Copy link**. Grid with bubbles and coordinate tags; widgets named A, B, C… with their tag. Region label "Playground grid". Empty state when every widget is removed: "No widgets. Add one with Add widget."                                                                                                                                                                                                                                                                                                          |
| export        | Segmented React \| Angular \| JSON; code for the current options and layout; **Copy code**. Invalid input never reaches the engine: a field that would throw `INVALID_OPTIONS` shows "Use a whole number from 1 to 24." under itself and keeps the last valid value.                                                                                                                                                                                                                                                                                                                                                   |

---

## 4. `/blocks`

Persuade-to-act page for registry content. **The v1 registry has one block, `dashboard`** (`REGISTRY.md` §4). This page shows it big and lists the composable items, and does not invent other blocks (see Coordinator decisions in the PR).

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h1 + line ──────────────────┐
│ x:0 y:0 w:6 h:2                       │
│                                       │
└───────────────────────────────────────┘
┌─ dashboard  live preview ───────────────────────────┐ ┌─ dashboard  info + comma┐
│ x:0 y:2 w:8 h:7                                     │ │ x:8 y:2 w:4 h:4         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ └─────────────────────────┘
│                                                     │ ┌─ what it includes ──────┐
│                                                     │ │ x:8 y:6 w:4 h:3         │
│                                                     │ │                         │
│                                                     │ │                         │
│                                                     │ │                         │
└─────────────────────────────────────────────────────┘ └─────────────────────────┘
┌─ items index (10 rows: name, purpose, add command) ─────────────────────────────┐
│ x:0 y:9 w:12 h:4                                                                │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

| Widget           | Content                                                                                                                                                                                                                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| heading          | **h1:** Blocks · **Line:** Complete layouts you install with one command and then own.                                                                                                                                                                                                                                                 |
| preview          | `dashboard` running live, region label "Dashboard block". Framework switch React \| Angular above it.                                                                                                                                                                                                                                  |
| info             | Title: dashboard · Line: A toolbox, a grid with saved layouts, undo, redo and reset, using the default breakpoints. · Commands: `npx @noir-ui/grid@latest add dashboard`, `npx shadcn@latest add https://grid.noir.io.vn/r/react/dashboard.json` (React), each with **Copy command** · **View the code** (opens the source on GitHub). |
| what it includes | grid, grid-item, widget-card, toolbox, layout-persist, grid-theme, with one line each.                                                                                                                                                                                                                                                 |
| items index      | Table: Item · What it is · Command. Ten rows from the registry index (`/r/index.json`), generated at build time.                                                                                                                                                                                                                       |

Mobile: one column; the preview gets a fixed height of 8 rows and scrolls inside its own grid region only if the block is taller.

---

## 5. `/changelog`

Read surface drawn as a revision table, generated at build time from the packages' `CHANGELOG.md` files (Changesets).

Desktop:

```
0      1      2      3      4      5      6      7      8      9      10     11
┌─ heading  h1 + line + feed link ──────┐
│ x:0 y:0 w:6 h:2                       │
│                                       │
└───────────────────────────────────────┘
┌─ revision table ────────────────────────────────────────────────────────────────┐
│ x:0 y:2 w:12 h:7                                                                │
│ Rev     | Date       | Package           | Changes                              │
│ 0.1.0   | 2026-..-.. | grid-core         | Added …                              │
│         |            | grid-react        | …                                    │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

- **h1:** Changelog · **Line:** Every release of the four packages. Versions follow semver; 0.x minors may change public API.
- Revision table columns: **Version** (Label Mono, links to the GitHub release) · **Date** (Label Mono, ISO) · **Package** · **Changes** (grouped Added / Changed / Fixed as written in the changeset). Newest first. Rows separated by 1px Line; release boundaries by 1px Rule.
- An **Atom feed** link ("Subscribe with Atom") in the heading widget.
- Mobile: each release is a block — version and date on one line, then per-package lists.

---

## 6. Shared states

| State           | Where                                     | Treatment                                                                                                                                                                             |
| --------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS off          | All pages                                 | Every page reads completely; grids render at their server positions; interactive controls that need JS are hidden with `<noscript>` styles, and the install commands stay selectable. |
| Copy failed     | Copy buttons                              | The field selects its text and the status region says "Copy failed. The text is selected; press Ctrl+C or Cmd+C."                                                                     |
| 404             | Unknown route                             | A grid with one static widget: h1 "Page not found", line "This address has no page. The docs index is the best place to look.", button **Open the docs**.                             |
| Loading islands | Docs examples, playground, blocks preview | The server render is the loading state (real positions, no spinners).                                                                                                                 |

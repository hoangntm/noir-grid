# noir-grid — Default component theme (`grid-theme`)

|           |                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Phase     | G3 — Design direction                                                                                                          |
| Date      | 2026-12-11                                                                                                                     |
| Values    | [`grid-theme.css`](./grid-theme.css) (source of truth)                                                                         |
| Contract  | `docs/spec/REGISTRY.md` §5 (variable names and meaning), `docs/spec/API.md` §16.3–16.5 and §18 (DOM attributes, focus, motion) |
| Consumers | G4a/G4b registry components, `@noir-ui/grid-{react,angular}/styles.css`, G5 registry build, G6 website                         |

The `grid-theme` item installs CSS variables only. It gives a grid the same drawn look as the website: square sheets with 1px object lines, a dashed red placeholder, CAD-style grips, and one accent. Every value is chosen so the default theme passes WCAG 2.2 AA on its own; anyone who overrides a colour takes over that guarantee (§2).

## 1. Variables

| Variable                     | Light (`:root`)                                                     | Dark (`.dark`)                                              | Used for                                                                                |
| ---------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `--grid-bg`                  | `transparent`                                                       | `transparent`                                               | Container background. Transparent so the grid sits on the app's own surface.            |
| `--grid-line`                | `#dce0e4`                                                           | `#20262d`                                                   | Row and column guide lines, drawn only while an interaction is active (§3). Decorative. |
| `--grid-item-bg`             | `#ffffff`                                                           | `#14181d`                                                   | Item surface                                                                            |
| `--grid-item-fg`             | `#111418`                                                           | `#e9ecef`                                                   | Item text                                                                               |
| `--grid-item-border`         | `#7f8893`                                                           | `#5e6873`                                                   | 1px item outline (object line)                                                          |
| `--grid-item-radius`         | `0px`                                                               | `0px`                                                       | Item corner radius                                                                      |
| `--grid-item-shadow`         | `none`                                                              | `none`                                                      | Item at rest (flat)                                                                     |
| `--grid-item-shadow-active`  | `0 1px 0 rgb(17 20 24 / .04), 0 12px 32px -8px rgb(17 20 24 / .22)` | `0 1px 0 rgb(0 0 0 / .4), 0 16px 40px -8px rgb(0 0 0 / .7)` | Lifted, dragging or resizing item                                                       |
| `--grid-placeholder-bg`      | `#efe1df`                                                           | `#251919`                                                   | Placeholder fill                                                                        |
| `--grid-placeholder-border`  | `#c8341a`                                                           | `#ff6b4a`                                                   | Placeholder 1px dashed outline                                                          |
| `--grid-handle-fg`           | `#4b535c`                                                           | `#9aa3ad`                                                   | Drag-handle glyph, resize grip outline at rest                                          |
| `--grid-handle-bg-hover`     | `#e6e9ec`                                                           | `#232931`                                                   | 24 px square behind the drag handle on hover                                            |
| `--grid-accent`              | `#c8341a`                                                           | `#ff6b4a`                                                   | Lifted outline, grips, pressed handle                                                   |
| `--grid-focus-ring`          | `#c8341a`                                                           | `#ff6b4a`                                                   | `:focus-visible` outline colour (2px solid, square)                                     |
| `--grid-focus-ring-offset`   | `2px`                                                               | `2px`                                                       | Outline offset                                                                          |
| `--grid-blocked`             | `#4b535c`                                                           | `#9aa3ad`                                                   | Hatching and outline for the blocked state (**proposed addition**, §5)                  |
| `--grid-transition-duration` | `180ms`                                                             | —                                                           | `transform` transitions; `0ms` under `prefers-reduced-motion: reduce`                   |
| `--grid-transition-easing`   | `cubic-bezier(0.22, 1, 0.36, 1)`                                    | —                                                           | Ease-out (quint); GSAP `power4.out`                                                     |
| `--grid-z-active`            | `10`                                                                | —                                                           | z-index of the moving item and its placeholder layer                                    |

`--grid-focus-ring` is a **colour**, not an `outline` shorthand. REGISTRY.md §5 does not say which; a colour keeps Tailwind's `outline-(--grid-focus-ring)` working and lets components fix the width at 2 px, which the a11y contract requires (`API.md` §18.5).

Geometry (`--grid-cols`, `--grid-row-height`, `--grid-gap-x`, `--grid-gap-y`) is not theme: the adapters set it inline from engine options (REGISTRY.md §5).

## 2. Contrast (WCAG 2.2 AA, computed 2026-12-11)

| Pair                                                   | Light | Dark  | Needs | Criterion                       |
| ------------------------------------------------------ | ----- | ----- | ----- | ------------------------------- |
| item fg on item bg                                     | 18.47 | 15.03 | 4.5   | 1.4.3                           |
| item border on item bg                                 | 3.59  | 3.14  | 3.0   | 1.4.11                          |
| item border on site film (`#f3f4f5` / `#0d1014`)       | 3.26  | 3.36  | 3.0   | 1.4.11                          |
| placeholder border on placeholder bg                   | 4.17  | 6.05  | 3.0   | 1.4.11 (PRD: placeholder ≥ 3:1) |
| placeholder border on `#ffffff` / `#0a0a0a` app ground | 5.30  | 7.03  | 3.0   | 1.4.11                          |
| focus ring on item bg                                  | 5.30  | 6.33  | 3.0   | 2.4.13 / 1.4.11                 |
| focus ring on `#ffffff` / `#0a0a0a` app ground         | 5.30  | 7.03  | 3.0   | 2.4.13                          |
| focus ring on `#0a0a0a` (light theme on a dark app)    | 3.74  | —     | 3.0   | 2.4.13                          |
| handle fg on item bg                                   | 7.80  | 6.97  | 3.0   | 1.4.11                          |
| handle fg on handle hover bg                           | 6.40  | 5.73  | 3.0   | 1.4.11                          |
| blocked on item bg                                     | 7.80  | 6.97  | 3.0   | 1.4.11                          |
| blocked on placeholder bg                              | 6.13  | 6.67  | 3.0   | 1.4.11                          |

`--grid-line` is decorative (state is carried by the placeholder, the lifted outline and announcements), so it has no contrast requirement.

**Overriding.** The defaults pass on white-ish and near-black app grounds. If you change `--grid-accent`, `--grid-focus-ring`, `--grid-placeholder-border` or `--grid-item-border`, re-check the pairs above against your own surfaces. The docs page `/docs/theming` carries this table and a one-line contrast check.

## 3. How the components consume the theme

Reference CSS for the registry components and the prebuilt `styles.css` (G4a/G4b implement it; Tailwind versions use the same values through `bg-(--grid-item-bg)` and friends). Selectors use the DOM contract from `API.md` §16.3–16.4. Boolean `data-*` attributes are matched as `="true"`.

```css
/* Container: guide lines only while something is moving (the CAD snap grid) */
.noir-grid {
  background: var(--grid-bg);
}
.noir-grid[data-grid-interacting='true'] {
  background-image:
    linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
  background-size:
    calc((100% + var(--grid-gap-x)) / var(--grid-cols)) 100%,
    100% calc(var(--grid-row-height) + var(--grid-gap-y));
}

/* Item */
.noir-grid-item {
  background: var(--grid-item-bg);
  color: var(--grid-item-fg);
  border: 1px solid var(--grid-item-border);
  border-radius: var(--grid-item-radius);
  box-shadow: var(--grid-item-shadow);
}
.noir-grid[data-grid-measured='true'] .noir-grid-item {
  transition: transform var(--grid-transition-duration)
    var(--grid-transition-easing);
}
.noir-grid-item:focus-visible,
[data-grid-drag-handle]:focus-visible {
  outline: 2px solid var(--grid-focus-ring);
  outline-offset: var(--grid-focus-ring-offset);
}

/* Lifted / dragging / resizing: red outline, shadow, grips */
.noir-grid-item:is(
  [data-lifted='true'],
  [data-dragging='true'],
  [data-resizing='true']
) {
  border-color: var(--grid-accent);
  box-shadow: var(--grid-item-shadow-active);
  z-index: var(--grid-z-active);
}
.noir-grid-item:is([data-dragging='true'], [data-resizing='true']) {
  transition: none;
}

/* Placeholder: the dashed hidden line */
.noir-grid-placeholder {
  background: var(--grid-placeholder-bg);
  outline: 1px dashed var(--grid-placeholder-border);
  outline-offset: -1px;
  border-radius: var(--grid-item-radius);
  pointer-events: none;
}

/* Blocked (proposal §5): hatching on the moving item; placeholder unchanged */
.noir-grid-item[data-blocked='true'] {
  background-image: repeating-linear-gradient(
    135deg,
    var(--grid-blocked) 0 1px,
    transparent 1px 6px
  );
  border-style: dashed;
  border-color: var(--grid-blocked);
}
.noir-grid[data-grid-blocked='true'] {
  cursor: not-allowed;
}

/* Drag handle: 24 × 24 hit area, glyph inherits currentColor */
[data-grid-drag-handle] {
  inline-size: 24px;
  block-size: 24px;
  display: inline-grid;
  place-items: center;
  color: var(--grid-handle-fg);
  background: transparent;
  border: 0;
  border-radius: var(--grid-item-radius);
}
[data-grid-drag-handle]:hover {
  background: var(--grid-handle-bg-hover);
  color: var(--grid-item-fg);
}
[data-grid-drag-handle][aria-pressed='true'] {
  color: var(--grid-accent);
}
[data-grid-drag-handle]:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Resize handle: 24 × 24 hit area centred on the edge/corner, 7 px visible grip */
[data-grid-resize-handle] {
  position: absolute;
  inline-size: 24px;
  block-size: 24px;
}
[data-grid-resize-handle]::after {
  content: '';
  position: absolute;
  inset: 50% auto auto 50%;
  inline-size: 7px;
  block-size: 7px;
  translate: -50% -50%;
  background: var(--grid-item-bg);
  border: 1px solid var(--grid-handle-fg);
  opacity: 0;
}
.noir-grid-item:is(:hover, :focus-within) [data-grid-resize-handle]::after {
  opacity: 1;
}
.noir-grid-item:is(
    [data-lifted='true'],
    [data-dragging='true'],
    [data-resizing='true']
  )
  [data-grid-resize-handle]::after {
  opacity: 1;
  border-color: var(--grid-accent);
}
@media (pointer: coarse) {
  [data-grid-resize-handle='se']::after {
    opacity: 1;
  }
}
```

Notes:

- **Grips on all four corners while lifted.** The `widget-card` item renders the item's effective resize handles; when an item has only `se`, the other three corners get decorative grips (`aria-hidden`, `pointer-events: none`) while lifted, so the lifted state reads the same everywhere.
- **Not by colour alone.** Lifted = accent outline **and** shadow **and** grips **and** `aria-pressed`; blocked = hatching **and** dashed outline **and** cursor **and** the announcement (WCAG 1.4.1).
- **Transitions:** only `transform`, only after measurement, never on the moving element (`API.md` §16.5, §18.7).
- **Forced colours:** under `@media (forced-colors: active)` components set `outline-color: Highlight` for focus and lifted, `border-color: CanvasText` for items and `GrayText` hatching for blocked, and drop shadows.

## 4. Tailwind v4 mapping

The registry item emits (REGISTRY.md §5 shape):

```json
{
  "cssVars": {
    "theme": {
      "color-grid-accent": "var(--grid-accent)",
      "color-grid-line": "var(--grid-line)",
      "color-grid-item": "var(--grid-item-bg)",
      "color-grid-item-foreground": "var(--grid-item-fg)",
      "color-grid-item-border": "var(--grid-item-border)",
      "color-grid-placeholder": "var(--grid-placeholder-bg)",
      "color-grid-placeholder-border": "var(--grid-placeholder-border)",
      "color-grid-focus": "var(--grid-focus-ring)",
      "radius-grid-item": "var(--grid-item-radius)",
      "shadow-grid-active": "var(--grid-item-shadow-active)"
    },
    "light": {
      "grid-bg": "transparent",
      "grid-line": "#dce0e4",
      "...": "every :root value in grid-theme.css"
    },
    "dark": {
      "grid-bg": "transparent",
      "grid-line": "#20262d",
      "...": "every .dark value in grid-theme.css"
    }
  },
  "css": {
    "@media (prefers-reduced-motion: reduce)": {
      ":root": { "--grid-transition-duration": "0ms" }
    }
  }
}
```

which shadcn (and `noir-grid add`) writes as:

```css
@theme inline {
  --color-grid-accent: var(--grid-accent);
  --color-grid-line: var(--grid-line);
  --color-grid-item: var(--grid-item-bg);
  --color-grid-item-foreground: var(--grid-item-fg);
  --color-grid-item-border: var(--grid-item-border);
  --color-grid-placeholder: var(--grid-placeholder-bg);
  --color-grid-placeholder-border: var(--grid-placeholder-border);
  --color-grid-focus: var(--grid-focus-ring);
  --radius-grid-item: var(--grid-item-radius);
  --shadow-grid-active: var(--grid-item-shadow-active);
}
:root {
  /* light values */
}
.dark {
  /* dark values */
}
```

- With the `@theme inline` block, utilities like `bg-grid-item`, `text-grid-item-foreground`, `border-grid-item-border`, `outline-grid-focus`, `rounded-grid-item`, `shadow-grid-active` exist. The registry components themselves use the variable syntax (`bg-(--grid-item-bg)`, `outline-(--grid-focus-ring)`), which works with or without the `@theme` entries (REGISTRY.md §3), so the `theme` keys beyond `color-grid-accent` are a convenience for users' own widgets. **Proposal:** extend `cssVars.theme` from one key to the ten above (§5).
- `inline` matters: it makes the utility read the variable at use time, so `.dark` switches the colour without regenerating CSS.
- Non-Tailwind projects import `@noir-ui/grid-react/styles.css` or `@noir-ui/grid-angular/styles.css`, which contain `grid-theme.css` plus §3, and may add the OS fallback `@media (prefers-color-scheme: dark) { :root:not(.light) { …dark values… } }`.

**Following a shadcn theme instead.** The defaults are noir-grid's own look. To make the grid follow the app's shadcn tokens, override after the theme block, then re-check §2:

```css
:root,
.dark {
  --grid-item-bg: var(--card);
  --grid-item-fg: var(--card-foreground);
  --grid-item-border: var(--border);
  --grid-item-radius: var(--radius);
  --grid-accent: var(--primary);
  --grid-focus-ring: var(--ring);
}
```

shadcn's default `--border` and `--ring` are light greys that do **not** reach 3:1 against white; keep noir-grid's `--grid-item-border` and `--grid-focus-ring` (or darker values) when you need WCAG 1.4.11 and 2.4.13.

## 5. Spec proposals (need G4a/G4b/G5 agreement)

| #   | Proposal                                                                                                                                       | Why                                                                                     | Affects                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| T1  | Add `--grid-blocked` to the `grid-theme` contract                                                                                              | The brief asks for a blocked state; REGISTRY §5 has no variable for it                  | REGISTRY.md §5                                                |
| T2  | Adapters set `data-blocked="true"` on the moving item root and `data-grid-blocked="true"` on the container while `interaction.blocked` is true | `blocked` is in the snapshot (`API.md` §3.3) but has no DOM hook, so CSS cannot show it | API.md §16.3, §16.4, §17.2 (DOM contract, not TypeScript API) |
| T3  | The placeholder element carries `className="noir-grid-placeholder"` and `data-grid-placeholder=""`                                             | The item and container have stable classes; the placeholder has none                    | API.md §16.4, §17.3                                           |
| T4  | Boolean `data-*` attributes render as `"true"`/`"false"` (React's default) in both adapters                                                    | Theme selectors need one form; Angular host bindings must match React                   | API.md §16.3, §17.4                                           |
| T5  | `cssVars.theme` carries the ten `color-grid-*`/`radius-grid-item`/`shadow-grid-active` keys of §4                                              | Lets users style their own widgets with `bg-grid-item` etc.                             | REGISTRY.md §5                                                |
| T6  | `--grid-focus-ring` is a colour; width is fixed at 2px in components                                                                           | Resolves an ambiguity in REGISTRY §5                                                    | REGISTRY.md §5                                                |

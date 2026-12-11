---
name: noir-grid
description: Accessible dashboard grid for React and Angular. The site is drawn as a technical sheet and built on its own grid.
colors:
  film: '#F3F4F5'
  sheet: '#FFFFFF'
  ink: '#111418'
  ink-muted: '#4B535C'
  rule: '#7F8893'
  line: '#DCE0E4'
  redline: '#C8341A'
  redline-hover: '#A82A12'
  redline-wash: '#EFE1DF'
  on-redline: '#FFFFFF'
  film-dark: '#0D1014'
  sheet-dark: '#14181D'
  ink-dark: '#E9ECEF'
  ink-muted-dark: '#9AA3AD'
  rule-dark: '#5E6873'
  line-dark: '#20262D'
  redline-dark: '#FF6B4A'
  redline-hover-dark: '#FF8A6E'
  redline-wash-dark: '#251919'
  on-redline-dark: '#0D1014'
typography:
  display:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(2.5rem, 1.6rem + 3.2vw, 4.25rem)'
    fontWeight: 650
    lineHeight: 0.98
    letterSpacing: '-0.035em'
  headline:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(1.75rem, 1.3rem + 1.5vw, 2.75rem)'
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: '-0.025em'
  title:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.9375rem'
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: '-0.005em'
  lead:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(1.0625rem, 1rem + 0.3vw, 1.1875rem)'
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: '0em'
  body:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: '0em'
  body-docs:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.0625rem'
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: '0em'
  small:
    fontFamily: "Archivo, 'Archivo Fallback', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: '0em'
  label-mono:
    fontFamily: "'Martian Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: '0em'
  tag-mono:
    fontFamily: "'Martian Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"
    fontSize: '0.6875rem'
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: '0em'
  code:
    fontFamily: "'Martian Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"
    fontSize: '0.8125rem'
    fontWeight: 400
    lineHeight: 1.7
    letterSpacing: '0em'
rounded:
  none: '0px'
spacing:
  3xs: '4px'
  2xs: '8px'
  xs: '12px'
  sm: '16px'
  md: '24px'
  lg: '32px'
  xl: '48px'
  2xl: '64px'
  3xl: '96px'
  4xl: '128px'
components:
  button-primary:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.film}'
    typography: '{typography.title}'
    rounded: '{rounded.none}'
    padding: '0 16px'
    height: '40px'
  button-primary-hover:
    backgroundColor: '{colors.ink-muted}'
    textColor: '{colors.film}'
  button-secondary:
    backgroundColor: '{colors.sheet}'
    textColor: '{colors.ink}'
    typography: '{typography.title}'
    rounded: '{rounded.none}'
    padding: '0 16px'
    height: '40px'
  widget:
    backgroundColor: '{colors.sheet}'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
    padding: '24px'
  widget-title-block:
    backgroundColor: '{colors.sheet}'
    textColor: '{colors.ink}'
    typography: '{typography.display}'
    rounded: '{rounded.none}'
    padding: '32px'
  coordinate-tag:
    backgroundColor: '{colors.film}'
    textColor: '{colors.redline}'
    typography: '{typography.tag-mono}'
    padding: '0 6px'
    height: '16px'
  placeholder:
    backgroundColor: '{colors.redline-wash}'
    textColor: '{colors.redline}'
    rounded: '{rounded.none}'
  keycap:
    backgroundColor: '{colors.film}'
    textColor: '{colors.ink}'
    typography: '{typography.tag-mono}'
    rounded: '{rounded.none}'
    padding: '5px 7px'
    height: '26px'
  command-field:
    backgroundColor: '{colors.sheet}'
    textColor: '{colors.ink}'
    typography: '{typography.code}'
    rounded: '{rounded.none}'
    padding: '0 6px 0 16px'
    height: '48px'
---

# Design System: noir-grid

<!-- Written in G3 (design direction) before the site exists. Values are normative; G6 builds to them. Re-run `impeccable document` after G6 to reconcile with the shipped code. -->

## Overview

**Creative North Star: "The Working Drawing"**

The site is a sheet from a drawing set, and the drawing is live. Architects lay a building on a structural grid: numbered column lines, objects placed between them, dimensions written beside them, changes marked in red. noir-grid does the same thing to a dashboard, so the site borrows that grammar and makes it functional. The column lines you see are the real columns of the page grid. The coordinate tag on a widget is that widget's real layout record. The redline marks the thing that is changing right now. Nothing in the drawing is decoration: if a line, number or mark appears, it is true about the layout under it.

"The page is the grid" is literal. Every section of the landing is a noir-grid layout of widgets on one continuous 12/8/4-column grid that runs from the header to the footer. The headline itself sits in a static widget, so hovering it shows `x:0 y:0 · w:6 h:5 · static`. The hero is a working dashboard you can rearrange with a mouse, a finger or the keyboard before you have read a word of the docs.

The direction refuses three category defaults: the near-black page with one neon accent and glowing edges, the dashboard-template hero full of sparklines and fake revenue charts, and the purple-gradient developer-tool landing. The widgets on this site show the product's own mechanism (layout JSON, keyboard map, screen-reader output, undo history) instead of synthetic business metrics.

**Key Characteristics:**

- One continuous column grid, drawn as 1px construction lines, visible from header to footer.
- Sharp corners everywhere (0px radius). Objects are drawn with 1px object lines, never filled cards with soft shadows.
- One accent, Redline, reserved for what is changing, selected or focused.
- Archivo for words, Martian Mono for numbers, coordinates and code.
- Motion only where the layout changes: items glide to new cells, sizes snap.
- Both themes are first-class: Film (light) and Night (dark), following the OS until the visitor chooses.

## Colors

A restrained drafting palette: cool neutral film, graphite ink, and one red for markup.

### Primary

- **Redline** (#C8341A light, #FF6B4A dark): the reviewer's red pencil. Focus rings, the lifted widget's outline and grips, the placeholder's dashed outline, coordinate tags, the highlighted line in the live layout JSON, the current item in navigation. 4.81:1 on Film, 5.30:1 on Sheet (light); 6.77:1 on Night, 6.33:1 on Night sheet (dark), so it is legal for small text as well as for UI.
- **Redline Hover** (#A82A12 light, #FF8A6E dark): pressed or hovered redline controls only.
- **Redline Wash** (#EFE1DF light, #251919 dark): the placeholder fill and text selection. Redline on Wash is 4.17:1 (light) and 6.05:1 (dark), so the dashed placeholder outline clears 3:1 against its own fill and against the page.
- **On Redline** (#FFFFFF light, #0D1014 dark): text on a redline fill (5.30:1 / 6.77:1). Redline fills are rare: the keycap press flash and the "Copied" confirmation.

### Neutral

- **Film** (#F3F4F5 / #0D1014): the page ground. Light Film is the milky cool white of drafting film, not cream paper. Night is graphite with a blue cast, not pure black.
- **Sheet** (#FFFFFF / #14181D): widget surfaces, command fields, code blocks.
- **Ink** (#111418 / #E9ECEF): all primary text and the primary button. 16.77:1 on Film, 16.08:1 on Night.
- **Ink Muted** (#4B535C / #9AA3AD): secondary text, handle glyphs, hatching, grid bubble numbers. 7.09:1 on Film, 7.46:1 on Night.
- **Rule** (#7F8893 / #5E6873): object lines. Widget borders, control borders, keycap borders, table outer borders. 3.26:1 on Film and 3.59:1 on Sheet (light); 3.36:1 on Night and 3.14:1 on Night sheet (dark). This clears WCAG 1.4.11 for component boundaries.
- **Line** (#DCE0E4 / #20262D): construction lines. Column lines, row lines while dragging, dividers inside a widget. Decorative only; never the sole carrier of meaning.

### Verified contrast (WCAG 2.2, relative luminance, computed 2026-12-11)

| Pair                      | Light | Dark  | Requirement               |
| ------------------------- | ----- | ----- | ------------------------- |
| Ink on Film               | 16.77 | 16.08 | 4.5 (text)                |
| Ink on Sheet              | 18.47 | 15.03 | 4.5                       |
| Ink Muted on Film         | 7.09  | 7.46  | 4.5                       |
| Ink Muted on Sheet        | 7.80  | 6.97  | 4.5                       |
| Ink Muted on Redline Wash | 6.13  | 6.67  | 4.5                       |
| Redline on Film           | 4.81  | 6.77  | 4.5 (tags are text)       |
| Redline on Sheet          | 5.30  | 6.33  | 4.5                       |
| Redline on Redline Wash   | 4.17  | 6.05  | 3.0 (placeholder outline) |
| On Redline on Redline     | 5.30  | 6.77  | 4.5                       |
| Rule on Film              | 3.26  | 3.36  | 3.0 (UI boundary)         |
| Rule on Sheet             | 3.59  | 3.14  | 3.0                       |

G6 re-verifies every pair with axe and the Lighthouse accessibility audit after build. Any new colour pair added later is added to this table first.

### Named Rules

**The Redline Rule.** Redline marks only what is changing, selected or focused. It never fills a section, never colours a heading, never decorates. If a screenshot of an idle page shows redline anywhere except the current-page marker in the nav, something is wrong.

**The Two Lines Rule.** There are exactly two line weights of meaning: Rule (object line, 3:1, the edge of a thing) and Line (construction line, decorative, the grid behind things). A third grey for borders is a bug.

**The Real Ground Rule.** Film is a surface, not a gradient. No noise, no vignette, no radial glow behind the hero. The only texture on the page is the grid, and the grid is real.

## Typography

**Sans:** Archivo (Omnibus-Type, SIL Open Font License 1.1), variable, weight axis 100–900 used at 400–650, width axis pinned at 100. Self-hosted from `@fontsource-variable/archivo` (`archivo-latin-wght-normal.woff2`, 34.9 KB). A grotesque with squared curves and crisp terminals; it reads like the lettering on a technical sheet without imitating a stencil.

**Mono:** Martian Mono (Evil Martians, SIL Open Font License 1.1), variable, weight 400–500 used. Self-hosted from `@fontsource-variable/martian-mono` (`martian-mono-latin-wght-normal.woff2`, 23.6 KB). Squared forms that sit naturally beside Archivo; tabular by construction; unambiguous `0 O 1 l I`.

Total font payload: 58.5 KB (latin subset). Only Archivo is preloaded. Both use `font-display: swap` with a metric-matched local fallback (`size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`) generated at build time, preferably by Astro's built-in fonts API, else by `fontaine` as a dev dependency, so the swap causes no layout shift. Add `latin-ext` and `vietnamese` subsets only if content needs them (the site is English).

**Where mono is allowed:** coordinates, numbers in the spec strip, code, commands, keycaps, version numbers, dates in the changelog. Never for headings, buttons or body copy. Mono is measurement, not costume.

### Hierarchy

- **Display** (650, 68px at ≥1200 down to 40px at 390, line-height 0.98, tracking -0.035em, `text-wrap: balance`, max 13ch): the h1 in the title-block widget. One per page.
- **Headline** (600, 44px to 28px, 1.06, -0.025em): section h2s and docs h1s.
- **Title** (600, 15px, 1.3, -0.005em): widget titles, button labels, docs h3 at 17px.
- **Lead** (400, 19px to 17px, 1.45, max 44ch): the hero sub-line and section intro lines.
- **Body** (400, 16px, 1.55, max 68ch): landing copy, UI text.
- **Body Docs** (400, 17px, 1.65, max 68ch): docs articles.
- **Small** (400, 14px, 1.45): helper text, table cells, footer.
- **Label Mono** (500, 12px, 1.35): spec-strip labels, table headers, changelog dates, version tag. The smallest size for text that carries content.
- **Tag Mono** (500, 11px, 1.45): coordinate tags and grid bubbles only. These are `aria-hidden` chrome that repeats information available elsewhere (the layout JSON and the announcements).
- **Code** (400, 13px, 1.7): code blocks, commands, the layout JSON.

Numbers set in Archivo use `font-variant-numeric: tabular-nums` wherever they line up (tables, the spec strip).

## Layout

### The page grid

The page is one noir-grid layout per section, laid on one continuous column grid. Columns and gaps are identical to the engine's metrics (`API.md` §5.2: `colWidth = (W − gapX × (cols − 1)) / cols`, no outer gap), so CSS Grid with `grid-template-columns: repeat(cols, 1fr); column-gap: gapX` and the engine's `toPixels` put an item on the same pixels.

| Breakpoint | Viewport    | Page margin | Container `W` (engine `minWidth`) | `cols` | `rowHeight` | `gap` [x, y] |
| ---------- | ----------- | ----------- | --------------------------------- | ------ | ----------- | ------------ |
| `lg`       | ≥ 1200 px   | 32 px       | ≥ 1136 px, capped at 1376 px      | 12     | 64 px       | [24, 24]     |
| `md`       | 768–1199 px | 32 px       | ≥ 704 px                          | 8      | 64 px       | [16, 16]     |
| `sm`       | < 768 px    | 16 px       | ≥ 0 px                            | 4      | 56 px       | [16, 16]     |

- Engine options for every site grid: `breakpoints: [{ name: 'lg', minWidth: 1136, cols: 12 }, { name: 'md', minWidth: 704, cols: 8 }, { name: 'sm', minWidth: 0, cols: 4 }]`, `compact: 'vertical'`, `rowHeight` and `gap` from the table (set per breakpoint by the site on `breakpointChange`).
- Above 1440 px the container stays 1376 px wide and centres; the margins grow.
- Column width at reference sizes: 92.7 px at 1440, 72.7 px at 1200, 74 px at 768, 77.5 px at 390.
- Static sections compile their layouts to CSS Grid at build time (per-breakpoint `grid-area` in container queries on the grid container, using the thresholds above). Only interactive grids hydrate the engine. See `docs/design/DECISIONS.md` §2.
- `sm` uses 4 columns, not the library's 2-column `xs` preset, so the 12 → 8 → 4 breakpoint story holds on phones (OPEN_QUESTIONS Q5 proportional derivation).

### Spacing

A 4 px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Inside widgets: 24 px padding at `lg` and `md`, 16 px at `sm`; the title-block widget uses 32 px (`lg`) and 20 px (`sm`). Between sections: 96 px at `lg`, 64 px at `md`, 48 px at `sm`. Headings get more space above than below (section h2 sits 0 px from its widget's top padding; the line under it follows at 12 px).

### Density and reading

- Landing: one section per screen at 1440 × 900, each section one or two screens tall.
- Docs and changelog are Read surfaces on the same column grid: contents list 3 columns, article 6 columns (max 68ch), on-this-page 3 columns at `lg`; contents collapses into a sheet menu below `lg`.

## Blueprint Language

The drawing grammar, each element with its job. Use only these; add nothing that is not true about the layout.

| Element            | Drafting source           | On the site                                                                                                                                                                                                     | Rules                                                                                                                                                                                                                                                               |
| ------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Column lines**   | Structural grid lines     | 1px Line-coloured bands at each column's two edges, so gutters read as narrow empty lanes. One fixed, `aria-hidden` layer behind the page, from header to footer.                                               | Columns only. Never a full graph-paper mesh at rest.                                                                                                                                                                                                                |
| **Row lines**      | Snap grid                 | Horizontal 1px Line at every row pitch, inside an interactive grid, **only while an interaction is active** (`[data-grid-interacting="true"]`).                                                                 | Appears and disappears instantly, no fade.                                                                                                                                                                                                                          |
| **Grid bubbles**   | Column grid labels        | Column indices `0`–`11` (`0`–`7`, `0`–`3`) in Tag Mono above the hero grid, left-aligned to each column.                                                                                                        | Model coordinates (0-based), matching the JSON. Hero only. `aria-hidden`.                                                                                                                                                                                           |
| **Coordinate tag** | Dimension text            | `x:3 y:1 · w:4 h:2` in Tag Mono, Redline on Film, sitting on the widget's top border 12 px from its inline-start corner, with a Film background that cuts the border line. Appends `· static` for static items. | Shows on pointer hover after 120 ms dwell, on `:focus-visible`, and for the whole lift. Hides instantly. `aria-hidden`. Uses model coordinates (0-based); spoken announcements use 1-based columns and rows (`API.md` §18.4). Shows the active breakpoint's values. |
| **Dimension line** | Dimension line with ticks | While resizing, a 1px Redline line along the placeholder's top edge with 5 px end ticks and the tag `w:4 h:3` centred on it.                                                                                    | Resize only.                                                                                                                                                                                                                                                        |
| **Grips**          | CAD selection grips       | 7 × 7 px squares, 1px Redline border, Sheet fill, centred on the four corners of the lifted widget. The `se` grip doubles as the visible resize handle.                                                         | Lifted, dragging or resizing only (and on touch, the `se` grip is always visible on resizable widgets).                                                                                                                                                             |
| **Hidden line**    | Dashed hidden outline     | The placeholder: 1px dashed Redline outline over Redline Wash. Means "where it will land".                                                                                                                      | One per grid, during an interaction only.                                                                                                                                                                                                                           |
| **Hatching**       | Section poché             | 45° 1px lines at 6 px pitch in Ink Muted. Means "cannot go here": the blocked state.                                                                                                                            | Blocked state only. Never ornamental.                                                                                                                                                                                                                               |
| **Title block**    | Sheet title block         | The hero spec strip (licence, dependencies, React, Angular) and the footer (project, licence, version, source).                                                                                                 | Facts only. No stamps, signatures, "approved by" or invented sheet numbers.                                                                                                                                                                                         |
| **Revision table** | Revision block            | The changelog: version, date, changes.                                                                                                                                                                          | Real releases only.                                                                                                                                                                                                                                                 |

## Elevation & Depth

Flat by default. A widget is a drawn object: Sheet fill plus a 1px Rule border, no shadow (`--grid-item-shadow: none`). Depth appears once, when a widget is physically picked up.

**Shadow Vocabulary**

- **Lift, light** (`0 1px 0 rgb(17 20 24 / 0.04), 0 12px 32px -8px rgb(17 20 24 / 0.22)`): the lifted, dragging or resizing widget.
- **Lift, dark** (`0 1px 0 rgb(0 0 0 / 0.4), 0 16px 40px -8px rgb(0 0 0 / 0.7)`): the same in Night.

**The One Lift Rule.** At most one element on the page casts a shadow at any time: the widget in hand. Menus and the mobile sheet use a 1px Rule border, not a shadow.

## Shapes

Every corner is square (0 px): widgets, buttons, inputs, keycaps, code blocks, focus rings, the placeholder. The drawing has no rounded rectangles. Small square grips (7 px) are the only "handle" shape. Keycaps are the one object with a thicker edge: a 2 px bottom border, like a drafting template's raised key.

## Components

### Widget (grid item)

The drawn object. Sheet fill, 1px Rule border, 0 radius, 24 px padding, title in Title style with the drag handle at the inline-end of the title row.

| State                             | Trigger (`data-*` from `API.md` §16.3)                                        | Treatment                                                                                                                                                                                 |
| --------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rest                              | —                                                                             | Sheet, 1px Rule border, no shadow.                                                                                                                                                        |
| Hover                             | pointer over the item (`pointer: fine`)                                       | Coordinate tag after 120 ms. Handle glyph goes Ink. No colour change on the surface.                                                                                                      |
| Focus visible                     | `:focus-visible` on the keyboard target                                       | 2px solid Redline outline, 2px offset, square. Coordinate tag visible.                                                                                                                    |
| Lifted (keyboard or tap-to-place) | `data-lifted`                                                                 | 1px Redline border, four grips, Lift shadow, coordinate tag live-updating, drag handle `aria-pressed="true"` and Redline. Raised to `--grid-z-active`.                                    |
| Dragging (pointer)                | `data-dragging`                                                               | Same as Lifted, plus `cursor: grabbing` on the page. Tracks the pointer 1:1, never transitions.                                                                                           |
| Resizing                          | `data-resizing`                                                               | Same as Lifted, plus the dimension line on the placeholder.                                                                                                                               |
| Displaced                         | `data-displaced`                                                              | No styling. It glides to its new cell (`--grid-transition-duration`, `--grid-transition-easing`).                                                                                         |
| Static                            | `data-static`                                                                 | No drag handle, no grips; the tag appends `· static`. Cursor stays default.                                                                                                               |
| Not draggable                     | handle `disabled`                                                             | Handle glyph at Ink Muted with `opacity: 0.4`; the tag still shows.                                                                                                                       |
| Blocked                           | `data-blocked` on the moving item and placeholder (proposal, see THEME.md §5) | Hatching overlay on the moving item, `cursor: not-allowed` during pointer drags, tag reads `blocked`. The placeholder stays at the last valid cell, unchanged. No shake, no colour flash. |

### Placeholder

The hidden line: 1px dashed Redline outline, Redline Wash fill, coordinate tag of the target cell. Appears and moves instantly (it is information, not an object). `aria-hidden`.

### Drag handle

A native `<button>` with a 24 × 24 px hit area and a 12 × 12 px glyph of six 2 px squares (2 columns × 3 rows) drawn as inline SVG. Ink Muted at rest, Ink on hover with a Line-coloured 24 px square behind it, Redline when `aria-pressed="true"`. Focus: the standard ring on the button.

### Resize handle

Not focusable (`aria-hidden`; keyboard resize is Shift + arrows). Visible glyph is the `se` grip (7 px square) at the corner; the hit area is 24 × 24 px centred on the corner. Shows on hover and focus-within at `pointer: fine`, always on touch for resizable widgets.

### Buttons

One pair, square, 40 px tall (44 px at `pointer: coarse`), Title type, 16 px horizontal padding.

- **Primary:** Ink fill, Film text. Hover: Ink Muted fill. Press: `translateY(1px)` for 80 ms. Focus: Redline ring, 2 px offset.
- **Secondary:** Sheet fill, 1px Rule border, Ink text. Hover: border Ink. Press and focus as primary.
- **Text link:** Ink, 1px underline in Rule at 4 px offset; hover thickens to 2 px in Ink. Never "Learn more".
- **Copy buttons** swap their label to "Copied" for 2 s, announce "Copied to clipboard" in the site's polite status region (not the grid's assertive region), and return.
- **Disabled:** 40% opacity, `cursor: not-allowed`, still in the tab order only when it explains itself with `aria-disabled` and a description.

### Command field

Sheet fill, 1px Rule border, 48 px tall, Code type, a muted `$` prompt, the command, and a primary "Copy command" button inside the field's inline-end. Below 480 px the button drops under the command at full width.

### Keycap

Tag Mono on Film, 1px Rule border with a 2 px bottom edge, 26 px tall, min 26 px wide, arrow keys drawn as inline SVG arrows (not Unicode glyphs). **Pressed:** Redline fill and On Redline text for 160 ms, then back (the keyboard demo only).

### Navigation

64 px header (56 px at `sm`): wordmark `noir-grid` (Archivo 700, 18 px, -0.02em), links Docs · Playground · Blocks · Changelog in Body Ink Muted, the version tag in Label Mono, the GitHub mark (monochrome Ink SVG) and the theme toggle at the inline end. Current page: Ink text with a 1 px Redline underline at 6 px offset. Below 768 px a "Menu" button opens a full-screen sheet: Film ground, links at Headline size, 1px Rule dividers, focus trapped, Escape closes.

### Theme toggle

Icon button (sun / moon line icons, 1.5 px stroke, 20 px), `aria-label="Switch to dark theme"` / `"Switch to light theme"`. The theme follows `prefers-color-scheme` until the visitor chooses; the choice is stored in `localStorage` and applied by an inline head script before first paint (`<html class="dark">`, `color-scheme`), so there is no flash.

### Spec strip (title block)

A one-row widget split into equal cells by 1px Line dividers. Each cell: a Label Mono label (Ink Muted) and a value in Archivo 600 18 px with tabular numerals. Facts only, each traceable to the repo.

### Code block

Sheet fill, 1px Rule border, Code type, 16 px padding, a header row with the file name in Label Mono and a "Copy code" text button. Syntax colours stay within Ink, Ink Muted and Redline (Redline for the highlighted line only). Tabs for React / Angular use the segmented control.

### Segmented control

Used for React | Angular in docs and for Desktop | Tablet | Mobile in the breakpoint moment. A row of square cells with 1px Rule borders; the selected cell has an Ink fill and Film text (`aria-pressed` buttons or a `radiogroup`, never timed tabs).

### Site-wide browser surfaces

`::selection` Redline Wash with Ink text; `caret-color` Redline; `scrollbar-color: var(--rule) transparent`; `text-underline-offset: 4px`; `accent-color` Redline for native checkboxes and ranges in the playground.

## Motion

Motion exists to show where a layout went. Widgets glide to new cells; sizes snap; nothing on the page moves because the page scrolled, except inside the one pinned breakpoint moment. Full choreography in `docs/design/MOTION.md`.

### Tokens

| Token            | Value                            | GSAP             | Use                                                          |
| ---------------- | -------------------------------- | ---------------- | ------------------------------------------------------------ |
| `--dur-press`    | 80 ms                            | `0.08`           | Button press, keycap press-in                                |
| `--dur-fast`     | 120 ms                           | `0.12`           | Hover colour, tag reveal, keyboard step of the lifted widget |
| `--dur-reflow`   | 180 ms                           | `0.18`           | Displaced widgets gliding (`--grid-transition-duration`)     |
| `--dur-flip`     | 420 ms                           | `0.42`           | Breakpoint change on the same widget set                     |
| `--dur-drop`     | 420 ms                           | `0.42`           | Hero widget drop                                             |
| `--dur-draw`     | 400 ms                           | `0.4`            | One column line drawing                                      |
| `--ease-out`     | `cubic-bezier(0.22, 1, 0.36, 1)` | `"power4.out"`   | Arrivals and reflow (`--grid-transition-easing`)             |
| `--ease-in-out`  | `cubic-bezier(0.65, 0, 0.35, 1)` | `"power2.inOut"` | On-screen state changes: breakpoint flip, line draw          |
| `--ease-in`      | `cubic-bezier(0.32, 0, 0.67, 0)` | `"power2.in"`    | Falling widgets (they land, then stop)                       |
| `--stagger-line` | 40 ms                            | `stagger: 0.04`  | Column lines, left to right                                  |
| `--stagger-drop` | 80 ms                            | `stagger: 0.08`  | Hero widgets                                                 |

### Rules

- **Transform and opacity only.** Never animate `width`, `height`, `top`, `left`, `margin`, `padding`, `clip-path` or `grid-*`. Size changes snap (`API.md` §18.7).
- **The hand is never animated.** A pointer-dragged widget tracks the pointer 1:1 with `transition: none`.
- **Keyboard steps are fast.** The lifted widget moves to its next cell in 120 ms (`--dur-fast`), displaced neighbours in 180 ms. Long enough to follow, short enough never to wait for.
- **No scroll-triggered fades.** Sections are visible at rest. The only scroll-linked motion is the pinned breakpoint moment.
- **No loops, no pulses, no glow.** The keyboard demo stops after one pass and has a pause control.
- **Reduced motion** (`prefers-reduced-motion: reduce`): every duration becomes 0, the hero shows its final layout at first paint, the breakpoint moment becomes three static drawings side by side, the keyboard demo becomes a static transcript, and the grid's `--grid-transition-duration` is `0ms`. Placeholder, grips, hatching and announcements carry all meaning, so nothing is lost.

## Voice & Copy

**Voice card**

```
Voice: drawing notes. Exact, declarative, short.
Pairs: precise, not cold; sure, not loud.
Person: "you" for the developer; the product is the subject of feature lines ("The engine...", "noir-grid...").
Sentences: 8 to 16 words; one longer sentence per section where it explains a mechanism.
Humour: none.
House words: widget (never card, tile or panel for a grid item), grid, layout, column, row,
  lift, move, resize, drop, cancel, breakpoint, engine, adapter, registry, placeholder.
Numbers: digits with units ("0 runtime dependencies", "8 kB", "12 columns").
Never: seamless, effortless, powerful, blazing, supercharge, unlock, elevate, robust, magic,
  "built for", "next-generation", virtue words (simply, just, actually, honest, delightful),
  exclamation marks, questions as headings, all-caps labels, "Learn more".
```

**Principles**

1. **Say the mechanism.** "Space picks a widget up. Arrow keys move it. Enter drops it." beats "Fully keyboard accessible".
2. **Every number is real.** Bundle sizes, version ranges and counts are read from the repo or CI at build time. Targets not yet measured are not printed as facts.
3. **Name the enemy once.** The habit, not the library: "Most dashboard grids only move with a mouse." Never name or mock react-grid-layout or angular-gridster2 outside the migration guides, where they are named neutrally.
4. **Admit one limit per page** where it helps a decision: "v1 grids grow downward only. Nested grids are planned for v2."
5. **Buttons are a verb and an object:** Copy command, Copy layout JSON, Reset layout, Read the docs, Open the playground, Copy code, Add widget.
6. **Announcements are speech.** They follow `API.md` §18.4 word for word; the site never invents its own phrasing for grid feedback.

**Examples**

| Instead of                     | Write                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Supercharge your dashboards    | Accessible dashboard grid for React and Angular                                                  |
| Blazing-fast, lightweight core | The core is plain TypeScript with 0 runtime dependencies.                                        |
| Fully accessible!              | Every move works from the keyboard and is announced to screen readers.                           |
| Seamless responsive layouts    | Each breakpoint keeps its own layout. Layouts you never edited are derived from the nearest one. |
| Learn more                     | Read the accessibility guide                                                                     |
| Oops! Something went wrong.    | The layout JSON could not be copied. Select the text and copy it manually.                       |
| Get started for free           | Copy command                                                                                     |

## Do's and Don'ts

### Do:

- **Do** put every landing element inside a grid widget on the page grid (12/8/4 columns, rowHeight 64/64/56, gaps 24/16/16).
- **Do** show coordinates in model units (`x:3 y:1 · w:4 h:2`, 0-based) and speak them in 1-based columns and rows.
- **Do** use Redline (#C8341A / #FF6B4A) only for focus, selection, the placeholder, the lifted widget, coordinate tags and live JSON highlights.
- **Do** draw edges with 1px Rule (#7F8893 / #5E6873) and the grid with 1px Line (#DCE0E4 / #20262D).
- **Do** keep every corner at 0px.
- **Do** use Martian Mono for numbers, coordinates, keys and code, and Archivo for everything else.
- **Do** ship a reduced-motion path for every animation in the same change that adds it.
- **Do** read sizes, versions and counts from the repo or CI at build time.

### Don't:

- **Don't** add a second accent, a gradient, a glow, a noise texture or a radial highlight.
- **Don't** fill widgets with fake revenue charts, sparklines or progress rings; widgets show noir-grid's own mechanism or real block content.
- **Don't** fade sections in on scroll, parallax anything, or loop an animation without a pause control.
- **Don't** animate a widget's width or height; positions glide, sizes snap.
- **Don't** round a corner, add a soft card shadow at rest, or use a one-sided coloured border.
- **Don't** use mono for headings, buttons or body text.
- **Don't** add drafting props that are not true: no stamps, signatures, "approved" marks or fake sheet numbers.
- **Don't** reuse tokens, fonts or components from noir-chart or any other noir project.

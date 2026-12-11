# noir-grid — Motion spec

|           |                                                                                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase     | G3 — Design direction                                                                                                                                                   |
| Date      | 2026-12-11                                                                                                                                                              |
| Tokens    | `DESIGN.md` › Motion (durations, easings, staggers)                                                                                                                     |
| Builds in | G6 (`apps/web`)                                                                                                                                                         |
| Weighting | Jakub Krehel primary (production polish), Jhey Tompkins secondary for the three moments, Emil Kowalski for everything the visitor repeats (drag, keyboard steps, hover) |

The site has exactly three authored moments: the hero sequence, the breakpoint moment and the keyboard demo. Everything else is micro-interaction. Each moment demonstrates a real engine behaviour (compaction, collision, breakpoint derivation, keyboard operation). None is decoration.

## 0. Global rules

1. **Transform and opacity only.** No tween, transition or keyframe touches `width`, `height`, `top`, `left`, `inset`, `margin`, `padding`, `grid-*`, `clip-path`, `filter` or `font-*`. Sizes snap; positions glide (`API.md` §18.7). Text colour swaps are instant class toggles, never tweens.
2. **The engine owns the item root.** After measurement the adapter writes `transform` on each grid item root (`API.md` §16.5). Site choreography never animates an item root. It animates the item's first child, `.widget` (a plain element with no React `style` prop), or site-owned chrome (column lines, bubbles, tags, frame lines). After each sequence, `clearProps: 'transform,opacity,visibility'`.
3. **The hand is never animated.** A pointer-dragged widget follows the pointer 1:1 (`transition: none`). Keyboard steps move the lifted widget in 120 ms with `--ease-out`; displaced widgets glide in 180 ms (`--grid-transition-duration`).
4. **No scroll-driven fades.** Every section is fully visible with JS off, before JS runs and after it runs. The breakpoint moment is the only scroll-linked motion.
5. **Reduced motion is a first-class layout,** not a disabled animation. `@media (prefers-reduced-motion: reduce)` and `gsap.matchMedia()` with `reduceMotion` select it. Each moment below specifies its reduced-motion form.
6. **Interruptible.** Any `pointerdown`, `keydown` or `focusin` inside a moment's section ends that moment's timeline at its final state (`tl.progress(1).kill()`), then hands control to the visitor.
7. **Once.** The hero sequence plays once per browser session (`sessionStorage['noir-grid:intro'] = '1'`). Back/forward navigation and reloads within the session show the final state.
8. **Performance budget.** At most 12 elements animate at once. `will-change: transform` is set by the timeline's `onStart` on the elements it animates and removed in `onComplete`, never in static CSS. No animation runs while `document.hidden`.

## 1. Hero sequence

**What it shows:** the grid draws itself, widgets fall into their cells, one widget rises to close a gap (vertical compaction), and the last widget lands on another and pushes it down (collision). Then the visitor can drag, resize, copy the layout JSON and reset.

### 1.1 Layouts (the engine decides, the build verifies)

Final hero layout at `lg` (12 columns, rowHeight 64, gap 24). This is the server-rendered state and the engine's state after hydration.

| id        | Widget                                        | x   | y   | w   | h   | Notes                                                      |
| --------- | --------------------------------------------- | --- | --- | --- | --- | ---------------------------------------------------------- |
| `title`   | Title block (h1 + lead)                       | 0   | 0   | 6   | 5   | `static: true`. LCP element. Never animated, never hidden. |
| `install` | Install command                               | 0   | 5   | 6   | 2   | Holds the primary action. Never hidden.                    |
| `spec`    | Spec strip                                    | 0   | 7   | 6   | 1   |                                                            |
| `json`    | Layout JSON + Copy layout JSON + Reset layout | 6   | 0   | 3   | 8   |                                                            |
| `reader`  | Screen reader output                          | 9   | 0   | 3   | 2   |                                                            |
| `keys`    | Keyboard map                                  | 9   | 2   | 3   | 3   | Lands last.                                                |
| `history` | Undo / Redo                                   | 9   | 5   | 3   | 3   | Compacts, then gets pushed.                                |

`md` and `sm` layouts are derived by the engine (proportional derivation, OPEN_QUESTIONS Q5) and then authored where derivation reads badly. The authored `sm` layout is in `WIREFRAMES.md` §1.

The intro story, as engine operations. G6 runs this script **at build time** against `@noir-ui/grid-core` and fails the build unless the end state equals the final layout above:

1. Start from the final layout without `keys` and with `history` added by `addItem({ id: 'history', x: 9, y: 3, w: 3, h: 3 })`. Vertical compaction raises it to `y: 2`. → frame **A** (landing at y 3) and frame **B** (compacted, y 2).
2. External drop of `keys` (`startInteraction({ kind: 'drop', … })`, `updateInteraction({ type: 'cells', x: 9, y: 2 })`, `endInteraction(true)`). Collision pushes `history` to `y: 5`. → frame **C** (= final layout).

The timeline animates between frames A, B and C using row offsets: `offsetY = (frameY − finalY) × pitchY`, where `pitchY = rowHeight + gapY` (88 px at `lg`). For `history`: A = −2 rows (−176 px), B = −3 rows (−264 px), C = 0.

### 1.2 Trigger and gating

- An inline `<head>` script (before CSS paints) adds `html.intro` only if all hold: `matchMedia('(prefers-reduced-motion: no-preference)')`, `sessionStorage` flag unset, `scrollY < 100`, `document.visibilityState === 'visible'`, and the viewport is ≥ 768 px wide (the `md`/`lg` story; `sm` gets §1.5).
- CSS under `html.intro` hides only the demo widgets' `.widget` children (`json`, `reader`, `keys`, `history`, `spec`): `opacity: 0`. `title` and `install` are never hidden. The fixed column-line layer starts at `transform: scaleY(0)`; bubbles at `opacity: 0`.
- **Failsafe:** the same CSS runs `animation: intro-failsafe 0s linear 2.5s forwards` on everything it hid (`to { opacity: 1; transform: none }`). The timeline's first frame sets `html.intro-running`, which turns the failsafe off. If JS never runs, the page is whole at 2.5 s.
- **Start:** the hero island dispatches `noir:hero-ready` from its mount effect (after hydration). The timeline starts on that event. **Deadline:** if the event arrives later than 1200 ms after first contentful paint, skip the intro: remove `html.intro`, set the session flag, show the final state at once. A late show is worse than none.

### 1.3 Timeline (`lg`)

`gsap.timeline({ defaults: { ease: 'power4.out' } })`. Times in ms from start. Easing names are the `DESIGN.md` tokens.

| Label / position      | Target                                                           | From → to                                                                                                                   | Duration                                                                                   | Ease                             |
| --------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------- |
| `lines` @ 0           | Column line elements (12 at `lg`, 8 at `md`), left to right      | `scaleY` 0 → 1, `transform-origin: top`                                                                                     | 400 each, stagger 40 (ends 840 at `lg`)                                                    | `--ease-in-out` (`power2.inOut`) |
| `lines+=100`          | Grid bubbles `0`–`11`, left to right                             | `opacity` 0 → 1                                                                                                             | 200 each, stagger 40                                                                       | `power1.out`                     |
| `drop` @ 240          | `.widget` of `spec`, `json`, `reader`, `history` (in that order) | `y` landing offset − 48 px → landing offset (frame A); `history` lands at −176 px                                           | 420 each, stagger 80 (`spec` 240–660, `json` 320–740, `reader` 400–820, `history` 480–900) | `--ease-in` (`power2.in`)        |
| same                  | the same widgets                                                 | `autoAlpha` 0 → 1                                                                                                           | first 160 ms of each drop                                                                  | `power1.out`                     |
| `compact` @ 960       | `history` `.widget`                                              | `y` −176 → −264 (frame A → B: rises one row)                                                                                | 180                                                                                        | `--ease-out`                     |
| `compact` @ 960       | `json` widget text                                               | the `history` line's `"y": 3` becomes `"y": 2`; that line gets `.is-changed` (Redline)                                      | instant                                                                                    | —                                |
| `collide` @ 1240      | `keys` `.widget`, z-index raised                                 | `y` −72 → 0, `autoAlpha` 0 → 1 (first 160 ms)                                                                               | 420 (1240–1660)                                                                            | `--ease-in`                      |
| `collide+=260` (1500) | `history` `.widget`                                              | `y` −264 → 0 (frame B → C: pushed three rows down)                                                                          | 180 (1500–1680)                                                                            | `--ease-out`                     |
| `settle` @ 1660       | Landing flash on `keys`: a 1px Redline outline overlay           | `opacity` 1 → 0                                                                                                             | 240                                                                                        | `power1.out`                     |
| `settle` @ 1660       | `keys` coordinate tag `x:9 y:2 · w:3 h:3`                        | `opacity` 0 → 1, stays 1200, then → 0 in 120                                                                                | —                                                                                          | `power1.out`                     |
| `settle` @ 1660       | `reader` widget text                                             | swaps to `Dropped Keyboard at column 10, row 3, 3 by 3. 1 other widget moved.` (built from `DEFAULT_ANNOUNCEMENTS.dropped`) | instant                                                                                    | —                                |
| `settle` @ 1660       | `json` widget                                                    | `keys` and `history` lines get `.is-changed`; all `.is-changed` classes clear at 2260                                       | instant                                                                                    | —                                |
| end @ 1900            | all animated elements                                            | `clearProps`, remove `will-change`, set session flag, remove `html.intro` / `html.intro-running`                            | —                                                                                          | —                                |

Total: 1.9 s, of which the first meaningful widget lands at 0.66 s. The `title` widget and the primary action are visible from first paint throughout.

**`md` (768–1199 px):** the `md` layout puts `reader`, `history` and `keys` below the title block (`WIREFRAMES.md` §1.1), mostly below the fold, so the compaction and collision beats would play unseen. At `md` the timeline runs `lines` (8 lines) and `drop` only, with every widget dropping straight into its final cell (landing offset 0) in the order `spec`, `json`, `reader`, `history`, `keys`; it ends at about 1.06 s. The build-time frame assertion (§1.1) still runs for `lg`.

**What the reader's live region says:** nothing. The intro is scripted; it writes only to the visible `reader` widget, which is `aria-hidden` while the intro runs. Real announcements start with the visitor's first real interaction.

**Interrupt:** `pointerdown`, `keydown` or `focusin` anywhere in the hero, or a click on Copy layout JSON / Reset layout, calls `tl.progress(1)` (the `end` label's cleanup runs), then the event proceeds normally.

### 1.4 After the intro: live interaction

- **Drag:** pointer past the 4 px threshold (8 px touch) lifts the widget: grips appear, Lift shadow on, coordinate tag live. The placeholder (hidden-line) and row lines appear instantly. Displaced widgets glide 180 ms `--ease-out`. Drop: the widget settles from the pointer position into its cell in 180 ms `--ease-out` (the one transition the moving widget gets, on release only), grips and shadow clear at the end.
- **Resize:** the `se` grip; the dimension line rides the placeholder's top edge; width and height snap per cell; neighbours glide.
- **Live JSON:** every `layoutChange` re-renders the JSON widget; changed lines (`detail.changedIds`) get `.is-changed` (Redline) for 600 ms. Instant class toggles, no tweens.
- **Copy layout JSON:** copies `engine.serialize()` (pretty, 2-space). Label becomes "Copied" for 2 s; the site's polite status region says "Layout JSON copied to clipboard."
- **Reset layout:** `engine.setLayout(defaultLayouts)`; widgets glide home in 180 ms; the button announces "Layout reset." through the grid's `announce()`. Reset never replays the intro.
- **Undo / Redo** in the `history` widget call `undo()` / `redo()`; disabled states follow `canUndo` / `canRedo`.

### 1.5 `sm` (phones, < 768 px)

The demo widgets sit below the fold on phones, so there is no drop sequence. Under the same gating (minus the width rule), only the column lines draw: 4 lines, `scaleY` 0 → 1, 400 ms each, stagger 60 ms, `--ease-in-out`, pure CSS keyframes (`animation-delay: calc(var(--i) * 60ms)`), no GSAP download. The rest of the hero is interactive as soon as the island hydrates.

### 1.6 Reduced motion

`html.intro` is never set. First paint is the final layout: lines drawn, bubbles visible, all widgets in place. `--grid-transition-duration: 0ms`, so drags and keyboard steps snap. Placeholder, grips, coordinate tag and announcements carry every state.

### 1.7 LCP and CLS constraints

- **LCP target < 2.0 s on mobile** (Lighthouse mobile, simulated throttling). The LCP element is the `h1` in the `title` widget: in the server HTML, never hidden, never transformed, set in Archivo with a preloaded 34.9 KB WOFF2 and a metric-matched fallback. The HTML payload stays under 30 KB gzip with critical CSS inlined; no render-blocking script except the ~0.5 KB inline gating script.
- **CLS target 0 from the hero.** The server renders the hero container and every item at its final position for **each** breakpoint (build-time container-query CSS from the three layouts; `DECISIONS.md` §2). The engine, once measured, writes transforms that land on the same pixels. The intro moves `.widget` children with transforms only, which never count as layout shifts. Fonts swap with matched metrics. The column-line layer is `position: fixed`, `contain: strict`, `aria-hidden`.
- **JS order:** inline gating script → HTML/CSS paint (LCP) → hero island hydrates (`client:idle={{ timeout: 500 }}`) → `gsap` core is dynamically imported by the island only when `html.intro` is set → timeline.
- **GSAP feasibility:** one `gsap.timeline` with labels and the position parameter covers the whole sequence; `autoAlpha` for fades; `clearProps` hands the DOM back; `gsap.matchMedia()` holds the `lg`/`md` variants and the `reduceMotion` condition and reverts everything when a condition stops matching. Only `gsap` core is needed (no plugins). It is loaded lazily, never on phones, and never for reduced-motion visitors.

## 2. Breakpoint moment (scroll: desktop → tablet → mobile)

**What it shows:** the same seven hero widgets drawn at three container widths. Each breakpoint keeps its own layout; the tablet and phone layouts are derived from the desktop one until someone edits them.

### 2.1 Composition

A section of three widgets on the page grid: a heading widget, a segmented control (Desktop 12 · Tablet 8 · Mobile 4) and a **stage** widget. Inside the stage, a **frame** is drawn as a technical drawing: top, bottom and inline-end edges as separate 1px Rule lines, a dimension line above the frame with end ticks and the text `1280 px · 12 columns`, and the scale in Label Mono in the stage's corner (`Scale 1:1.25`, true for the current scale).

The frame contains a real noir-grid instance (the hero's seven widgets as labelled outline boxes, each with its coordinate tag always shown) at logical container widths of 1280, 820 and 390 px with the page-grid breakpoints (`DESIGN.md` › Layout), rowHeight 32 and gap [8, 8]. The whole frame is scaled by one constant factor `k = min(stageWidth / 1280, stageHeight / tallestFrameHeight)`, computed once per stage size, so the three frames keep their true proportions.

### 2.2 Trigger

- **≥ 768 px, motion allowed:** the section wrapper is 240 vh tall (reserved in CSS from the server render, so nothing shifts later). The stage is `position: sticky; top: 64px`. Three zero-height sentinels at 0, 70 and 140 vh inside the wrapper are watched by one `IntersectionObserver`; the last sentinel above the viewport's 50% line sets the step (0, 1, 2). Scrolling back reverses the steps.
- **Segmented control:** reflects the current step (`aria-pressed`). Clicking a cell scrolls the window to the middle of that step's range (`scrollTo({ behavior: 'smooth' })`, or `'auto'` under reduced motion), so the control and the scroll position never disagree.
- **< 768 px:** no sticky, no sentinels. The control alone switches the step.

### 2.3 Step transition (each change of step)

| t (ms)             | Target                                                              | Change                                                                                                                                                                                   | Duration                                                                 | Ease            |
| ------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------- |
| 0                  | Engine                                                              | `setContainerWidth(1280 \| 820 \| 390)` → `breakpointChange`; the grid sets `--grid-transition-duration: 420ms` and `--grid-transition-easing: var(--ease-in-out)` on this instance only | —                                                                        | —               |
| 0                  | Widget boxes                                                        | Width and height **snap** to the new breakpoint's size; positions glide from old to new cell via the adapter's own transform transition                                                  | 420, per-item `transition-delay: calc(var(--i) * 20ms)` in reading order | `--ease-in-out` |
| 0                  | Frame inline-end edge line                                          | `x` to the new width × k                                                                                                                                                                 | 420                                                                      | `--ease-in-out` |
| 0                  | Frame top and bottom lines, dimension line                          | `scaleX` to new width / 1280 (`transform-origin: inline-start`)                                                                                                                          | 420                                                                      | `--ease-in-out` |
| 0                  | Column-line sets inside the frame (12, 8 and 4 lines, pre-rendered) | outgoing `opacity` 1 → 0, incoming 0 → 1                                                                                                                                                 | 240                                                                      | `power1.out`    |
| 0                  | Dimension text                                                      | swaps to `820 px · 8 columns` / `390 px · 4 columns`                                                                                                                                     | instant                                                                  | —               |
| 0                  | Coordinate tags                                                     | swap to the new breakpoint's values; derived layouts append `· derived`                                                                                                                  | instant                                                                  | —               |
| 420 + 20 × 6 = 540 | —                                                                   | step complete; a new step request during a transition retargets from the current position (CSS transitions are interruptible)                                                            | —                                                                        | —               |

The frame element's own width property changes instantly; its visible edges are the separate transformed lines, so the snap is never seen.

### 2.4 Feasibility

- Positions use the adapter's existing `transform` transition, so the moment is literally what a user's dashboard does when the browser narrows. Only the duration differs.
- No GSAP needed: CSS transitions and an `IntersectionObserver`. `ScrollTrigger` would work (`pin`, `onUpdate` with discrete steps), but its pin-spacer adds height at runtime, which risks CLS on deep links; sticky plus reserved height avoids that and costs 0 KB.
- At most 7 boxes + 4 lines + 2 line sets animate at once.

### 2.5 Reduced motion

No sticky, no sentinels, no segmented control. The stage shows the three frames side by side at `lg` (stacked at `md` and `sm`), all at the same scale `k`, each with its dimension line and coordinate tags. A static drawing that says the same thing.

### 2.6 LCP and CLS

Below the fold; never the LCP. Section height is fixed by CSS from the server render (240 vh with motion, auto without), so the observer and the step changes never shift layout. The frame lives inside a fixed-height stage.

## 3. Keyboard demo

**What it shows:** the full keyboard model (lift, move, resize, drop) with on-screen keys and captions of exactly what a screen reader hears. Then the visitor does it themselves.

### 3.1 Composition

A section with four widgets: a heading widget, the **demo grid** widget (a separate noir-grid instance with 8 columns inside it, holding four outline widgets: Sales, Traffic, Orders, Notes), the **keys** widget (on-screen keycaps: Tab, Shift, Space, Enter, Esc and the four arrows in an inverted-T, arrows as inline SVG), and a full-width **caption** widget (Label Mono "Screen reader" plus the caption in Lead type, `aria-hidden="true"`). A "Pause demo" / "Play demo" button sits in the keys widget.

### 3.2 Trigger

Autoplay starts once when the demo grid is ≥ 50% visible (`IntersectionObserver`, `threshold: 0.5`), motion allowed, and the visitor has not interacted with the section. It never starts again by itself.

### 3.3 Autoplay script

The script drives the demo grid's engine directly through the same commands `resolveKeyboardCommand` produces (`startInteraction({ source: 'keyboard' })`, `updateInteraction({ type: 'step', … })`, `endInteraction`). Captions come from `DEFAULT_ANNOUNCEMENTS` with the engine's real results, so the words match what the adapter would announce. The autoplay never moves real focus and never writes to the grid's live region: the demo "focus" is a visual class (`.is-demo-focus`, the same 2px Redline ring).

| t (ms) | Keycap (Redline press, 160 ms) | Engine                       | Caption                                                              |
| ------ | ------------------------------ | ---------------------------- | -------------------------------------------------------------------- |
| 0      | `Tab`                          | — (demo focus ring on Sales) | `Sales, widget. Press Space or Enter to pick up.`                    |
| 900    | `Space`                        | lift Sales                   | `Picked up Sales. Column 1, row 1, 4 by 2.`                          |
| 1800   | `→`                            | step right                   | `Sales, column 2, row 1, 4 by 2.`                                    |
| 2700   | `→`                            | step right                   | `Sales, column 3, row 1, 4 by 2.`                                    |
| 3600   | `↓`                            | step down                    | `Sales, column 3, row 2, 4 by 2.`                                    |
| 4500   | `Shift` + `→`                  | resize +1 width              | `Sales resized to 5 by 2, column 3, row 2.`                          |
| 5400   | `Enter`                        | drop                         | `Dropped Sales at column 3, row 2, 5 by 2. {n} other widgets moved.` |
| 6300   | —                              | demo focus ring off          | `Press Tab to reach the grid, then Space to pick up a widget.`       |

Numbers in the captions are whatever the engine returns for the demo's starting layout (authored in `WIREFRAMES.md` §1.4); the table shows the intended path. G6 asserts the path in a unit test.

- **Keycap press:** `y` 0 → 1 px and Redline fill on, 80 ms in, held, released after 160 ms (`--dur-press`). Shift is held through the resize step.
- **Widget motion:** the lifted widget steps in 120 ms `--ease-out`; displaced widgets glide 180 ms. Grips, Lift shadow and the live coordinate tag show while lifted.
- **Caption change:** text swaps instantly; the caption line gets `opacity` 0.6 → 1 over 120 ms so the eye catches the change. No typewriter effect.
- Total 6.3 s, so the Pause control is required (WCAG 2.2.2). Pausing freezes at the current step; Play resumes. After the run the button reads "Replay demo", which resets the demo layout (`setLayout`) and plays again.

### 3.4 Real keyboard takeover

On `focusin` inside the demo grid (or any `pointerdown` in the section): the autoplay stops at once (`progress(1)` is **not** used here; it stops where it is and the demo interaction is cancelled with `endInteraction(false)`, restoring the pre-lift layout), the demo ring is removed, and the visitor's real focus is in charge.

From then on:

- Keycaps mirror the visitor's real keys (a `keydown`/`keyup` listener on the section, keys in the map only), with the same 160 ms press.
- The caption mirrors the real announcements: the demo grid passes `announcements` built by wrapping `DEFAULT_ANNOUNCEMENTS` so each message also updates the visual caption. The caption stays `aria-hidden`; the grid's own `aria-live` region speaks once.

### 3.5 Reduced motion

No autoplay. Keycaps are static. The caption widget shows the transcript of the script above as a list (each line: keys in keycaps, then the announcement). The demo grid stays fully operable; real keys still light the keycaps without motion (instant fill, no translate) and update the caption.

### 3.6 Feasibility, LCP and CLS

A small sequencer (`setTimeout` chain or a paused `gsap.timeline` with `call()` steps if GSAP is already loaded) is enough; the keycap press is a CSS transition on a class. Below the fold, never LCP. The demo grid's height is fixed by its server-rendered layout; captions sit in a fixed-height widget (two lines reserved), so caption length never shifts layout.

## 4. Micro-interactions

| Element                       | Trigger                           | Change                                        | Duration                           | Ease                       | Reduced motion |
| ----------------------------- | --------------------------------- | --------------------------------------------- | ---------------------------------- | -------------------------- | -------------- |
| Coordinate tag                | hover dwell 120 ms / focus / lift | `opacity` 0 → 1                               | 120 in, 0 out                      | `--ease-out`               | instant        |
| Drag handle                   | hover                             | background Line square, glyph Ink             | 120                                | `--ease-out`               | instant        |
| Primary / secondary button    | hover                             | fill / border colour                          | 120                                | `--ease-out`               | instant        |
| Any button                    | press                             | `translateY(1px)`                             | 80                                 | `--ease-out`               | none           |
| Text link                     | hover                             | underline 1 → 2 px, Rule → Ink                | 120                                | `--ease-out`               | instant        |
| Copy buttons                  | click                             | label → "Copied", `opacity` 0.6 → 1           | 120                                | `--ease-out`               | instant swap   |
| Mobile menu sheet             | open / close                      | `opacity` 0 → 1 + `y` 8 → 0 / `opacity` 1 → 0 | 180 / 120                          | `--ease-out` / `power1.in` | instant        |
| Theme toggle                  | click                             | none (theme switches instantly)               | —                                  | —                          | —              |
| Row lines, placeholder, grips | interaction start / end           | appear / disappear                            | instant                            | —                          | instant        |
| Widget drop (pointer release) | `pointerup`                       | settle from pointer position into the cell    | 180                                | `--ease-out`               | instant        |
| Displaced widgets             | layout change                     | glide                                         | 180 (`--grid-transition-duration`) | `--ease-out`               | 0 ms           |
| Keyboard step (lifted widget) | arrow keys                        | move one cell                                 | 120                                | `--ease-out`               | 0 ms           |

Nothing else moves. No hover lift on widgets (they are objects on a drawing, not links), no parallax, no cursor followers, no section reveals.

## 5. Implementation checklist for G6

- [ ] Build-time script asserts the hero intro frames A → B → C with `@noir-ui/grid-core` and fails if C differs from the final layout.
- [ ] Build-time script emits per-breakpoint container-query CSS for every server-rendered grid (hero, sections, stage, demo grid).
- [ ] Gating inline script ≤ 0.5 KB; failsafe keyframes at 2.5 s; 1200 ms start deadline.
- [ ] `gsap` dynamically imported only when `html.intro` is set; no GSAP on `sm` or under reduced motion.
- [ ] Playwright: reduced-motion project (`reducedMotion: 'reduce'`) screenshots match the final states; a test proves the hero is fully visible at 2.5 s with JS blocked.
- [ ] Lighthouse mobile on `/`: LCP < 2.0 s, CLS < 0.05 (target 0 from the hero), INP < 200 ms, TBT within the 95 budget.
- [ ] 60 fps drag on MacBook Air and a mid-range iPhone (Performance panel: no long tasks > 50 ms during drag, no layout in the drag frame).
- [ ] `fixing-motion-performance` audit (MASTER_PROMPT §5.1) before the G6 gate.

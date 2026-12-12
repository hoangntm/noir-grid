# noir-grid — API Specification

| | |
|---|---|
| Status | Draft for 🚦 G0 gate review |
| Date | 2026-12-11 |
| Implemented by | G2 (`@noir-ui/grid-core`), G4a (`@noir-ui/grid-react`), G4b (`@noir-ui/grid-angular`) |
| Related | [`PRD.md`](./PRD.md), [`REGISTRY.md`](./REGISTRY.md), [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md) |

This document is the **normative contract**. **MUST**, **MUST NOT**, **SHOULD** and **MAY** follow RFC 2119. When this document and `MASTER_PROMPT.md` §3.2 disagree, this document wins; every deviation is listed in §19. If something is not specified here, G2/G4 MUST NOT invent public behaviour. They file it in `PROGRESS.md › Open questions` instead.

---

## 1. Conventions

- **Cells.** Layout coordinates and sizes are integers in grid cells. Pixels appear only in metrics, `toPixels`, and pointer/position interaction updates.
- **Logical vs visual.** `x` is the *logical* column, counted from the inline-start edge: left in LTR, right in RTL. Pointer pixels, `left` values and resize handle letters are *visual* (screen) values. The engine converts between them (§5.4).
- **Reading order.** Every layout the engine returns is sorted by `(y, x, id)` (§6.2).
- **Atomicity.** A call that throws leaves engine state unchanged and emits no events.
- **Synchronous.** All engine methods are synchronous. Events are dispatched synchronously before the mutating call returns (§12.3).
- **"Layout-affecting".** Describes a change that can alter any item's geometry: `cols`, `breakpoints`, `compact`, `preventCollision`, `maxRows`, layout replacement, add/remove/move/resize.

---

## 2. Packages and module layout

| Package | Entry | Contents |
|---|---|---|
| `@noir-ui/grid-core` | `.` (ESM only) | Engine (`createGrid`), types, pure helpers (§3.6), a11y helpers (§18.6), `GridError` |
| `@noir-ui/grid-react` | `.` (`'use client'`), `./styles.css` | Hooks, headless components; **re-exports all public types and helpers of grid-core** so registry code imports only from this package |
| `@noir-ui/grid-angular` | `.` (APF via ng-packagr), `./styles.css` | Directives, components; **re-exports all public types and helpers of grid-core** |

The adapters depend on `@noir-ui/grid-core` with a caret range on the same minor (`^0.1.0`). Adapters MUST NOT ship their own layout logic. Every geometry decision goes through the engine.

---

## 3. Core public TypeScript API (`@noir-ui/grid-core`)

This is the complete public surface. Anything not exported here is internal.

### 3.1 Primitive types

```ts
/** Resize handle, named by VISUAL compass direction (matches CSS cursor names). */
export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export type CompactType = 'vertical' | 'horizontal' | 'none';

export type Direction = 'ltr' | 'rtl';

export interface LayoutItem {
  /** Unique, non-empty string. Opaque to the engine. */
  readonly id: string;
  /** Logical column of the inline-start edge, 0-based. */
  readonly x: number;
  /** Row of the top edge, 0-based. */
  readonly y: number;
  /** Width in columns, >= 1. */
  readonly w: number;
  /** Height in rows, >= 1. */
  readonly h: number;
  readonly minW?: number;
  readonly maxW?: number;
  readonly minH?: number;
  readonly maxH?: number;
  /** Immovable obstacle: never pushed, compacted, dragged or resized by interactions. */
  readonly static?: boolean;
  /** Default true. false = cannot be dragged by interactions (API moves still allowed). */
  readonly draggable?: boolean;
  /** Default true. false = cannot be resized by interactions (API resizes still allowed). */
  readonly resizable?: boolean;
  /** Per-item override of GridOptions.resizeHandles. */
  readonly resizeHandles?: readonly ResizeHandle[];
  /** Arbitrary user payload. Passed through by reference; never cloned, frozen or inspected. */
  readonly data?: unknown;
}

/** A layout for one breakpoint. Engine output is always in reading order. */
export type Layout = readonly LayoutItem[];

/** Authored layouts keyed by breakpoint name. */
export type ResponsiveLayouts = Readonly<Record<string, Layout>>;

/** Input for addItem / drop: position optional (auto-placed when omitted). */
export type LayoutItemInput = Omit<LayoutItem, 'x' | 'y'> & { readonly x?: number; readonly y?: number };

/** Patch for updateItem. `id` cannot change. `undefined` values mean "unset" for optional fields. */
export type LayoutItemPatch = Partial<Omit<LayoutItem, 'id'>>;

export interface Breakpoint {
  /** Unique, non-empty. */
  readonly name: string;
  /** Inclusive lower bound of the CONTAINER content width in CSS px. Finite, >= 0, unique. */
  readonly minWidth: number;
  /** Integer >= 1. */
  readonly cols: number;
}

export interface PixelRect {
  /** VISUAL left edge relative to the container's content box, CSS px (not rounded). */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface GridMetrics {
  /** False until setContainerWidth received a width > 0. */
  readonly measured: boolean;
  readonly containerWidth: number;
  readonly cols: number;
  readonly colWidth: number;
  readonly rowHeight: number;
  readonly gapX: number;
  readonly gapY: number;
  readonly dir: Direction;
}
```

### 3.2 Options

```ts
export interface GridOptions {
  cols: number;
  rowHeight: number;
  gap: readonly [x: number, y: number];
  compact: CompactType;
  preventCollision: boolean;
  maxRows: number;
  breakpoints: readonly Breakpoint[] | null;
  initialBreakpoint: string | null;
  dir: Direction;
  draggable: boolean;
  resizable: boolean;
  resizeHandles: readonly ResizeHandle[];
  historyLimit: number;
}

export const DEFAULT_OPTIONS: Readonly<GridOptions>;           // see §4
export const DEFAULT_BREAKPOINTS: readonly Breakpoint[];       // convenience preset, NOT applied by default (§4)
```

### 3.3 Interaction types

```ts
export type InteractionKind = 'drag' | 'resize' | 'drop';
export type InteractionSource = 'pointer' | 'keyboard';

export type StartInteraction =
  | { readonly kind: 'drag'; readonly id: string; readonly source?: InteractionSource }
  | { readonly kind: 'resize'; readonly id: string; readonly handle?: ResizeHandle; readonly source?: InteractionSource }
  | { readonly kind: 'drop'; readonly item: LayoutItemInput; readonly source?: InteractionSource };

export type InteractionUpdate =
  /** Cumulative VISUAL pointer delta (CSS px) since the interaction started, in container coordinates. */
  | { readonly type: 'pointer'; readonly dx: number; readonly dy: number }
  /** VISUAL position (CSS px) of the moving item's top-left corner relative to the container. drag + drop only. */
  | { readonly type: 'position'; readonly left: number; readonly top: number }
  /** Cumulative LOGICAL cell delta since start. drag: moves origin; resize: applied to the handle's edges. */
  | { readonly type: 'cells'; readonly dx: number; readonly dy: number }
  /** One LOGICAL step from the CURRENT placeholder. keyboard source only. op defaults to 'move'. */
  | { readonly type: 'step'; readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1; readonly op?: 'move' | 'resize' }
  /** drop only: the pointer left the grid; placeholder is removed. */
  | { readonly type: 'outside' };

export interface InteractionSnapshot {
  readonly kind: InteractionKind;
  readonly source: InteractionSource;
  readonly id: string;
  /** Handle as passed to startInteraction (visual); null for drag/drop and keyboard resize. */
  readonly handle: ResizeHandle | null;
  /** Committed item at start; null for drop. */
  readonly origin: LayoutItem | null;
  /** Current valid target in the preview (after compaction); null for drop when outside / not yet valid. */
  readonly placeholder: LayoutItem | null;
  /** Rect of the floating (moving) element, container-relative visual px; null for drop when outside. §8.5 */
  readonly rect: PixelRect | null;
  /** True if the LAST update could not be applied (target invalid or step search found nothing). */
  readonly blocked: boolean;
  /** Ids of OTHER items whose preview geometry differs from the committed layout, in reading order. */
  readonly displacedIds: readonly string[];
}

export interface UpdateResult {
  /** Placeholder or preview changed. */
  readonly changed: boolean;
  readonly blocked: boolean;
  readonly interaction: InteractionSnapshot | null;
}

export interface EndResult {
  /** True if endInteraction(true) was called and a valid placeholder existed. */
  readonly committed: boolean;
  /** True if the committed layout differs from the layout before the interaction. */
  readonly changed: boolean;
  /** Final item (drag/resize/drop) when committed; null otherwise. */
  readonly item: LayoutItem | null;
}
```

### 3.4 Snapshot, serialization, events, errors

```ts
export interface GridSnapshot {
  /** Strictly increasing; +1 per public call that changed any snapshot field. */
  readonly version: number;
  /** Committed layout of the active breakpoint (reading order). */
  readonly layout: Layout;
  /** Layout to RENDER: preview during an interaction, otherwise the same reference as `layout`. */
  readonly preview: Layout;
  readonly interaction: InteractionSnapshot | null;
  readonly breakpoint: string;
  readonly cols: number;
  readonly metrics: GridMetrics;
  readonly options: Readonly<GridOptions>;
  /** max(y + h) over `preview`; 0 when empty. */
  readonly rows: number;
  /** Container height in px for `rows` (§5.3). */
  readonly containerHeight: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export const SERIALIZED_VERSION: 1;

export interface SerializedItem {
  id: string; x: number; y: number; w: number; h: number;
  minW?: number; maxW?: number; minH?: number; maxH?: number;
  static?: boolean; draggable?: boolean; resizable?: boolean;
  resizeHandles?: ResizeHandle[];
  data?: unknown;
}
export interface SerializedLayoutV1 {
  version: 1;
  layouts: Record<string, { cols: number; items: SerializedItem[] }>;
}
export type SerializedLayout = SerializedLayoutV1;

export type ChangeReason =
  | 'add' | 'remove' | 'move' | 'resize' | 'update' | 'drop'
  | 'setLayout' | 'restore' | 'undo' | 'redo' | 'options' | 'breakpoint';

export type NormalizeIssueCode =
  | 'ROUNDED' | 'CLAMPED_POSITION' | 'CLAMPED_SIZE' | 'WIDER_THAN_COLS' | 'CONSTRAINT_CONFLICT'
  | 'OVERLAP_RESOLVED' | 'STATIC_OVERLAP' | 'MAX_ROWS_EXCEEDED'
  | 'UNKNOWN_BREAKPOINT' | 'COLS_MISMATCH' | 'MISSING_ITEM_FILLED';

export interface NormalizeIssue {
  readonly code: NormalizeIssueCode;
  readonly id?: string;
  readonly breakpoint?: string;
  readonly message: string;
}

export type GridEvent =
  | {
      readonly type: 'layoutChange';
      readonly reason: ChangeReason;
      /** Committed layout of the active breakpoint after the change. */
      readonly layout: Layout;
      /** All AUTHORED layouts after the change (§9). */
      readonly layouts: ResponsiveLayouts;
      readonly breakpoint: string;
      /** Ids whose item object changed in the active layout (incl. added), reading order. */
      readonly changedIds: readonly string[];
      readonly addedIds: readonly string[];
      readonly removedIds: readonly string[];
      /** True when caused by endInteraction (drag/resize/drop commit). */
      readonly fromInteraction: boolean;
    }
  | { readonly type: 'breakpointChange'; readonly breakpoint: string; readonly previous: string; readonly cols: number }
  | { readonly type: 'metricsChange'; readonly metrics: GridMetrics }
  | { readonly type: 'optionsChange'; readonly options: Readonly<GridOptions>; readonly previous: Readonly<GridOptions> }
  | { readonly type: 'interactionStart'; readonly interaction: InteractionSnapshot }
  | { readonly type: 'interactionUpdate'; readonly interaction: InteractionSnapshot }
  | {
      readonly type: 'interactionEnd';
      readonly interaction: InteractionSnapshot;
      readonly committed: boolean;
      /** 'commit' = endInteraction(true); 'cancel' = endInteraction(false); 'interrupted' = cancelled by another call (§8.7). */
      readonly reason: 'commit' | 'cancel' | 'interrupted';
    }
  | { readonly type: 'historyChange'; readonly canUndo: boolean; readonly canRedo: boolean }
  | { readonly type: 'normalize'; readonly issues: readonly NormalizeIssue[] };

export type GridEventType = GridEvent['type'];

export type GridErrorCode =
  | 'INVALID_OPTIONS' | 'INVALID_ITEM' | 'INVALID_ARGUMENT' | 'DUPLICATE_ID' | 'UNKNOWN_ID'
  | 'NO_SPACE' | 'INTERACTION_ACTIVE' | 'INVALID_SERIALIZED' | 'UNSUPPORTED_VERSION' | 'DESTROYED';

export class GridError extends Error {
  readonly name: 'GridError';
  readonly code: GridErrorCode;
  readonly details: Readonly<Record<string, unknown>> | undefined;
  constructor(code: GridErrorCode, message: string, details?: Readonly<Record<string, unknown>>);
}
export function isGridError(e: unknown, code?: GridErrorCode): e is GridError;
```

### 3.5 Engine

```ts
export interface GridEngine {
  // ---- read (never throw except DESTROYED) ----
  getSnapshot(): GridSnapshot;
  getLayout(): Layout;
  getPreviewLayout(): Layout;
  /** AUTHORED layouts only (derived breakpoints are absent), keys in breakpoint order (largest minWidth first). */
  getLayouts(): ResponsiveLayouts;
  getItem(id: string): LayoutItem | undefined;          // committed, active breakpoint
  getOptions(): Readonly<GridOptions>;
  getBreakpoint(): string;
  getCols(): number;
  getMetrics(): GridMetrics;
  getContainerHeight(): number;
  getPlaceholder(): LayoutItem | null;                  // = getInteraction()?.placeholder ?? null
  getInteraction(): InteractionSnapshot | null;
  /** Issues from the most recent normalization, including committed drops and breakpoint activation. */
  getIssues(): readonly NormalizeIssue[];
  /** Pixel rect for any cell rect using current metrics (§5.3). Pure. */
  toPixels(rect: Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>): PixelRect;

  // ---- configuration ----
  setOptions(patch: Partial<GridOptions>): void;
  setContainerWidth(px: number): void;

  // ---- layout mutations (committed; recorded in history) ----
  setLayout(layout: Layout | ResponsiveLayouts, opts?: { readonly history?: boolean }): void;
  addItem(item: LayoutItemInput): LayoutItem;
  removeItem(id: string): boolean;
  moveItem(id: string, x: number, y: number): boolean;
  resizeItem(id: string, w: number, h: number): boolean;
  updateItem(id: string, patch: LayoutItemPatch): boolean;

  // ---- interaction state machine (§8) ----
  startInteraction(e: StartInteraction): boolean;
  updateInteraction(u: InteractionUpdate): UpdateResult;
  endInteraction(commit?: boolean): EndResult;          // commit defaults to true

  // ---- persistence (§10) ----
  serialize(opts?: { readonly includeData?: boolean }): SerializedLayout;
  restore(input: unknown): void;

  // ---- history (§11) ----
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  clearHistory(): void;

  // ---- events (§12) ----
  subscribe(listener: (event: GridEvent) => void): () => void;
  destroy(): void;
}

export function createGrid(options?: Partial<GridOptions>, layout?: Layout | ResponsiveLayouts): GridEngine;
```

### 3.6 Pure helpers (tree-shakeable, no engine needed)

```ts
/** Normalize + reflow a single layout exactly as the engine does (§6.3–6.4). */
export function normalizeLayout(
  layout: Layout,
  cfg: { cols: number; compact?: CompactType; maxRows?: number },
): { layout: Layout; issues: readonly NormalizeIssue[] };

/** Proportional derivation of a layout for another column count (§9.4). */
export function deriveLayout(layout: Layout, fromCols: number, toCols: number, cfg?: { compact?: CompactType; maxRows?: number }): Layout;

/** First-fit free position or null (§6.7). */
export function findFreePosition(
  layout: Layout, w: number, h: number,
  cfg: { cols: number; maxRows?: number; x?: number; y?: number },
): { x: number; y: number } | null;

/** Active breakpoint for a width (§9.2). Breakpoints in any order. */
export function selectBreakpoint(breakpoints: readonly Breakpoint[], width: number): Breakpoint;

/** Metrics without an engine (§5.2). */
export function computeMetrics(cfg: { containerWidth: number; cols: number; rowHeight: number; gap: readonly [number, number]; dir?: Direction }): GridMetrics;

/** Validate + migrate any older serialized payload to the current version (§10.3). Throws INVALID_SERIALIZED / INVALID_ITEM / UNSUPPORTED_VERSION. */
export function migrateSerialized(input: unknown): SerializedLayout;
export function isSerializedLayout(input: unknown): input is SerializedLayout;

/** a11y helpers shared by both adapters (§18.6). */
export type { Announcements, AnnouncementContext, KeyboardCommand } from './a11y';
export const DEFAULT_ANNOUNCEMENTS: Readonly<Announcements>;
export function resolveKeyboardCommand(
  e: { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean },
  state: { lifted: boolean; dir: Direction },
): KeyboardCommand | null;
export function announcementContext(item: LayoutItem, label: string, extra?: Partial<AnnouncementContext>): AnnouncementContext;
```

---

## 4. Options and defaults

| Option | Type | Default | Validation (else `INVALID_OPTIONS`) | Notes |
|---|---|---|---|---|
| `cols` | `number` | `12` | integer ≥ 1 | Ignored for geometry when `breakpoints` is set (the active breakpoint's `cols` wins) but kept in `getOptions()` |
| `rowHeight` | `number` | `64` | finite > 0 | px |
| `gap` | `[x, y]` | `[16, 16]` | two finite numbers ≥ 0 | px between cells; **no** outer gap at the container edges |
| `compact` | `CompactType` | `'vertical'` | one of the enum | §6.4 |
| `preventCollision` | `boolean` | `false` | boolean | `true` = moves/resizes never push other items; overlapping targets are invalid (§6.5) |
| `maxRows` | `number` | `Infinity` | integer ≥ 1 or `Infinity` | Upper bound on `y + h` for operations (§6.8) |
| `breakpoints` | `Breakpoint[] \| null` | `null` | non-empty; unique non-empty names; unique finite `minWidth` ≥ 0; `cols` integer ≥ 1 | `null` = one implicit breakpoint `{ name: 'default', minWidth: 0, cols }` |
| `initialBreakpoint` | `string \| null` | `null` | must name a breakpoint if non-null (`'default'` when `breakpoints` is null) | Active breakpoint before the first measurement. `null` selects the largest `minWidth` (§9.2) |
| `dir` | `'ltr' \| 'rtl'` | `'ltr'` | enum | Adapters set it from the container's computed `direction` when the user doesn't pass it (§16.6, §17.5) |
| `draggable` | `boolean` | `true` | boolean | Global gate for **drag interactions** only (API moves unaffected) |
| `resizable` | `boolean` | `true` | boolean | Global gate for **resize interactions** only |
| `resizeHandles` | `ResizeHandle[]` | `['se']` | subset of the 8 handles, no duplicates (may be empty) | Visual names; adapters render these (per-item override `item.resizeHandles`) |
| `historyLimit` | `number` | `100` | integer ≥ 0 | Max undo entries; `0` disables history |

`DEFAULT_BREAKPOINTS` (exported preset, opt-in):

```ts
[
  { name: 'lg', minWidth: 1200, cols: 12 },
  { name: 'md', minWidth: 768,  cols: 8 },
  { name: 'sm', minWidth: 480,  cols: 4 },
  { name: 'xs', minWidth: 0,    cols: 2 },
]
```

`setOptions(patch)` merges `patch` into the current options. Keys whose value is `undefined` are ignored. Unknown keys are ignored. A patch that leaves every option equal (deep equality for `gap`, `breakpoints`, `resizeHandles`) is a **no-op**: no events, no history change.

---

## 5. Coordinate system and geometry

### 5.1 Coordinates

- Origin `(0, 0)` is the **top, inline-start** cell. `x` grows toward inline-end and `y` grows downward.
- Units are cells. All stored values are integers after normalization (§6.3).
- Item occupies columns `[x, x + w)` and rows `[y, y + h)`.
- Bounds: `0 ≤ x`, `x + w ≤ cols`, `0 ≤ y`. `y + h ≤ maxRows` is enforced for operations as described in §6.8.
- **Serialized layouts are direction-independent.** Switching `dir` never changes any `x`.

### 5.2 Metrics

With container content width `W` (from `setContainerWidth`), `cols` of the active breakpoint, `rowHeight`, and `gap = [gapX, gapY]`:

```
colWidth = max(0, (W − gapX × (cols − 1)) / cols)
pitchX   = colWidth + gapX          // distance between column starts
pitchY   = rowHeight + gapY         // distance between row starts
```

Before the first `setContainerWidth(px > 0)`, `W = 0`, `measured = false`, and `colWidth = 0`. Adapters MUST NOT use `toPixels` for item positioning while `measured === false` (§16.5, §17.5).

### 5.3 `toPixels` and container height

For a rect `{x, y, w, h}`:

```
logicalLeft = x × pitchX
width       = w × colWidth + (w − 1) × gapX
top         = y × pitchY
height      = h × rowHeight + (h − 1) × gapY
left        = dir === 'ltr' ? logicalLeft : W − logicalLeft − width   // VISUAL
```

Values are **not rounded**. Container height for `rows = max(y + h)` over the preview layout:

```
containerHeight = rows === 0 ? 0 : rows × rowHeight + (rows − 1) × gapY
```

### 5.4 Pixel → cell conversion (interaction updates)

`round(v)` below means `Math.round` (half toward +∞). Results are then clamped (§6.3 step 6).

- **Pointer delta (drag):** `ldx = dir === 'rtl' ? −dx : dx`; target `x = origin.x + round(ldx / pitchX)`, `y = origin.y + round(dy / pitchY)`.
- **Position (drag/drop):** with `width` = pixel width of the moving item at its current size, `logicalLeft = dir === 'rtl' ? W − left − width : left`; target `x = round(logicalLeft / pitchX)`, `y = round(top / pitchY)`.
- **Pointer delta (resize):** convert the visual handle to a logical handle. In RTL swap `e ↔ w` (so `ne ↔ nw`, `se ↔ sw`). Use `ldx` as above. Let `dc = round(ldx / pitchX)` and `dr = round(dy / pitchY)`.
  - logical **end** edge (`e`): `w = origin.w + dc`
  - logical **start** edge (`w`): `x = origin.x + dc`, `w = origin.w − dc` (end edge fixed)
  - **bottom** (`s`): `h = origin.h + dr`
  - **top** (`n`): `y = origin.y + dr`, `h = origin.h − dr` (bottom edge fixed)
  - Clamp as in §6.6, always keeping the opposite edge fixed.
- If `pitchX` is 0 (unmeasured), pointer/position updates on the X axis are treated as delta 0.

---

## 6. Layout model and algorithms

### 6.1 Invariants (hold after every public call)

1. Ids are unique within the engine. Every authored layout contains exactly the same id set (§9.5).
2. No two items in a committed or preview layout overlap (statics included).
3. Every item satisfies the bounds of §5.1 and its effective constraints (§6.3), except `MAX_ROWS_EXCEEDED` tolerance for input data (§6.8).
4. Layouts are returned in reading order (§6.2).
5. The engine never mutates an input object or an object it previously returned (§15.2).

### 6.2 Ordering and tie-breaks

- **Reading order** `cmpYX(a, b)`: by `y`, then `x`, then `id` by UTF-16 code-unit comparison (`a.id < b.id`, **not** `localeCompare`).
- **Column order** `cmpXY(a, b)`: by `x`, then `y`, then `id`.
- **Overlap**: `a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h` (touching edges do not overlap).

Input array order never affects results. Two inputs containing the same items in a different order produce identical output.

### 6.3 Normalization and clamping

Normalization applies to every item that enters the engine (`createGrid`, `setLayout`, `restore`, `addItem`, drop start, `updateItem` patches) and to method arguments (`moveItem`, `resizeItem`). For each item, against the active breakpoint's `cols` (or the target breakpoint's `cols` when normalizing a non-active layout):

1. **Id.** It must be a non-empty string, else `INVALID_ITEM`. Duplicates within the input, or against existing items for `addItem`/drop, throw `DUPLICATE_ID`.
2. **Finite numbers.** `x`, `y`, `w`, `h` must be `number` and finite, else `INVALID_ITEM` (input data) or `INVALID_ARGUMENT` (method arguments). For `addItem`, `x`/`y` may be omitted. `minW`/`minH` must be finite when present. `maxW`/`maxH` must be finite or `Infinity` when present. Any other value throws `INVALID_ITEM`.
3. **Rounding.** Round every finite numeric field with `Math.round`. Issue `ROUNDED` if any value changed.
4. **Effective constraints** (stored constraint values are kept as given after rounding, because they express author intent; only the *effective* values are clamped):
   ```
   minW' = clamp(minW ?? 1, 1, cols)
   maxW' = clamp(maxW ?? cols, minW', cols)
   minH' = clamp(minH ?? 1, 1, maxRows)
   maxH' = clamp(maxH ?? Infinity, minH', maxRows)
   ```
   If the stored `minW > maxW` or `minH > maxH`, issue `CONSTRAINT_CONFLICT` (min wins).
5. **Size.** `w = clamp(w, minW', maxW')` and `h = clamp(h, minH', maxH')`. Issue `WIDER_THAN_COLS` if the original `w > cols`, otherwise `CLAMPED_SIZE` if the value changed.
6. **Position.** `x = clamp(x, 0, cols − w)` and `y = max(0, y)`. Issue `CLAMPED_POSITION` if either changed.
7. **Reflow** the whole layout (§6.4) with no pinned items. Issue `OVERLAP_RESOLVED` for each non-static item and `STATIC_OVERLAP` for each static item whose position changed.
8. If `bottom(layout) > maxRows`, issue `MAX_ROWS_EXCEEDED`. The layout is still accepted (§6.8).

Method arguments (`moveItem`, `resizeItem`, interaction targets) are clamped silently with steps 3, 5 and 6 and produce no issues.

Issues from engine calls after creation are emitted through `normalize` when non-empty and are available from `getIssues()`. A drop or a deferred breakpoint switch reports its issues when its layout becomes committed or active (§12.2). Issues raised during `createGrid` are available from `getIssues()` (there are no listeners yet).

### 6.4 Reflow: settle and compact

`reflow(items, mode, pinned, tiers)` is the single placement routine. Every algorithm below is built from it.

```
function reflow(items, { cols, compact }, pinned: Rect[] /* ordered */, tier: (item) => 0|1|2):
  placed = []
  // 1. statics, in reading order. A static overlapping an earlier static is resolved
  //    along the resolve axis (only happens during normalization).
  for s in sort(items.filter(static), cmpYX):  placed.push(resolve(s, placed))
  // 2. pinned non-static rects in the given order (callers guarantee no overlap with statics or each other)
  for p in pinned:                              placed.push(p)
  // 3. the rest, by (tier, order)
  order = compact === 'horizontal' ? cmpXY : cmpYX
  for it in sort(rest, (a, b) => tier(a) - tier(b) || order(a, b)):
     r = resolve(it, placed)
     if compact === 'vertical':   r = riseUp(r, placed)
     if compact === 'horizontal': r = riseStart(r, placed)
     placed.push(r)
  return sort(placed, cmpYX)
```

`tier` defaults to 0 for every item. It is used to give existing items priority over inserted ones (§9.5).

**`resolve(r, placed)`.** The resolve axis is *down* for `vertical` and `none`, and *toward inline-end* for `horizontal`.

```
resolveDown(r):  loop { hits = placed ∩ overlaps(r); if none: return r; r.y = max(h.y + h.h for h in hits) }
resolveEnd(r):   loop { hits = placed ∩ overlaps(r); if none: return r
                        nx = max(h.x + h.w for h in hits)
                        if nx + r.w <= cols: r.x = nx  else: r.x = 0; r.y = r.y + 1 }
```

**`riseUp(r, placed)`.** Let `P` be the placed items whose columns intersect `[r.x, r.x + r.w)` and whose bottom `p.y + p.h ≤ r.y`. Then `r.y = max(0, max(p.y + p.h for p in P))`. This is "rise until blocked". It never passes through an item, including statics.

**`riseStart(r, placed)`.** The same along x. Let `P` be the placed items whose rows intersect `[r.y, r.y + r.h)` and whose `p.x + p.w ≤ r.x`. Then `r.x = max(0, max(p.x + p.w for p in P))`.

`compact === 'none'` does resolve only, with no rise.

Complexity is O(n²) per reflow. Each `resolve` loop is bounded by the number of placed items.

Shorthands used below:
- `settle(L, pinned)` = `reflow` with the current compaction's **resolve axis** (end for `horizontal`, down otherwise) but **no rise step**, with `pinned` placed in step 2.
- `compactLayout(L)` = `reflow(L, {cols, compact}, [])`, or `L` unchanged when `compact === 'none'`.

### 6.5 Move pipeline (drag, `moveItem`, drop, `updateItem` position)

Input: start layout `S` (committed layout when the interaction started, or the current committed layout for API calls), moving item `M` (absent from `S` for drop), and target rect `T` (already clamped by §6.3 steps 5–6).

1. **Static check.** If `T` overlaps any static item in `S` → **invalid**.
2. **preventCollision.** If `preventCollision` is true and `T` overlaps any non-static item of `S` other than `M` → **invalid**. When valid, `L1 = S` with `M` at `T` (no displacement), then continue at step 5.
3. **Hop-over** (only for `drag`/`moveItem` with `compact ∈ {vertical, none}`, and only when `M` exists in `S`). Take the non-static items of `S` that overlap `T` (the *colliders*), in reading order. For each collider `C`: if `origin.y < C.y` (M arrived from above C), the candidate is `C' = C with y = T.y − C.h`. Accept the candidate if `C'.y ≥ 0` and `C'` overlaps none of: statics, `T`, previously accepted hops, and the non-collider items of `S` other than `M` at their `S` positions. Accepted hops become pinned. For `compact === 'horizontal'` the rule is mirrored: `origin.x < C.x` gives candidate `x = T.x − C.w`.
4. **Displace.** `L1 = settle(S with M at T, pinned = [T, ...acceptedHops])`. Non-pinned items that overlap get pushed along the resolve axis, cascading in order.
5. **Compact.** `L2 = compactLayout(L1)`. M is **not** pinned here, so in vertical mode it rises like any other item. `L2` is the **preview** and `M` in `L2` is the **placeholder**.
6. **maxRows.** If `bottom(L2) > max(maxRows, bottom(S))` → **invalid**.

Outcomes:
- *Invalid* target in an interaction: the preview and placeholder stay at their last valid state, `blocked = true`, and `rect` still follows the input (§8.5). For `moveItem`/`updateItem` the call returns `false` and nothing changes. For drop commit see §8.4.
- *Valid*: the preview becomes `L2`.

Because every frame is computed from `S` (not the previous frame), the preview is a pure function of `(S, T, options)`, which makes it deterministic and free of jitter.

Worked example (vertical, one column): `A{y0 h1}`, `B{y1 h1}`. Dragging A to `y = 1` collides with B. `origin.y 0 < B.y 1`, so the hop candidate is `B y = 0`. It is free because A has vacated it, so the hop is accepted. `L1 = {B y0, A y1}` and compacting leaves it unchanged. Result: **swap**. Without hop-over, A would always rise back into its old slot and "move down" would be impossible in vertical mode.

### 6.6 Resize pipeline (resize interaction and `resizeItem`)

1. Compute the raw target from the handle (§5.4), or from `w`/`h` for `resizeItem`, which keeps `x`/`y` (top/start edges fixed).
2. **Clamp with the anchored edge fixed.** Clamp `w` to `[minW', maxW']`, then to the grid: for the end edge `w ≤ cols − x`; for the start edge `x ≥ 0`, so `w ≤ origin.x + origin.w`. Recompute `x` from the fixed end edge. Do the same for `h` with `y ≥ 0`, and `y + h ≤ maxRows` when `maxRows` is finite.
3. Run steps 1, 2, 4, 5 and 6 of §6.5 with `T` = the resized rect. There is **no hop-over** for resize.

For a geometry patch in `updateItem`, use the current coordinate for any omitted `x` or `y`, then clamp the combined rectangle according to §6.3 and run §6.5 without hop-over. For example, setting `w: 2` at `x: 2` in a three-column grid clamps the resulting `x` to 1.

### 6.7 Auto-placement (first-fit)

`findFreePosition(layout, w, h, {cols, maxRows, x?, y?})`, after clamping `w`/`h` per §6.3:

- Neither given: scan `y = 0, 1, 2, …` and, within each row, `x = 0 … cols − w`. Return the first position where the rect overlaps nothing.
- `x` given: scan `y = 0, 1, …` at that `x`.
- `y` given: scan `x = 0 … cols − w` at row `y`, then the following rows.
- The scan stops with `null` when `y + h > maxRows`. When `maxRows` is infinite it always succeeds at or below `bottom(layout)`.

Implementations MAY skip ahead (for example, jump `x` past the right edge of a colliding item) as long as the result is identical.

`addItem` without a full position: `T = findFreePosition(...)`, or throw `NO_SPACE`. Then run §6.5 steps 4–6 (there are no collisions by construction), so in vertical mode the item may rise. `addItem` with both `x` and `y`: run the full §6.5 pipeline as a drop at `T`. If the result is invalid, throw `NO_SPACE` with `details.reason = 'occupied' | 'static' | 'maxRows'`.

### 6.8 Validity rules summary

A target is invalid if it overlaps a static, or overlaps any item while `preventCollision` is on, or if the preview's bottom exceeds `max(maxRows, bottom(S))`. Out-of-bounds coordinates are never invalid; they are **clamped** first. For `updateItem`, apply this ceiling to the proposed active layout, including constraint-only changes. Reject a patch that exceeds it atomically. Propagation to inactive authored layouts uses the input-layout overflow tolerance. Report their overflow when they become active (§9.5). The `max(…, bottom(S))` tolerance means a layout that already overflows `maxRows` (accepted from input with `MAX_ROWS_EXCEEDED`) never gets stuck: operations may not make the overflow **worse**.

---

## 7. Engine method reference

"Cancels interaction" means: if an interaction is active, it ends first with `interactionEnd {committed: false, reason: 'interrupted'}`. All methods throw `DESTROYED` after `destroy()`, except `destroy()` itself, which is idempotent.

| Method | Behaviour | Throws | Clamps | No-op / returns |
|---|---|---|---|---|
| `createGrid(options?, layout?)` | Validates options. Normalizes the layout into authored layout(s) (§9.3). No events | `INVALID_OPTIONS`, `INVALID_ITEM`, `DUPLICATE_ID` | Items per §6.3 | `layout` omitted → empty authored layout for the initial breakpoint |
| `setOptions(patch)` | §4 merge. Layout-affecting changes cancel the interaction, re-derive or re-normalize (§9.6), and clear history | `INVALID_OPTIONS` | — | Equal options → no-op |
| `setContainerWidth(px)` | Updates metrics. May switch breakpoint (§9.2) | `INVALID_ARGUMENT` if `px` is not finite or `< 0` | — | `px === 0` → ignored (hidden container); same width → no-op |
| `setLayout(layout, {history = true})` | Array → replaces the **active** breakpoint's layout and makes it authored. Record → replaces the **whole authored map** (unlisted breakpoints become derived). Cancels interaction | `INVALID_ITEM`, `DUPLICATE_ID` | §6.3 | Structurally equal to current (by id; all fields `===`) → no-op (no events, no history) |
| `addItem(input)` | §6.7. Added to the active layout; inserted (tier 2) into other authored layouts at its scaled position (§9.5). Cancels interaction | `INVALID_ITEM`, `DUPLICATE_ID`, `NO_SPACE` | §6.3 | Returns the placed `LayoutItem` |
| `removeItem(id)` | Removes from all authored layouts. Each authored layout is compacted. Cancels interaction | — | — | Unknown id → `false`, no events |
| `moveItem(id, x, y)` | §6.5 as an API move (hop-over applies). Works on static/non-draggable items (static target must not overlap other statics). Cancels interaction | `UNKNOWN_ID`, `INVALID_ARGUMENT` | x, y | Invalid target or same position → `false` |
| `resizeItem(id, w, h)` | §6.6, top/start edge fixed. Works on static/non-resizable items. Cancels interaction | `UNKNOWN_ID`, `INVALID_ARGUMENT` | w, h | Invalid or unchanged → `false` |
| `updateItem(id, patch)` | Geometry fields (`x,y,w,h`) → current values for omitted coordinates, then §6.3 clamping and the combined §6.5 move+resize target (no hop). Constraint/flag fields → re-clamp + reflow. Non-geometry fields (`min*/max*`, `static`, `draggable`, `resizable`, `resizeHandles`, `data`) are applied to **all** authored copies of the item; geometry to the active layout only. Cancels interaction | `UNKNOWN_ID`, `INVALID_ITEM` | §6.3 | Nothing changed or invalid geometry → `false` |
| `startInteraction(e)` | §8 | `INVALID_ARGUMENT` (kind/source), `UNKNOWN_ID` (drag/resize), `DUPLICATE_ID`/`INVALID_ITEM` (drop), `INTERACTION_ACTIVE` | — | Not eligible (§8.2) → `false` |
| `updateInteraction(u)` | §8.3 | `INVALID_ARGUMENT` (non-finite numbers, `step` from a pointer source, `outside`/`position` on resize) | target | Idle → `{changed:false, blocked:false, interaction:null}` |
| `endInteraction(commit = true)` | §8.4 | — | — | Idle → `{committed:false, changed:false, item:null}` |
| `serialize(opts)` | §10 | — | — | — |
| `restore(input)` | §10.4. Cancels interaction. Clears history | `INVALID_SERIALIZED`, `UNSUPPORTED_VERSION`, `DUPLICATE_ID`, `INVALID_ITEM` | §6.3 | — |
| `undo()` / `redo()` | §11. Cancels interaction | — | — | Nothing to undo/redo → `false` |
| `clearHistory()` | Empties both stacks; `historyChange` if anything changed | — | — | — |
| `subscribe(fn)` | Returns an idempotent unsubscribe | `INVALID_ARGUMENT` if not a function | — | — |
| `destroy()` | Cancels interaction (emits), removes all listeners, marks destroyed | — | — | Idempotent |

---

## 8. Interaction state machine

### 8.1 States

```
                 startInteraction(drag|resize|drop) → true
   ┌────────┐ ─────────────────────────────────────────▶ ┌──────────────────────────┐
   │  idle  │                                            │ active(kind, source)     │◀─┐ updateInteraction
   └────────┘ ◀──────────────────────────────────────── └──────────────────────────┘ ─┘ (valid / invalid / outside)
        ▲       endInteraction(true)  → commit (preview → committed, history)
        │       endInteraction(false) → cancel (preview discarded)
        └────── interrupted: any committed mutation, restore, undo/redo, layout-affecting setOptions,
                breakpoint switch, removeItem, destroy (§8.7)
```

There is exactly one interaction per engine at a time.

### 8.2 `startInteraction(e)`

| `kind` | Eligibility (else returns `false`, no event) | Initial state |
|---|---|---|
| `drag` | `options.draggable && item.draggable !== false && !item.static` | `origin = placeholder = item`, `preview = S`, `rect = toPixels(item)` |
| `resize` | `options.resizable && item.resizable !== false && !item.static`. For `source: 'pointer'`, `handle` (default `'se'`) must be in `item.resizeHandles ?? options.resizeHandles` (visual names) | same as drag; `handle` stored. Keyboard resize ignores `handle` and always moves the logical end/bottom edges |
| `drop` | `item` normalized (§6.3 steps 1–5; `x`/`y` ignored); id must not exist | `origin = null`, `placeholder = null`, `rect = null`, `preview = S` |

`source` defaults to `'pointer'`. On success, emits `interactionStart`. Throws `INVALID_ARGUMENT` for an invalid kind or source, and `INTERACTION_ACTIVE` if an interaction is already active (adapters check `getInteraction()` and ignore secondary pointers).

### 8.3 `updateInteraction(u)` per state

| Update | drag | resize | drop |
|---|---|---|---|
| `pointer {dx, dy}` | §5.4 → `T`; §6.5 | §5.4 (handle) → `T`; §6.6 | `INVALID_ARGUMENT` |
| `position {left, top}` | §5.4 → `T`; §6.5 | `INVALID_ARGUMENT` | §5.4 → `T`; §6.5 (no hop) |
| `cells {dx, dy}` | `T = origin + (dx, dy)`; §6.5 | edges per handle (logical) by `(dx, dy)`; §6.6 | `INVALID_ARGUMENT` |
| `step {dx, dy, op}` (keyboard only) | see below | see below | `INVALID_ARGUMENT` |
| `outside` | `INVALID_ARGUMENT` | `INVALID_ARGUMENT` | `placeholder = null`, `preview = S`, `rect = null` |

**Step semantics (keyboard).** Let `P` be the current placeholder.
- `op: 'move'` (only one of `dx`/`dy` non-zero; otherwise `INVALID_ARGUMENT`): for `k = 1, 2, …`, take `T = P + k·(dx, dy)`, clamped. Stop at the first `k` where §6.5 is valid **and** the resulting placeholder differs from `P` (position or size). Search bounds: `T.x` within `[0, cols − w]`; when moving up, `T.y ≥ 0`; when moving down, `T.y ≤ max(bottom(S), P.y + 1)` and `T.y + h ≤ maxRows`. The search ends when the next `T` would leave these bounds. If nothing is found, set `blocked = true` and leave the preview unchanged. Statics are therefore **skipped over** by the keyboard.
- `op: 'resize'` (allowed for any keyboard-sourced interaction, whether started as drag or resize): `w = P.w + dx`, `h = P.h + dy` with start/top edges fixed (logical end/bottom move); §6.6; no search. Clamped-to-same or invalid → `blocked = true`.

A pointer-sourced `step` is `INVALID_ARGUMENT`. Each keyboard step checks eligibility for its own operation. A move requires both the grid and the item to allow dragging. A resize requires both to allow resizing. An ineligible step sets `blocked = true` and keeps the preview.

**Effects.** If the placeholder, preview, `rect` or `blocked` changed, emit `interactionUpdate` (at most one per call). `blocked` is recomputed on every update and is visible in the snapshot. `changed` in the result refers to the placeholder/preview only (rect-only changes report `changed: false`).

### 8.4 `endInteraction(commit = true)`

- **Commit** (`commit === true` and a placeholder exists): the committed layout becomes the preview, and the active breakpoint becomes authored. If the layout changed: push a history entry (§11), then emit `layoutChange` (`reason`: drag→`'move'`, resize→`'resize'`, drop→`'drop'`; `fromInteraction: true`), then `historyChange`, then `interactionEnd {committed: true, reason: 'commit'}`. If nothing changed: only `interactionEnd {committed: true}` with `EndResult.changed = false`.
- **Drop with no placeholder** (never valid or ended `outside`) and `commit === true`: treated as cancel. `EndResult.committed = false`, and `interactionEnd {committed: false, reason: 'cancel'}`.
- **Cancel** (`commit === false`): preview discarded, `interactionEnd {committed: false, reason: 'cancel'}`.
- The new state is idle in every case. A committed drop reports its retained normalization issues before `interactionEnd`. Cancelling a drop discards its issues.

### 8.5 Floating rect

- Pointer drag: `rect = toPixels(origin)` translated by `(dx, dy)` (visual, unclamped).
- Position (drag/drop): `rect = {left, top, width, height}` using the moving item's pixel size.
- Pointer resize: `toPixels(origin)` with the dragged visual edges moved by the raw delta, then each dimension clamped to the pixel sizes of `minW'..maxW'` and `minH'..maxH'`, keeping the opposite edge fixed.
- `cells` and keyboard `step` updates: `rect = toPixels(placeholder)`.

Adapters render the moving element at `rect` and the placeholder at `toPixels(placeholder)`.

### 8.6 External drop (toolbox) flow

```
startInteraction({ kind: 'drop', item: { id, w, h, ...constraints, data } })
  → updateInteraction({ type: 'position', left, top })   // while the pointer is over the container
  → updateInteraction({ type: 'outside' })               // when it leaves
  → endInteraction(true | false)                          // pointerup / Escape
```

On commit, the item is added to the active layout and inserted into the other authored layouts (§9.5), and the result is `EndResult.item`. The keyboard alternative for toolboxes is `addItem` (auto-place, §18.2).

### 8.7 Interruption

An active interaction ends with `reason: 'interrupted'` when one of these calls changes committed state: `setLayout`, `addItem`, `removeItem` (of **any** item), `moveItem`, `resizeItem`, `updateItem`, `restore`, `undo`, `redo`, `setOptions` with a layout-affecting key or with `draggable`/`resizable` set to `false`, `setContainerWidth` that **switches breakpoint**, and `destroy`. Its interruption event precedes the other events from that call. Equal replacements, unchanged item edits, blocked targets and invalid item edits keep the active interaction. A failed mutation leaves committed state unchanged. Other calls that keep the interaction include `setOptions` touching only `rowHeight`, `gap`, `dir`, `resizeHandles`, `historyLimit`, `initialBreakpoint`; `setContainerWidth` within the same breakpoint (pixel conversions use the new metrics from the next update); read methods; `clearHistory`.

### 8.8 Keyboard operations → engine calls (adapters)

| Key (item/handle focused) | State | Engine call |
|---|---|---|
| `Space` / `Enter` | idle | Start a keyboard drag if draggable, or a keyboard resize if only resizable. Pass `source:'keyboard'` to `startInteraction`. If neither is allowed or starting returns `false`, announce *locked*. |
| `ArrowUp/Down/Left/Right` | lifted | `updateInteraction({type:'step', dx, dy, op})` with `op:'move'` in a drag lift or `op:'resize'` in a resize lift (horizontal mirrored in RTL, §18.1). |
| `Shift` + Arrow | lifted | `updateInteraction({type:'step', dx, dy, op:'resize'})` |
| `Enter` / `Space` | lifted | `endInteraction(true)` |
| `Escape` | lifted | `endInteraction(false)` |
| focus leaves the keyboard target that started the lift | keyboard lift | `endInteraction(false)`, including when the next target is another control inside the same widget. |

Adapters SHOULD use `resolveKeyboardCommand` (§18.6) instead of hand-written key handling.

---

## 9. Breakpoints

### 9.1 Model

- With `breakpoints: null` there is one implicit breakpoint `{name: 'default', minWidth: 0, cols: options.cols}`.
- Breakpoints are kept internally sorted by `minWidth`, descending.
- Each breakpoint is either **authored** (it has a stored layout) or **derived** (it doesn't). `getLayouts()`, `serialize()` and `layoutChange.layouts` contain **authored layouts only**.
- A breakpoint becomes authored when: it is supplied by `createGrid`/`setLayout`/`restore`; or any committed change (API mutation or interaction commit) happens while it is active. It becomes derived again only through `setLayout(record)`/`restore` omitting it, through undo back to a state where it was derived, or through removal from `options.breakpoints`.
- The item **set** (ids) is shared by all breakpoints. Geometry is per breakpoint.

### 9.2 Active breakpoint selection

- Before the first measurement, select `initialBreakpoint ?? <largest minWidth>`. An initial-breakpoint-only patch takes effect immediately while idle and after the active interaction ends otherwise. It never interrupts. After measurement, continue selecting by container width.
- On `setContainerWidth(W > 0)`: the breakpoint with the largest `minWidth ≤ W`. If none qualifies (every `minWidth > W`), the breakpoint with the smallest `minWidth`. There is no hysteresis.
- `W` is the **container** content width (container-query semantics), not the viewport.

### 9.3 Initial layouts (`createGrid`, `setLayout`, `restore`)

- `Layout` (array) → authored for the initial (or currently active) breakpoint.
- `ResponsiveLayouts` (record) → authored for each **known** breakpoint name. Unknown names are ignored with `UNKNOWN_BREAKPOINT`. An empty record gives an empty authored layout for the active breakpoint.
- Each authored layout is normalized against its own breakpoint's `cols`.
- Then the id sets are reconciled (§9.5).

### 9.4 Derivation

`deriveLayout(source, fromCols, toCols)`:

1. If `fromCols === toCols`, copy the geometry. Otherwise, for every item (statics included): `w' = max(1, round(w × toCols / fromCols))`, `x' = round(x × toCols / fromCols)`, and `y`, `h` unchanged.
2. Normalize (§6.3) and reflow against `toCols` with the current `compact` and `maxRows`.

**Source selection** for a derived breakpoint: the nearest **authored** breakpoint with a larger `minWidth` (closest first). If there is none, the nearest authored one with a smaller `minWidth`. While a derived breakpoint is active, its layout is recomputed whenever its source changes (for example, after undo, `addItem`, or `setLayout(record)`), with `layoutChange {reason: <cause>}`. Derived layouts are never cached as authored.

### 9.5 Id-set reconciliation and multi-breakpoint mutations

- After any operation that sets authored layouts, the item set is the **union** of ids across authored layouts. An id missing from an authored layout `B` is inserted into `B` at its derived position (scaled from the nearest authored layout that contains it, using the source-selection order of §9.4), with **tier 2**, so existing items keep their places. This raises `MISSING_ITEM_FILLED`.
- `addItem`/drop commit: the item is placed in the active layout. Every other authored layout gets it inserted at the scaled position (tier 2) and reflowed. Derived layouts follow automatically.
- `removeItem`: removed from every authored layout. Each one is then compacted (`compactLayout`).
- Field-only `updateItem` patches are applied to every authored copy (§7). Inactive authored layouts receive propagated updates under the input normalization rules. Report any `MAX_ROWS_EXCEEDED` issue when the affected breakpoint becomes active.

### 9.6 Switching breakpoints and changing columns

On `setContainerWidth` that changes the active breakpoint, in this order:
1. Interrupt any interaction.
2. Compute the new active layout (authored, or derived via §9.4).
3. Emit `breakpointChange`, then `layoutChange {reason: 'breakpoint'}` (only if the visible layout differs), then `metricsChange` and `normalize` if activating the breakpoint yielded issues.

History is **not** cleared (§11).

On `setOptions` that changes columns:
- `breakpoints: null` and `cols` changes: the `'default'` authored layout is re-derived from itself (`deriveLayout(old, oldCols, newCols)`), and `COLS_MISMATCH` issues are raised.
- `breakpoints` changes: authored layouts for names that still exist with a **different** `cols` are re-derived from themselves. Layouts for removed names are dropped (`UNKNOWN_BREAKPOINT`). New names are derived. The active breakpoint is re-selected for the current width.
- `compact`, `preventCollision` or `maxRows` changes: every authored layout is re-normalized (§6.3 step 7 onward).
- In every case: interrupt, `optionsChange`, then `breakpointChange` (if the breakpoint changed), then `layoutChange {reason: 'options'}` (if the visible layout changed), then `metricsChange` (if changed), then `historyChange` (history cleared when anything layout-affecting changed, §11), then `normalize` (if issues).

---

## 10. Serialization

### 10.1 Format (version 1)

```json
{
  "version": 1,
  "layouts": {
    "lg": { "cols": 12, "items": [ { "id": "sales", "x": 0, "y": 0, "w": 4, "h": 2 } ] },
    "sm": { "cols": 4,  "items": [ { "id": "sales", "x": 0, "y": 0, "w": 4, "h": 2, "static": true } ] }
  }
}
```

- `layouts` holds **authored** breakpoints only. Keys are in breakpoint order (largest `minWidth` first). Single-breakpoint grids use the key `"default"`.
- Items are in reading order. Keys are emitted in the order `id, x, y, w, h, minW, maxW, minH, maxH, static, draggable, resizable, resizeHandles, data`. Optional fields are omitted when `undefined`, and `maxW`/`maxH` are omitted when `Infinity`. `false` flags are emitted only when explicitly set.
- `serialize({ includeData = true })`. With `false`, `data` is omitted. `data` is copied by reference; making it JSON-safe is the caller's responsibility.
- `JSON.stringify(serialize())` is byte-identical for equal engine states.

### 10.2 Version field

`version` is a positive integer, `SERIALIZED_VERSION = 1` for 0.x. It is bumped **only** for breaking changes to the format. Adding an optional field is not breaking and does not bump it. Readers ignore unknown fields, and the engine drops them on restore.

### 10.3 Migration policy

- `migrateSerialized(input)` validates `input`. Then: `version > SERIALIZED_VERSION` → `UNSUPPORTED_VERSION`; `version < SERIALIZED_VERSION` → apply the migration chain `vN → vN+1 → …`. A malformed envelope throws `INVALID_SERIALIZED`. Validate every item in every layout before dropping unknown breakpoint names. An invalid item throws `INVALID_ITEM`. `isSerializedLayout` returns false when that validation would throw.
- Every published grid-core version can read **every serialized version ever published** within the same major version. Removing support for an old version requires a major release of `@noir-ui/grid-core` and a changelog entry.
- Each migration is a pure function with its own unit tests and fixtures stored under `packages/core/test/fixtures/serialized/vN.json`.

### 10.4 `restore(input)`

1. `migrateSerialized`.
2. Known breakpoint names are used. Unknown names are dropped (`UNKNOWN_BREAKPOINT`). When `breakpoints` is `null` and there is no `"default"` key, the entry whose `cols` is closest to `options.cols` (ties: larger `cols`) becomes `"default"`.
3. For each layout whose stored `cols` differs from the breakpoint's current `cols`: `deriveLayout(items, stored, current)` with `COLS_MISMATCH`.
4. If no usable layout remains, throw `INVALID_SERIALIZED` with `details.reason = 'noUsableLayouts'` (state unchanged, so the app can fall back to its default layout).
5. Normalize and reconcile (§9.3, §9.5). Duplicate ids within one layout → `DUPLICATE_ID`.
6. Replace the authored map. Interrupt the interaction. **Clear history.** Emit `layoutChange {reason: 'restore'}`, then `historyChange` (if it changed), then `normalize` (if issues).

---

## 11. Undo / redo

- **Entry.** `{ before: AuthoredMap, after: AuthoredMap, reason: ChangeReason }`, where `AuthoredMap` is the map from breakpoint name to `Layout` for authored breakpoints. Structural sharing keeps entries cheap.
- **Recorded** after every committed change from: `addItem`, `removeItem`, `moveItem`, `resizeItem`, `updateItem` (any field, `data` included), interaction commits that changed the layout, drop commits, and `setLayout` with `history !== false`.
- **Not recorded:** no-op calls, breakpoint switches, `setContainerWidth`, `setOptions`, `restore`, and `undo`/`redo` themselves.
- **Cleared** (both stacks) by `restore`, `clearHistory`, and any `setOptions` that is layout-affecting (`cols`, `breakpoints`, `compact`, `preventCollision`, `maxRows`), because older snapshots may not satisfy the new options.
- **Global stack.** One stack across all breakpoints. `undo()` restores `before` for the whole authored map, so undoing a desktop edit while on mobile changes the desktop layout, and a derived mobile layout re-derives visibly.
- **Limit.** `historyLimit` entries (default 100). Oldest entries are dropped first. Lowering the limit with `setOptions` trims immediately. `0` disables recording (`canUndo()` is always `false`).
- A new entry clears the redo stack.
- `undo()`/`redo()` interrupt the interaction, apply the snapshot, then emit `layoutChange {reason: 'undo' | 'redo'}` (if the visible layout differs, otherwise nothing visible changes but authored layouts still update) and `historyChange`. They return `false` when the stack is empty.

---

## 12. Events

### 12.1 Union

See `GridEvent` in §3.4. Payload objects are frozen. Every event carries current data, so listeners don't need to call getters.

### 12.2 Emission order per call

| Call | Events, in order (each only if applicable) |
|---|---|
| any interrupting call while active | `interactionEnd {reason:'interrupted'}` **first**, then the call's own events |
| `startInteraction` | `interactionStart` |
| `updateInteraction` | `interactionUpdate` |
| `endInteraction(true)` with change | `layoutChange` → `historyChange` → `normalize` (drop only) → `interactionEnd` |
| `endInteraction(true)` without change / `(false)` | `interactionEnd` |
| `addItem`/`removeItem`/`moveItem`/`resizeItem`/`updateItem`/`setLayout` | `layoutChange` → `historyChange` → `normalize` |
| `undo`/`redo` | `layoutChange` → `historyChange` |
| `restore` | `layoutChange` → `historyChange` → `normalize` |
| `setOptions` | `optionsChange` → `breakpointChange` → `layoutChange` → `metricsChange` → `historyChange` → `normalize` |
| `setContainerWidth` (switch) | `breakpointChange` → `layoutChange` → `metricsChange` → `normalize` |
| `setContainerWidth` (same breakpoint) | `metricsChange` |
| `clearHistory` | `historyChange` |
| `destroy` | `interactionEnd {reason:'interrupted'}` (if active); then no more events |

`historyChange` is emitted only when `canUndo` or `canRedo` actually changes. If ending an interaction applies a deferred initial breakpoint, emit the breakpoint events after the interaction events in the same call. Derivation issues become observable when that breakpoint becomes active.

### 12.3 Dispatch rules

- Events are dispatched synchronously, before the method returns. The snapshot (`getSnapshot()`) is updated **before** the first event of a call. During the final interruption event from `destroy()`, listeners can read the final snapshot. Destruction drops other queued events after delivery of any event already in progress. `snapshot.version` increments once per call that changed anything.
- Listeners run in subscription order. A listener added during dispatch receives events from the next one onward. A listener removed during dispatch receives nothing further.
- **Re-entrancy.** A listener may call engine methods. Events produced by such calls are queued and delivered after the current event has reached all listeners (FIFO), so every listener sees events in causal order.
- **Errors.** If a listener throws, the error is reported with `queueMicrotask(() => { throw err })` and dispatch continues.

---

## 13. Errors

`GridError` (§3.4) is the only error class. `code` is stable API. `message` is human-readable English and not stable. `details` carries structured context (for example `{ id }`, `{ option, value }`, `{ reason }`).

| Code | Thrown by | When |
|---|---|---|
| `INVALID_OPTIONS` | `createGrid`, `setOptions` | §4 validation fails |
| `INVALID_ITEM` | `createGrid`, `setLayout`, `restore`, `migrateSerialized`, `addItem`, `updateItem`, drop start | Missing/empty id, non-finite or non-number geometry, wrong field types |
| `INVALID_ARGUMENT` | `moveItem`, `resizeItem`, `setContainerWidth`, `startInteraction`, `updateInteraction`, `subscribe` | Non-finite numbers or computed cell coordinates, negative width, invalid start kind or source, wrong update type for the kind/source |
| `DUPLICATE_ID` | `createGrid`, `setLayout`, `restore`, `addItem`, drop start | Id already present, or repeated within one input layout |
| `UNKNOWN_ID` | `moveItem`, `resizeItem`, `updateItem`, `startInteraction` | Id not in the engine (`removeItem` returns `false` instead) |
| `NO_SPACE` | `addItem` | No free position within `maxRows`, or an explicit position is invalid (`details.reason`) |
| `INTERACTION_ACTIVE` | `startInteraction` | Another interaction is active |
| `INVALID_SERIALIZED` | `restore`, `migrateSerialized` | Malformed payload or no usable layouts |
| `UNSUPPORTED_VERSION` | `restore`, `migrateSerialized` | `version` newer than supported |
| `DESTROYED` | every method after `destroy()` (except `destroy`) | — |

**Policy.** Programmer errors (bad ids, bad types, wrong state) **throw**. Out-of-range but finite numbers are **clamped** (with issues for input data). Operations that are valid but impossible (invalid targets, unknown id on remove, idle updates) are **no-ops returning `false`/empty results**.

---

## 14. Edge cases

| # | Case | Required behaviour |
|---|---|---|
| E1 | **Item wider than cols** (`w > cols`, or `minW > cols`) | Effective `w = cols` (`maxW' ≤ cols`, `minW'` clamped to `cols`), `x = 0`. Issue `WIDER_THAN_COLS`. Stored `minW` is kept, so the item regains its intended minimum on wider breakpoints. The same applies to drop/addItem inputs and to derived layouts. Drop issues surface on commit and derived issues surface on activation through `normalize` |
| E2 | **Breakpoint change** | §9.6. Interrupts the interaction. Authored layout used if present, otherwise derived (§9.4). Order: `breakpointChange` → `layoutChange` → `metricsChange` → `normalize`. History kept |
| E3 | **Breakpoint change mid-drag** | Interaction interrupted (`interactionEnd {committed:false, reason:'interrupted'}`). Adapters release pointer capture and announce *cancelled* |
| E4 | **Static item blocking the path** | Pointer target overlapping a static is invalid: placeholder stays at the last valid position, `blocked = true`. Keyboard `step` skips over statics to the next valid cell, or reports `blocked` if there is none. Pushed items resolve below/after statics and never overlap them. In vertical compaction items never rise through a static |
| E5 | **Static spanning the full width** (e.g. a header at row 0) | Items below compact up to its bottom edge. Pointer and keyboard moves check the target. A free target above the static can be reached by a pointer jump or a keyboard step that skips the occupied cells |
| E6 | **Empty layout** | Valid. `layout = []`, `rows = 0`, `containerHeight = 0`. `serialize()` → `{version:1, layouts:{<active>:{cols, items:[]}}}`. `addItem` places at `(0,0)`. `undo` → `false`. Adapters still render the labelled container, live region and instructions |
| E7 | **Duplicate id** | `DUPLICATE_ID`, atomic, in `createGrid`/`setLayout`/`restore` (within one layout) and in `addItem`/drop start (against existing ids). Adapters: two `<GridItem>`s with the same id → dev warning, only the first is bound |
| E8 | **Unknown id** | `moveItem`/`resizeItem`/`updateItem`/`startInteraction` → `UNKNOWN_ID`. `removeItem` → `false`. `getItem` → `undefined`. Adapter `<GridItem id>` with no layout entry renders nothing and warns in development |
| E9 | **Negative / NaN / Infinity / fractional coordinates** | Negative `x`/`y` → 0 (`CLAMPED_POSITION`). Fractional → `Math.round` (`ROUNDED`). `NaN`/`±Infinity` in `x,y,w,h` → `INVALID_ITEM` (data) / `INVALID_ARGUMENT` (method args). `w`/`h` ≤ 0 → clamped to the effective minimum (`CLAMPED_SIZE`) |
| E10 | **w/h below min or above max** | Clamped to `[min', max']` (`CLAMPED_SIZE`). Interactions clamp silently. Keyboard resize at a limit → `blocked`. `minW > maxW` → `CONSTRAINT_CONFLICT`, min wins |
| E11 | **maxRows overflow** | Operations: invalid if `bottom > max(maxRows, bottom(S))` (§6.8). `addItem` → `NO_SPACE`. Drop → placeholder stays at last valid (or null). Input data → accepted with `MAX_ROWS_EXCEEDED`. `h > maxRows` → clamped to `maxRows` |
| E12 | **All items static** | No interaction can start (`startInteraction` → `false`; adapters announce *locked*). `addItem` places around statics via first-fit. Compaction moves nothing |
| E13 | **Removing an item mid-interaction** (the dragged one or any other) | Interaction interrupted first, then removal applied (`interactionEnd` → `layoutChange` → `historyChange`). Adapters: unmounting a `<GridItem>` does **not** remove it from the layout (layout is data). Removing it from the layout while it is being dragged triggers the same interruption |
| E14 | **setOptions mid-interaction** | Layout-affecting keys (or disabling `draggable`/`resizable`) interrupt. `rowHeight`/`gap`/`dir`/`resizeHandles`/`historyLimit` do not; the next pixel update uses the new metrics |
| E15 | **cols reduced below an item's x or w** | Re-derivation (§9.6) scales x/w, clamps (E1), reflows |
| E16 | **Container width 0** (display:none, collapsed) | Ignored, keeping the previous breakpoint and metrics. Negative/NaN → `INVALID_ARGUMENT` |
| E17 | **Unknown breakpoint names in input** | Ignored with `UNKNOWN_BREAKPOINT`. `restore` throws `INVALID_SERIALIZED` only if no usable layout remains |
| E18 | **Overlapping items in input** | Resolved by §6.4 in reading order (later ones pushed), `OVERLAP_RESOLVED`. Overlapping statics → `STATIC_OVERLAP` |
| E19 | **Same layout set again** (controlled echo) | `setLayout` structural equality → no-op: no events, no history |
| E20 | **Drop with an existing id** | `DUPLICATE_ID` at `startInteraction` |
| E21 | **Drop released outside / never valid** | Commit treated as cancel (§8.4) |
| E22 | **Second pointer / concurrent interaction** | `INTERACTION_ACTIVE`. Adapters ignore non-primary pointers and check `getInteraction()` |
| E23 | **Interaction ends where it started** | `endInteraction(true)` → `committed: true, changed: false`. No `layoutChange`, no history |
| E24 | **Undo/redo/restore during interaction** | Interrupt, then apply |
| E25 | **Restore with different cols** | Scaled by §9.4 with `COLS_MISMATCH` |
| E26 | **Very large y** (e.g. 10⁶) | Allowed. Compaction pulls it up (vertical). With `compact: 'none'` it stays. Cost is O(n²), independent of coordinate size |
| E27 | **Listener throws / mutates returned objects** | Errors re-thrown asynchronously (§12.3). Returned objects are frozen (TypeError in strict mode) |
| E28 | **Keyboard resize when `minW === maxW` and `minH === maxH`** | `blocked`. Announce *cannot resize* |
| E29 | **Item ids with special characters** | Ids are opaque. Adapters never build DOM ids or CSS selectors from them (use `useId`/generated ids, and `data-grid-id` attribute values) |
| E30 | **RTL** | Same layouts as LTR, mirrored visually (§5.3). Keyboard horizontal arrows mirrored (§18.1). Resize handles mirrored (§5.4) |

---

## 15. Performance, immutability, packaging

### 15.1 Performance budget

| Operation (200 items, worst-case dense layout with 10 % statics, 12 cols) | Budget (p95, Node ≥ 20 on Apple M-series; CI enforces 2× headroom-adjusted threshold) |
|---|---|
| `updateInteraction` pointer/position/cells (drag or resize) | **< 2 ms** |
| `endInteraction`, `moveItem`, `resizeItem`, `removeItem` | < 2 ms |
| keyboard `step` (search) | < 16 ms |
| `addItem` (first-fit + reflow) | < 5 ms |
| `setContainerWidth` with breakpoint switch (derive) | < 5 ms |
| `createGrid`/`setLayout`/`restore` normalization | < 5 ms |

`updateInteraction` that maps to the same `T` as the previous call MUST short-circuit (no reflow) and only update `rect`. Adapters coalesce pointer moves to one update per animation frame.

### 15.2 Immutability

- Inputs are never mutated. The engine copies what it keeps.
- Every returned `LayoutItem`, `Layout` array, snapshot, interaction snapshot, options object and event payload is **frozen** (`Object.freeze`, shallow). `data` is neither frozen nor cloned.
- **Structural sharing.** An item whose fields didn't change keeps its object identity across versions. A `Layout` array keeps its identity if no item in it changed. `snapshot.preview === snapshot.layout` when idle.
- `getSnapshot()` returns the same object until the next change (safe for `useSyncExternalStore`).

### 15.3 Packaging (`@noir-ui/grid-core`)

- **0 runtime dependencies.** `"sideEffects": false`. ESM only (`"type": "module"`, `exports` with `types` + `default`), ES2022 target, `.d.ts` included.
- No DOM types (tsconfig `lib: ["ES2022"]`), no `window`/`document`/`process` references, no timers, no top-level side effects, named exports only.
- Pure helpers and a11y helpers live in separate modules so unused ones are tree-shaken.
- CI measures each package's full published entry with esbuild (`bundle: true`, `format: 'esm'`, `target: 'es2022'`, `minify: true`, production `NODE_ENV` where applicable), then gzips the result at level 9. The adapter checks externalize their framework peers and `@noir-ui/grid-core`. Budgets are strictly under **11,000 bytes** for core, **7,000 bytes** for React, and **10,000 bytes** for Angular.
- No `any` in public types (MASTER_PROMPT §9).

---

## 16. React adapter (`@noir-ui/grid-react`)

### 16.1 Package rules

- Peer dependencies: `react ^19.0.0`, `react-dom ^19.0.0`. Dependency: `@noir-ui/grid-core` (caret, same minor).
- **`'use client'`** is the first statement of every module that uses hooks, context or event handlers, and of the built entry (`dist/index.js`). The build MUST preserve directives. `@noir-ui/grid-core` has no directive. Types are importable from Server Components (`import type`).
- Re-exports every public type and helper of grid-core (§2).
- `./styles.css`: prebuilt styles that target the `data-*` attributes and `noir-grid*` classes below, for projects without Tailwind.

### 16.2 `useGrid`

```ts
export interface UseGridProps {
  options?: Partial<GridOptions>;
  /** Initial layout; later changes of IDENTITY are synced via engine.setLayout (structural no-op if equal). */
  layout?: Layout | ResponsiveLayouts;
  onLayoutChange?: (layout: Layout, detail: LayoutChangeDetail) => void;
  onBreakpointChange?: (breakpoint: string, cols: number) => void;
  onInteractionStart?: (interaction: InteractionSnapshot) => void;
  onInteractionEnd?: (interaction: InteractionSnapshot, committed: boolean) => void;
  /** Called after a drop commit (pointer) or a keyboard toolbox add. */
  onDrop?: (item: LayoutItem) => void;
  /** Override English announcement templates (§18.4). */
  announcements?: Partial<Announcements>;
  /** CSS selector: pointerdown inside a matching element never starts a drag. */
  dragCancel?: string;   // default DEFAULT_DRAG_CANCEL
  /** Bring your own engine (advanced). options/layout are still synced into it. */
  engine?: GridEngine;
}

export interface LayoutChangeDetail {
  layouts: ResponsiveLayouts;
  breakpoint: string;
  reason: ChangeReason;
  changedIds: readonly string[];
  fromInteraction: boolean;
}

export interface UseGridReturn {
  engine: GridEngine;
  snapshot: GridSnapshot;            // useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot)
  layout: Layout;                    // snapshot.layout
  preview: Layout;                   // snapshot.preview (render this)
  breakpoint: string;
  cols: number;
  interaction: InteractionSnapshot | null;
  canUndo: boolean;
  canRedo: boolean;
  undo(): boolean;
  redo(): boolean;
  /** Attach to the container: ResizeObserver → engine.setContainerWidth(contentBoxWidth). */
  containerRef: React.RefCallback<HTMLElement>;
  /** Props for the container element (role, aria-*, style height + CSS vars, data-*), merged with yours. */
  getContainerProps<P extends React.HTMLAttributes<HTMLElement>>(props?: P): P & { ref: React.RefCallback<HTMLElement> };
  /** Push a message to the live region. */
  announce(message: string): void;
  /** Ids for the live region and the instructions element (from useId). */
  ids: { liveRegion: string; instructions: string };
}

export function useGrid(props?: UseGridProps): UseGridReturn;
export const DEFAULT_DRAG_CANCEL =
  'input, textarea, select, option, button:not([data-grid-drag-handle]), a[href], [contenteditable=""], [contenteditable="true"], [data-grid-no-drag]';
```

- The engine is created once with `useState(() => createGrid(options, layout))`. That is pure and safe under StrictMode double invocation. The adapter **does not** call `engine.destroy()` on unmount: the engine holds no external resources, and StrictMode remounts would break it.
- `options` is synced with `engine.setOptions(options)` in a layout effect whenever its value changes (deep-equal patches are no-ops in the engine, so inline objects are fine).
- `layout` is synced with `engine.setLayout(layout)` when its identity changes, skipping the value the adapter itself last emitted. With breakpoints configured, controlled usage MUST pass `ResponsiveLayouts` (pass `detail.layouts` back).
- Callbacks are read through refs (latest value), so changing their identity never re-subscribes.

### 16.3 `useGridItem`

```ts
export interface UseGridItemOptions {
  /** true: pointer drags start on the drag handle, and the keyboard target is a handle. Default false (whole item). */
  handle?: boolean;
  /** Accessible name used in announcements and aria-label. Default `Widget ${id}` + dev warning. */
  label?: string;
}

export interface UseGridItemReturn {
  item: LayoutItem | undefined;                    // preview geometry
  style: React.CSSProperties;                      // §16.5
  rootProps: React.HTMLAttributes<HTMLElement> & Record<`data-${string}`, string | undefined>;
  dragHandleProps: React.ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string | undefined>;
  getResizeHandleProps(handle: ResizeHandle): React.ButtonHTMLAttributes<HTMLElement> & Record<`data-${string}`, string | undefined>;
  resizeHandles: readonly ResizeHandle[];          // effective handles; [] when not resizable
  keyboardResizeHandle: ResizeHandle | undefined;  // keyboard resize button in handle mode for a resize-only item
  isDragging: boolean;   // pointer or keyboard drag of THIS item
  isResizing: boolean;
  isLifted: boolean;     // keyboard or tap-to-place lifted state
  isStatic: boolean;
  isDisplaced: boolean;  // in interaction.displacedIds
}

export function useGridItem(id: string, opts?: UseGridItemOptions): UseGridItemReturn;
```

It must be called inside `<Grid>` (context), otherwise it throws `Error('useGridItem must be used inside <Grid>')`.

`rootProps` contains: `role="group"`, `aria-roledescription="widget"`, `aria-label`, `aria-describedby` (instructions id, only when the root is the keyboard target), `tabIndex={0}` (only when `!handle && (draggable || resizable)`), `onKeyDown`, `onPointerDown` (when `!handle`), `onBlur`, `data-grid-item=""`, `data-grid-id={id}`, `data-dragging`, `data-resizing`, `data-lifted`, `data-static`, `data-displaced`, and `className="noir-grid-item"`.

`dragHandleProps` (for a `<button type="button">`) contains: `type="button"`, `aria-label="Move {label}"`, `aria-describedby`, `aria-pressed={isLifted}`, `onPointerDown`, `onKeyDown`, `onClick` (tap-to-place, §18.3), `onBlur`, `data-grid-drag-handle=""`, `style={{ touchAction: 'none', cursor: 'grab' }}`. A non-draggable item gets `disabled` + `aria-disabled`.

`getResizeHandleProps(h)` contains `onPointerDown`, `onClick` (tap-to-place resize), `data-grid-resize-handle={h}` and `style={{ touchAction: 'none', cursor: <h>-resize }}`. For a resize-only widget in handle mode, `keyboardResizeHandle` identifies the first effective resize handle (or `se` when there are no pointer handles). Render that handle as a focusable `<button type="button">` with the returned accessible name, description, pressed state, and keyboard and blur handlers. Other resize handles are `aria-hidden="true"` and outside the tab order. A resize-only widget in whole-item mode uses the item root as its keyboard target. Both targets enter a keyboard resize lift with Space or Enter (§18.1).

### 16.4 Components (headless)

```tsx
export interface GridProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onDrop'>, UseGridProps {
  /** Use an existing useGrid() result instead of creating one (UseGridProps then ignored). */
  grid?: UseGridReturn;
  /** Accessible name of the grid region (required unless aria-labelledby is given). */
  label?: string;
  /** Placeholder element; false disables. Default <GridPlaceholder />. */
  placeholder?: React.ReactNode | false;
  children?: React.ReactNode;
}
export const Grid: React.ForwardRefExoticComponent<GridProps & React.RefAttributes<HTMLDivElement>>;

export interface GridItemProps extends React.HTMLAttributes<HTMLDivElement>, UseGridItemOptions { id: string; }
export const GridItem: React.ForwardRefExoticComponent<GridItemProps & React.RefAttributes<HTMLDivElement>>;

export const DragHandle: React.ForwardRefExoticComponent<React.ButtonHTMLAttributes<HTMLButtonElement> & React.RefAttributes<HTMLButtonElement>>;
export const ResizeHandle: React.ForwardRefExoticComponent<{ handle?: ResizeHandle } & React.HTMLAttributes<HTMLElement> & React.RefAttributes<HTMLElement>>;
export const GridPlaceholder: React.ForwardRefExoticComponent<React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<HTMLDivElement>>;

export function useGridContext(): UseGridReturn;                              // throws outside <Grid>
export function useGridItemContext(): UseGridItemReturn;                      // throws outside <GridItem>

export interface UseDropSourceOptions { onDrop?: (item: LayoutItem) => void; }
export function useDropSource(
  grid: UseGridReturn,
  item: LayoutItemInput | (() => LayoutItemInput),
  opts?: UseDropSourceOptions,
): {
  sourceProps: React.ButtonHTMLAttributes<HTMLButtonElement>;   // pointer drag + Enter/Space → addItem
  isDragging: boolean;
  /** Visual rect (viewport px) for rendering a floating preview, null when not dragging. */
  previewRect: { left: number; top: number; width: number; height: number } | null;
};
```

- `<Grid>` renders: `<div {...getContainerProps()} role="region" aria-roledescription="dashboard grid" aria-label={label}>`, then children, then the placeholder (when an interaction has one), a visually hidden live region (§18.4), and a visually hidden instructions element (§18.2). Container style: `position: relative; height: {containerHeight}px`, plus CSS variables `--grid-cols`, `--grid-row-height`, `--grid-gap-x`, `--grid-gap-y` (px). Container attributes: `data-grid=""`, `data-grid-measured`, `data-grid-interacting`, `data-grid-breakpoint`, `className="noir-grid"`.
- `<GridItem>` calls `useGridItem` and provides item context. `<DragHandle>`/`<ResizeHandle>` consume it. Children render inside the item root.
- Layout entries without a `<GridItem>` reserve their space but render nothing.
- DOM order: adapters SHOULD render children in the order the user supplies. The registry `grid` component maps `layout` (reading order) to items so Tab order matches visual order (§18.5).

### 16.5 Positioning and SSR

- **Before measurement** (`metrics.measured === false`, which includes the server render and the first client render): items use CSS-only positioning that needs no width:
  ```
  position: absolute;
  inset-inline-start: calc((100% - (cols − 1) × gapX px) / cols × x + x × gapX px);
  top: y × pitchY px;
  width:  calc((100% - (cols − 1) × gapX px) / cols × w + (w − 1) × gapX px);
  height: h × rowHeight + (h − 1) × gapY px;
  ```
  This is exact for the initial breakpoint, RTL-correct through `inset-inline-start`, and **identical on server and client**, so there is no hydration mismatch. The container height is known without width.
- **After measurement**: `position: absolute; top: 0; left: 0; width; height; transform: translate3d(left px, top px, 0)` from `toPixels`. Only `transform` is transitioned. Transitions are enabled one frame after `data-grid-measured="true"` so the switch doesn't animate.
- The moving element (`isDragging`/`isResizing` with pointer source) uses `interaction.rect`, `transition: none`, and a raised `z-index`.
- `useSyncExternalStore`'s server snapshot is the engine's initial snapshot. No render-phase reads of `window`, `document` or layout.
- The server renders `options.initialBreakpoint ?? largest`. Apps can pass a UA-derived `initialBreakpoint` to avoid a post-hydration breakpoint switch on phones.
- RSC: `<Grid>` and `<GridItem>` are client components. Their props from Server Components must be serializable (options, layout with serializable `data`); callbacks must be defined in client components.

### 16.6 Pointer behaviour (both adapters MUST match)

- Only primary pointers (`isPrimary`, `button === 0` for mouse) are handled. `setPointerCapture` is called on the pressed element.
- **Drag threshold:** 4 CSS px (mouse/pen), 8 px (touch), measured from pointerdown. Below the threshold no interaction starts, and a click on the drag handle triggers tap-to-place (§18.3).
- **Touch on a whole-item surface** (`handle: false`) needs a long press of 300 ms with less than 8 px movement before dragging, so page scrolling still works. Drag handles use `touch-action: none` and start immediately after the threshold.
- `dragCancel` selector (§16.2): pointerdown inside matching descendants is ignored (except the drag handle itself).
- Updates are coalesced to one `updateInteraction({type:'pointer', dx, dy})` per animation frame. `dx`/`dy` are in container coordinates: `(clientX − startClientX) − (containerRect.left − startContainerRect.left)`, and the same for y, so auto-scroll is compensated.
- **Auto-scroll:** the nearest scrollable ancestor (or the window) scrolls when the pointer is within 48 px of its edge, at `16 × (1 − distance/48)` px per frame.
- `pointerup` → `endInteraction(true)`. `pointercancel`, `lostpointercapture` without pointerup, or `Escape` → `endInteraction(false)`.
- `dir`: when `options.dir` isn't provided, the adapter reads `getComputedStyle(container).direction` after mount and calls `setOptions({dir})`.

---

## 17. Angular adapter (`@noir-ui/grid-angular`)

### 17.1 Package rules

- Peer dependencies: `@angular/core >=20.0.0`, `@angular/common >=20.0.0` (see `OPEN_QUESTIONS.md` Q4). Dependency: `@noir-ui/grid-core`. Built with ng-packagr (APF). Every directive and component is `standalone` with `ChangeDetectionStrategy.OnPush`.
- Uses only stable signal APIs: `input()`, `input.required()`, `model()`, `output()`, `computed()`, `effect()`, `signal()`, `afterNextRender()`, `inject()`, `DestroyRef`.
- Re-exports every public type and helper of grid-core. Ships `./styles.css` like React.

### 17.2 Directives (primitives, usable as `hostDirectives`)

```ts
@Directive({ selector: '[noirGrid]', exportAs: 'noirGrid', standalone: true })
export class NoirGridDirective {
  // inputs / models
  readonly options = input<Partial<GridOptions>>({});
  readonly items = model<Layout>([]);                                   // active breakpoint layout, [(items)]
  readonly layouts = model<ResponsiveLayouts | undefined>(undefined);   // optional, [(layouts)]; wins over items when set
  readonly label = input<string | undefined>(undefined);               // aria-label of the region
  readonly announcements = input<Partial<Announcements>>({});
  readonly dragCancel = input<string>(DEFAULT_DRAG_CANCEL);
  // outputs
  readonly layoutChange = output<LayoutChangeEvent>();
  readonly breakpointChange = output<{ breakpoint: string; cols: number }>();
  readonly interactionStart = output<InteractionSnapshot>();
  readonly interactionEnd = output<{ interaction: InteractionSnapshot; committed: boolean }>();
  readonly itemDropped = output<LayoutItem>();     // not `drop`: avoids clashing with the native DOM event
  // public API
  readonly engine: GridEngine;
  readonly snapshot: Signal<GridSnapshot>;
  readonly layout: Signal<Layout>;
  readonly preview: Signal<Layout>;
  readonly breakpoint: Signal<string>;
  readonly cols: Signal<number>;
  readonly interaction: Signal<InteractionSnapshot | null>;
  readonly canUndo: Signal<boolean>;
  readonly canRedo: Signal<boolean>;
  undo(): boolean;
  redo(): boolean;
  announce(message: string): void;
}
export interface LayoutChangeEvent {
  layout: Layout; layouts: ResponsiveLayouts; breakpoint: string;
  reason: ChangeReason; changedIds: readonly string[]; fromInteraction: boolean;
}

@Directive({ selector: '[noirGridItem]', exportAs: 'noirGridItem', standalone: true })
export class NoirGridItemDirective {
  readonly id = input.required<string>({ alias: 'noirGridItem' });
  readonly label = input<string | undefined>(undefined);
  readonly handle = input(false, { transform: booleanAttribute });
  readonly item: Signal<LayoutItem | undefined>;
  readonly isDragging: Signal<boolean>;
  readonly isResizing: Signal<boolean>;
  readonly isLifted: Signal<boolean>;
  readonly isStatic: Signal<boolean>;
  readonly isDisplaced: Signal<boolean>;
  readonly resizeHandles: Signal<readonly ResizeHandle[]>;
  readonly resizeKeyboardHandle: Signal<ResizeHandle | undefined>;
}

@Directive({ selector: '[noirDragHandle]', standalone: true })       // recommended on <button type="button">
export class NoirDragHandleDirective {}

@Directive({ selector: '[noirResizeHandle]', standalone: true })
export class NoirResizeHandleDirective {
  readonly handle = input<ResizeHandle, ResizeHandle | ''>('se', {
    alias: 'noirResizeHandle', transform: (v) => (v === '' ? 'se' : v),
  });
}

@Directive({ selector: '[noirGridPlaceholder]', standalone: true })
export class NoirGridPlaceholderDirective {}

@Directive({ selector: '[noirDropSource]', exportAs: 'noirDropSource', standalone: true })
export class NoirDropSourceDirective {
  readonly item = input.required<LayoutItemInput | (() => LayoutItemInput)>({ alias: 'noirDropSource' });
  readonly grid = input.required<NoirGridDirective>({ alias: 'noirDropSourceGrid' });
  readonly dropped = output<LayoutItem>();
  readonly isDragging: Signal<boolean>;
  readonly previewRect: Signal<{ left: number; top: number; width: number; height: number } | null>;
}
```

### 17.3 Components (conveniences)

```ts
@Component({
  selector: 'noir-grid', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: NoirGridDirective,
    inputs: ['options', 'items', 'layouts', 'label', 'announcements', 'dragCancel'],
    outputs: ['itemsChange', 'layoutsChange', 'layoutChange', 'breakpointChange', 'interactionStart', 'interactionEnd', 'itemDropped'] }],
  template: `<ng-content /> @if (showPlaceholder()) { <div noirGridPlaceholder></div> } <!-- + live region + instructions -->`,
})
export class NoirGrid { readonly showPlaceholder = input(true, { transform: booleanAttribute }); readonly grid = inject(NoirGridDirective); }

@Component({
  selector: 'noir-grid-item', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: NoirGridItemDirective, inputs: ['noirGridItem: id', 'label', 'handle'] }],
  template: `<ng-content />`,
})
export class NoirGridItem { readonly gridItem = inject(NoirGridItemDirective); }
```

Usage:

```html
<noir-grid [options]="options" [(items)]="items" label="Sales dashboard" (layoutChange)="save($event)">
  @for (it of items(); track it.id) {
    <noir-grid-item [id]="it.id" [label]="titles[it.id]" handle>
      <button type="button" noirDragHandle>⠿</button>
      …content…
      <div noirResizeHandle="se"></div>
    </noir-grid-item>
  }
</noir-grid>
```

Note: bind the item id with `[id]="…"`. A static `id="x"` attribute would also set the DOM `id`.

In handle mode, a resize-only widget uses a named native `<button type="button" noirResizeHandle>` for its keyboard resize target. Use the first effective resize handle, or supply the `se` button when there are no pointer handles. Its keyboard lift is independent of the pointer edge. In whole-item mode, the item root is the keyboard resize target. Both use the resize lift defined in §8.8 and §18.1.

### 17.4 Behaviour parity

The host attributes, ARIA, `data-*` attributes, CSS classes, pointer behaviour (§16.6), positioning and SSR (§16.5), keyboard (§18) and announcements are **identical** to React. Host bindings implement them. Children are found through DI: `NoirGridItemDirective` injects `NoirGridDirective`, and the handle directives inject `NoirGridItemDirective`.

Sync rules: an `effect()` on `items`/`layouts` calls `engine.setLayout(value)` when the value is not the one the directive last emitted (identity) and not structurally equal. Engine `layoutChange` → `items.set(layout)` and `layouts.set(layouts)` → `layoutChange.emit(...)`.

### 17.5 Zoneless, SSR, performance

- **Zoneless:** all state flows through signals (`signal(snapshot)` updated from `engine.subscribe`). No reliance on zone.js, `NgZone.onStable` or `setTimeout`-driven change detection. Works with `provideZonelessChangeDetection()`.
- **With zone.js:** `pointermove` listeners and `ResizeObserver` callbacks are registered inside `NgZone.runOutsideAngular`. Signal writes schedule change detection only when the snapshot changes.
- **SSR:** no DOM access in constructors or field initializers. `ResizeObserver`, `getComputedStyle` and pointer listeners are set up in `afterNextRender`. Server markup uses the pre-measurement CSS positioning (§16.5), so it hydrates without mismatch under `provideClientHydration()`.
- `dir` detection is the same as React (§16.6).

---

## 18. Shared accessibility contract (both adapters)

### 18.1 Keyboard map

| Key | When | Action |
|---|---|---|
| `Tab` / `Shift+Tab` | always | Follow the page tab order. Grid targets are in reading order: the move handle, the resize-only handle, or the item root in whole-item mode. |
| `Space` or `Enter` | idle, target focused | Lift to drag if draggable, or lift to resize if only resizable. If neither is enabled, announce *locked* on attempted activation. |
| `ArrowLeft/Right` | drag lift | Move one column. **LTR:** Right = `dx +1`. **RTL:** Right = `dx −1` (visual direction preserved) |
| `ArrowUp/Down` | drag lift | Move one row (`dy ∓1`) |
| `Shift` + `ArrowRight/Left` in a drag lift, or `ArrowRight/Left` with optional Shift in a resize lift | lifted | Width ±1. Grow = the arrow pointing toward the inline-end edge (Right in LTR, Left in RTL) |
| `Shift` + `ArrowDown/Up` in a drag lift, or `ArrowDown/Up` with optional Shift in a resize lift | lifted | Height +1 / −1 |
| `Enter` or `Space` | lifted | Drop (commit) |
| `Escape` | lifted, or during a pointer drag | Cancel, returning to origin |
| focus leaves the keyboard target that started the lift | keyboard lift | Cancel and restore the origin, even when focus moves within the same widget. |

Keys are handled only when `event.target` is the keyboard target itself (never when typing in a child input). Handled keys call `preventDefault()` (arrows must not scroll the page). Modifier combinations other than Shift (Ctrl, Alt, Meta) are not handled. Undo/redo shortcuts are **not** bound by default (OPEN_QUESTIONS Q12).

### 18.2 ARIA roles and attributes

| Element | Attributes |
|---|---|
| Grid container | `role="region"`, `aria-roledescription="dashboard grid"`, `aria-label` (from `label`; dev warning if missing and no `aria-labelledby`) |
| Item root | `role="group"`, `aria-roledescription="widget"`, `aria-label="{label}"`. When it is the keyboard target: `tabindex="0"`, `aria-describedby="{instructionsId}"` |
| Drag handle | native `<button type="button">`, `aria-label="Move {label}"`, `aria-describedby="{instructionsId}"`, `aria-pressed="true\|false"` (lifted state), `disabled` when not draggable |
| Resize handle | For a resize-only keyboard target in handle mode: native `<button type="button">`, `aria-label="Resize {label}"`, `aria-describedby="{instructionsId}"`, and `aria-pressed` reflecting the lift. Other resize handles are `aria-hidden="true"` and outside the tab order. |
| Placeholder | `aria-hidden="true"` |
| Live region | visually hidden `<div role="status" aria-live="assertive" aria-atomic="true">`, one per grid, always in the DOM (including SSR) |
| Instructions | visually hidden `<div id="{instructionsId}">` with `DEFAULT_ANNOUNCEMENTS.instructions` |
| Toolbox source | native `<button type="button">`, `aria-label="Add {label}"` (Enter/Space → `addItem`, auto-placed) |

Why `assertive`: each movement message supersedes the previous one, and the user is waiting on it. Stale queued "polite" messages would describe positions that are no longer true. Only interaction feedback is announced. Breakpoint switches and background changes are not.

### 18.3 Pointer alternative without dragging (WCAG 2.5.7)

- **Tap-to-place move:** a click (pointerdown + pointerup under the threshold) on the drag handle lifts the item (`startInteraction({kind:'drag', id, source:'keyboard'})`, so keyboard steps also work). The next click on the grid container at a point converts to `updateInteraction({type:'position', left: px − width/2, top: py − height/2})`, and the following click on the handle (or Enter) drops it. Escape or clicking outside the grid cancels.
- **Tap-to-place resize:** a click on a resize handle lifts in resize mode (`kind:'resize'`, `source:'pointer'`, that handle). The next click on the grid sets the handle's edge(s) to the clicked cell with `updateInteraction({type:'cells', …})`, computed from the clicked cell relative to the origin. A click on the handle again commits.
- Announcements are the same as for the keyboard.
- Whole-item drag mode (`handle: false`) has no tap target, so conformance with 2.5.7 requires a drag handle. The registry `widget-card` always includes one.

### 18.4 Live-region message templates (English defaults, overridable)

```ts
export interface AnnouncementContext {
  label: string;
  col: number;          // 1-based LOGICAL column (x + 1); column 1 = inline-start edge
  row: number;          // 1-based (y + 1)
  w: number; h: number;
  displaced: number;    // other items moved by this operation
  direction?: 'up' | 'down' | 'left' | 'right';   // VISUAL direction of the attempted step
  op?: 'move' | 'resize';
}
export interface Announcements {
  instructions: string;
  lifted(c: AnnouncementContext): string;
  moved(c: AnnouncementContext): string;
  resized(c: AnnouncementContext): string;
  dropped(c: AnnouncementContext): string;
  cancelled(c: AnnouncementContext): string;
  blocked(c: AnnouncementContext): string;
  locked(c: AnnouncementContext): string;
  added(c: AnnouncementContext): string;
  removed(c: AnnouncementContext): string;
}
```

| Key | Default template | Example |
|---|---|---|
| `instructions` | `Press Space or Enter to pick up. While picked up, use the arrow keys to move, Shift plus arrow keys to resize, Enter to drop, Escape to cancel.` | — |
| `lifted` | `Picked up {label}. Column {col}, row {row}, {w} by {h}.` | Picked up Sales. Column 3, row 2, 4 by 2. |
| `moved` | `{label}, column {col}, row {row}, {w} by {h}.` | Sales, column 3, row 2, 4 by 2. |
| `resized` | `{label} resized to {w} by {h}, column {col}, row {row}.` | Sales resized to 5 by 2, column 3, row 2. |
| `dropped` | `Dropped {label} at column {col}, row {row}, {w} by {h}.` + (`displaced > 0` ? ` {displaced} other widget(s) moved.` : '') | Dropped Sales at column 3, row 2, 4 by 2. 2 other widgets moved. |
| `cancelled` | `Cancelled. {label} returned to column {col}, row {row}.` | — |
| `blocked` | op move: `{label} cannot move {direction}.` · op resize: `{label} cannot be resized further.` | Sales cannot move left. |
| `locked` | `{label} is locked and cannot be moved.` | — |
| `added` | `Added {label} at column {col}, row {row}, {w} by {h}.` | — |
| `removed` | `Removed {label}.` | — |

MASTER_PROMPT §3.5's example "Widget Sales, column 3, row 2, 4 by 2" is produced by `moved` when `label = "Widget Sales"`. The default label for an item without one is `Widget {id}`, and adapters warn in development. Pluralization: `1 other widget moved` / `n other widgets moved`.

When adapters announce:
- keyboard: lift → `lifted`; each step with `changed` → `moved` (op move) / `resized` (op resize); `blocked` → `blocked`; commit → `dropped`; cancel or interruption → `cancelled`.
- pointer: commit → `dropped`; cancel → `cancelled`. Nothing per frame.
- toolbox: keyboard or pointer add → `added`. Removal through registry UI → `removed`.
- An identical consecutive message is still re-announced (adapters toggle a trailing zero-width space so the DOM text changes).

### 18.5 Focus management

- A keyboard lift cancels and announces the return to origin when focus leaves the exact target that started it, including when focus moves to a control inside the same widget. After commit, the adapter re-renders in reading order and **restores focus** to the same item's keyboard target (`focus({ preventScroll: true })`, then `scrollIntoView({ block: 'nearest' })`).
- A tap-to-place move restores focus to the move handle after a destination click so Enter can commit.
- After a pointer drag, focus is not moved.
- If the focused item is removed, focus moves to the first eligible keyboard target after it in reading order, then searches backward, then falls back to the grid container (`tabindex="-1"`, programmatic focus only).
- After a toolbox add (keyboard), focus moves to the new item's keyboard target.
- Focus indicator: `:focus-visible` outline ≥ 2 px with ≥ 3:1 contrast against adjacent colours (WCAG 2.4.7 / 2.4.11 / 2.4.13), via `--grid-focus-ring`. The lifted state is also shown visually (`data-lifted`), not by colour alone.
- Target size: drag handles and resize-handle hit areas are ≥ 24 × 24 CSS px (WCAG 2.5.8), even if the visible glyph is smaller.

### 18.6 Shared helpers (grid-core)

```ts
export type KeyboardCommand =
  | { type: 'lift' }
  | { type: 'drop' }
  | { type: 'cancel' }
  | { type: 'step'; op: 'move' | 'resize'; dx: -1 | 0 | 1; dy: -1 | 0 | 1; direction: 'up' | 'down' | 'left' | 'right' };
```

`resolveKeyboardCommand(e, {lifted, dir})` implements §18.1 exactly, including RTL mirroring, and returns `null` for keys the grid doesn't handle. `DEFAULT_ANNOUNCEMENTS` implements §18.4. Both adapters MUST use these so the behaviour and wording are identical.

### 18.7 Motion

- Only `transform` is animated (`transition: transform var(--grid-transition-duration) var(--grid-transition-easing)`). Width and height changes snap.
- `@media (prefers-reduced-motion: reduce)` sets `--grid-transition-duration: 0ms` (in `grid-theme` and `styles.css`). The moving element never animates; it tracks the pointer 1:1.
- No animation is required to understand state: the placeholder, lifted styling and announcements carry the meaning.

---

## 19. Changes from MASTER_PROMPT sketch (§3.2)

| # | Sketch | Final | Rationale |
|---|---|---|---|
| 1 | `interface GridItem` | `interface LayoutItem` | Avoids a name clash with the `<GridItem>` component / `NoirGridItem` that users import next to it |
| 2 | `GridOptions` fields partly optional | All fields required in `GridOptions`; inputs take `Partial<GridOptions>` | `getOptions()` always returns the full resolved set; defaults live in one place (`DEFAULT_OPTIONS`) |
| 3 | `maxRows?: number` | `maxRows: number`, default `Infinity` | Simpler math, no `undefined` checks |
| 4 | `preventCollision?: boolean` | `preventCollision: boolean`, default `false` | Same as #2 |
| 5 | `breakpoints?: Breakpoint[]` | `breakpoints: Breakpoint[] \| null` + `initialBreakpoint` | Explicit "single breakpoint" state; deterministic SSR breakpoint |
| 6 | — | New options `draggable`, `resizable`, `resizeHandles`, `historyLimit` | Global gates, handle config and history bound were needed by adapters and the playground |
| 7 | `gap: [number, number]` | `readonly [x, y]` | Immutability |
| 8 | `addItem(Omit<…> & Partial<Pick<…,'x'\|'y'>>)` | `addItem(LayoutItemInput)` (same shape, named) | Reused by drop and adapters |
| 9 | `removeItem/moveItem/resizeItem(): void` | Return `boolean` | Callers need to know whether an invalid target was rejected |
| 10 | — | `updateItem`, `setLayout`, `getItem`, `getLayouts`, `getPreviewLayout`, `getSnapshot`, `getInteraction`, `getBreakpoint`, `getCols`, `getMetrics`, `getContainerHeight`, `getIssues`, `clearHistory` | Controlled adapters need `setLayout`; `useSyncExternalStore`/signals need one immutable snapshot; preview vs committed must be distinguishable |
| 11 | `startInteraction(e): void` with `{id, kind, handle}` | `StartInteraction` union incl. `kind:'drop'` and `source`; returns `boolean` | External drop needs a new item; keyboard vs pointer changes semantics; ineligible items return `false` instead of throwing |
| 12 | `updateInteraction({dxCells,dyCells} \| {pxX,pxY})` | Tagged union `pointer` / `position` / `cells` / `step` / `outside`; returns `UpdateResult` | Tagged unions are unambiguous; drop needs absolute positions and `outside`; keyboard needs relative steps with static skipping and a `blocked` signal |
| 13 | `endInteraction(commit?): void` | Returns `EndResult` | Adapters need `committed`/`changed`/final item for announcements and `onDrop` |
| 14 | `toPixels(i: GridItem)` | `toPixels(Pick<…,'x'\|'y'\|'w'\|'h'>)` returning a **visual** `left` | Usable for placeholder/drop previews; RTL handled in one place |
| 15 | `SerializedLayout { version, breakpoints: {[name]: GridItem[]} }` | `{ version: 1, layouts: {[name]: { cols, items }} }` | Key `layouts` avoids confusion with the `breakpoints` option; storing `cols` allows correct rescaling on restore |
| 16 | `undo(): void; redo(): void` | Return `boolean` | Lets UI know whether anything happened |
| 17 | Events "layoutChange, interactionStart/End, breakpointChange" | Full `GridEvent` union adding `interactionUpdate`, `metricsChange`, `optionsChange`, `historyChange`, `normalize` | Adapters need to react to previews, metrics and history state; normalization must be observable |
| 18 | `createGrid(options, items?)` | `createGrid(options?, layout?: Layout \| ResponsiveLayouts)` | Responsive initial layouts; options optional |
| 19 | — | `GridError` + `GridErrorCode`, pure helpers, a11y helpers, `DEFAULT_OPTIONS`, `DEFAULT_BREAKPOINTS`, `SERIALIZED_VERSION` | Error contract; SSR/server utilities; identical a11y wording across adapters |
| 20 | React `useGrid(options, items)` | `useGrid({ options, layout, …callbacks })` | Named props allow callbacks and future options without positional churn |
| 21 | React `useGridItem(id)` → `{ style, dragHandleProps, resizeHandleProps, isDragging }` | Adds `rootProps`, `getResizeHandleProps(handle)` (8 handles), `isResizing`, `isLifted`, `isStatic`, `isDisplaced`, `item`; optional `{handle, label}` | Multiple handles; keyboard target; a11y label |
| 22 | Angular `<noir-grid [options] [(items)]>`, `<noir-grid-item [id]>`, `noirDragHandle`, `noirResizeHandle` | Kept, plus `[(layouts)]`, directive primitives `[noirGrid]`/`[noirGridItem]` usable as `hostDirectives`, `[noirDropSource]`, output `itemDropped` | Registry Angular components compose the primitives via `hostDirectives` (REGISTRY.md §4); responsive two-way binding; `drop` would clash with the DOM event |

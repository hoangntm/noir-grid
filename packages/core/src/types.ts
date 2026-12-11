/** Resize handle, named by VISUAL compass direction (matches CSS cursor names). */
export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** The axis on which items settle and compact. */
export type CompactType = 'vertical' | 'horizontal' | 'none';

/** Inline direction used to translate logical cells into visual coordinates. */
export type Direction = 'ltr' | 'rtl';

/** An item in a grid layout, expressed in logical cells. */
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
export type LayoutItemInput = Omit<LayoutItem, 'x' | 'y'> & {
  readonly x?: number;
  readonly y?: number;
};

/** Patch for updateItem. `id` cannot change. `undefined` values mean "unset" for optional fields. */
export type LayoutItemPatch = Partial<Omit<LayoutItem, 'id'>>;

/** A named container-width range and its column count. */
export interface Breakpoint {
  /** Unique, non-empty. */
  readonly name: string;
  /** Inclusive lower bound of the CONTAINER content width in CSS px. Finite, >= 0, unique. */
  readonly minWidth: number;
  /** Integer >= 1. */
  readonly cols: number;
}

/** An item's visual bounding rectangle in CSS pixels. */
export interface PixelRect {
  /** VISUAL left edge relative to the container's content box, CSS px (not rounded). */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Current grid sizing and direction in CSS pixels. */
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

/** Configuration for geometry, interactions and history. */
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

/** The operation being previewed. */
export type InteractionKind = 'drag' | 'resize' | 'drop';
/** The input modality that started an interaction. */
export type InteractionSource = 'pointer' | 'keyboard';

/** Request to begin a new drag, resize or external drop. */
export type StartInteraction =
  | {
      readonly kind: 'drag';
      readonly id: string;
      readonly source?: InteractionSource;
    }
  | {
      readonly kind: 'resize';
      readonly id: string;
      readonly handle?: ResizeHandle;
      readonly source?: InteractionSource;
    }
  | {
      readonly kind: 'drop';
      readonly item: LayoutItemInput;
      readonly source?: InteractionSource;
    };

/** Input for the active interaction. */
export type InteractionUpdate =
  /** Cumulative VISUAL pointer delta (CSS px) since the interaction started, in container coordinates. */
  | { readonly type: 'pointer'; readonly dx: number; readonly dy: number }
  /** VISUAL position (CSS px) of the moving item's top-left corner relative to the container. drag + drop only. */
  | { readonly type: 'position'; readonly left: number; readonly top: number }
  /** Cumulative LOGICAL cell delta since start. drag: moves origin; resize: applied to the handle's edges. */
  | { readonly type: 'cells'; readonly dx: number; readonly dy: number }
  /** One LOGICAL step from the CURRENT placeholder. keyboard source only. op defaults to 'move'. */
  | {
      readonly type: 'step';
      readonly dx: -1 | 0 | 1;
      readonly dy: -1 | 0 | 1;
      readonly op?: 'move' | 'resize';
    }
  /** drop only: the pointer left the grid; placeholder is removed. */
  | { readonly type: 'outside' };

/** Current interaction, including its last valid placement and floating rectangle. */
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

/** Result of an interaction input. */
export interface UpdateResult {
  /** Placeholder or preview changed. */
  readonly changed: boolean;
  readonly blocked: boolean;
  readonly interaction: InteractionSnapshot | null;
}

/** Result of completing or cancelling an interaction. */
export interface EndResult {
  /** True if endInteraction(true) was called and a valid placeholder existed. */
  readonly committed: boolean;
  /** True if the committed layout differs from the layout before the interaction. */
  readonly changed: boolean;
  /** Final item (drag/resize/drop) when committed; null otherwise. */
  readonly item: LayoutItem | null;
}

/** The immutable state observed by a grid renderer. */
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

/** An item in a persisted layout. */
export interface SerializedItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  static?: boolean;
  draggable?: boolean;
  resizable?: boolean;
  resizeHandles?: ResizeHandle[];
  data?: unknown;
}
/** Version 1 persistence format with authored layouts by breakpoint. */
export interface SerializedLayoutV1 {
  version: 1;
  layouts: Record<string, { cols: number; items: SerializedItem[] }>;
}
/** The current persistence format. */
export type SerializedLayout = SerializedLayoutV1;

/** The operation responsible for a layout change. */
export type ChangeReason =
  | 'add'
  | 'remove'
  | 'move'
  | 'resize'
  | 'update'
  | 'drop'
  | 'setLayout'
  | 'restore'
  | 'undo'
  | 'redo'
  | 'options'
  | 'breakpoint';

/** Stable code for a correction made to input data. */
export type NormalizeIssueCode =
  | 'ROUNDED'
  | 'CLAMPED_POSITION'
  | 'CLAMPED_SIZE'
  | 'WIDER_THAN_COLS'
  | 'CONSTRAINT_CONFLICT'
  | 'OVERLAP_RESOLVED'
  | 'STATIC_OVERLAP'
  | 'MAX_ROWS_EXCEEDED'
  | 'UNKNOWN_BREAKPOINT'
  | 'COLS_MISMATCH'
  | 'MISSING_ITEM_FILLED';

/** A correction made while accepting input data. */
export interface NormalizeIssue {
  readonly code: NormalizeIssueCode;
  readonly id?: string;
  readonly breakpoint?: string;
  readonly message: string;
}

/** A synchronous notification emitted by the grid engine. */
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
  | {
      readonly type: 'breakpointChange';
      readonly breakpoint: string;
      readonly previous: string;
      readonly cols: number;
    }
  | { readonly type: 'metricsChange'; readonly metrics: GridMetrics }
  | {
      readonly type: 'optionsChange';
      readonly options: Readonly<GridOptions>;
      readonly previous: Readonly<GridOptions>;
    }
  | {
      readonly type: 'interactionStart';
      readonly interaction: InteractionSnapshot;
    }
  | {
      readonly type: 'interactionUpdate';
      readonly interaction: InteractionSnapshot;
    }
  | {
      readonly type: 'interactionEnd';
      readonly interaction: InteractionSnapshot;
      readonly committed: boolean;
      /** 'commit' = endInteraction(true); 'cancel' = endInteraction(false); 'interrupted' = cancelled by another call (§8.7). */
      readonly reason: 'commit' | 'cancel' | 'interrupted';
    }
  | {
      readonly type: 'historyChange';
      readonly canUndo: boolean;
      readonly canRedo: boolean;
    }
  | { readonly type: 'normalize'; readonly issues: readonly NormalizeIssue[] };

/** The discriminant of a grid event. */
export type GridEventType = GridEvent['type'];

/** Stable code for a grid error. */
export type GridErrorCode =
  | 'INVALID_OPTIONS'
  | 'INVALID_ITEM'
  | 'INVALID_ARGUMENT'
  | 'DUPLICATE_ID'
  | 'UNKNOWN_ID'
  | 'NO_SPACE'
  | 'INTERACTION_ACTIVE'
  | 'INVALID_SERIALIZED'
  | 'UNSUPPORTED_VERSION'
  | 'DESTROYED';

/** A synchronous, DOM-independent grid engine. */
export interface GridEngine {
  // ---- read (never throw except DESTROYED) ----
  /** Read the current snapshot. */
  getSnapshot(): GridSnapshot;
  /** Read the committed layout. */
  getLayout(): Layout;
  /** Read the layout to render. */
  getPreviewLayout(): Layout;
  /** AUTHORED layouts only (derived breakpoints are absent), keys in breakpoint order (largest minWidth first). */
  getLayouts(): ResponsiveLayouts;
  /** Find an item in the committed, active layout. */
  getItem(id: string): LayoutItem | undefined;
  /** Read the current options. */
  getOptions(): Readonly<GridOptions>;
  /** Read the active breakpoint name. */
  getBreakpoint(): string;
  /** Read the active column count. */
  getCols(): number;
  /** Read current cell metrics. */
  getMetrics(): GridMetrics;
  /** Read the preview height in CSS pixels. */
  getContainerHeight(): number;
  /** Read the active interaction's last valid target. */
  getPlaceholder(): LayoutItem | null;
  /** Read the active interaction. */
  getInteraction(): InteractionSnapshot | null;
  /** Issues from the most recent normalizing call (createGrid, setLayout, restore, setOptions, addItem, updateItem). */
  getIssues(): readonly NormalizeIssue[];
  /** Pixel rect for any cell rect using current metrics (§5.3). Pure. */
  toPixels(rect: Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>): PixelRect;

  // ---- configuration ----
  /** Merge options into the current configuration. */
  setOptions(patch: Partial<GridOptions>): void;
  /** Set the container content width in CSS pixels. */
  setContainerWidth(px: number): void;
  /** Replace the active layout or the entire authored layout map. */
  setLayout(
    layout: Layout | ResponsiveLayouts,
    opts?: { readonly history?: boolean },
  ): void;
  /** Insert an item, finding a free position for omitted coordinates. */
  addItem(item: LayoutItemInput): LayoutItem;
  /** Remove an item from every authored layout. */
  removeItem(id: string): boolean;
  /** Move an item in logical cells. */
  moveItem(id: string, x: number, y: number): boolean;
  /** Resize an item with its top and inline-start edges anchored. */
  resizeItem(id: string, w: number, h: number): boolean;
  /** Update an item's geometry or metadata. */
  updateItem(id: string, patch: LayoutItemPatch): boolean;
  /** Start a drag, resize or external drop. */
  startInteraction(e: StartInteraction): boolean;
  /** Apply input to the current interaction preview. */
  updateInteraction(u: InteractionUpdate): UpdateResult;
  /** Commit or cancel the active interaction. */
  endInteraction(commit?: boolean): EndResult;

  // ---- persistence (§10) ----
  /** Return the authored layouts in the versioned persistence format. */
  serialize(opts?: { readonly includeData?: boolean }): SerializedLayout;
  /** Validate and replace authored layouts with a persisted layout. */
  restore(input: unknown): void;
  /** Restore the previous committed authored layouts. */
  undo(): boolean;
  /** Reapply an undone layout change. */
  redo(): boolean;
  /** Report whether an undo entry is available. */
  canUndo(): boolean;
  /** Report whether a redo entry is available. */
  canRedo(): boolean;
  /** Remove all undo and redo entries. */
  clearHistory(): void;
  /** Subscribe to grid events and return an idempotent unsubscribe function. */
  subscribe(listener: (event: GridEvent) => void): () => void;
  /** Cancel the interaction and release grid listeners. */
  destroy(): void;
}

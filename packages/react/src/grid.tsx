'use client';

import {
  announcementContext,
  createGrid,
  DEFAULT_ANNOUNCEMENTS,
  type AnnouncementContext,
  type Announcements,
  type ChangeReason,
  type GridEngine,
  type GridOptions,
  type GridSnapshot,
  type InteractionSnapshot,
  type Layout,
  type LayoutItem,
  type ResponsiveLayouts,
  type UpdateResult,
} from '@noir-ui/grid-core';
import * as React from 'react';
import {
  createContext,
  forwardRef,
  useContext,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefCallback,
} from 'react';
import {
  afterRemoval,
  findItem,
  focusItem,
  hasModifiers,
  hidden,
  mergeProps,
  place,
  position,
} from './dom.js';

export const DEFAULT_DRAG_CANCEL =
  'input, textarea, select, option, button:not([data-grid-drag-handle]), a[href], [contenteditable=""], [contenteditable="true"], [data-grid-no-drag]';

export interface UseGridProps {
  options?: Partial<GridOptions>;
  layout?: Layout | ResponsiveLayouts;
  onLayoutChange?: (layout: Layout, detail: LayoutChangeDetail) => void;
  onBreakpointChange?: (breakpoint: string, cols: number) => void;
  onInteractionStart?: (interaction: InteractionSnapshot) => void;
  onInteractionEnd?: (
    interaction: InteractionSnapshot,
    committed: boolean,
  ) => void;
  onDrop?: (item: LayoutItem) => void;
  announcements?: Partial<Announcements>;
  dragCancel?: string;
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
  snapshot: GridSnapshot;
  layout: Layout;
  preview: Layout;
  breakpoint: string;
  cols: number;
  interaction: InteractionSnapshot | null;
  canUndo: boolean;
  canRedo: boolean;
  undo(): boolean;
  redo(): boolean;
  containerRef: RefCallback<HTMLElement>;
  getContainerProps<P extends HTMLAttributes<HTMLElement>>(
    props?: P,
  ): P & { ref: RefCallback<HTMLElement> };
  announce(message: string): void;
  ids: { liveRegion: string; instructions: string };
}

export interface Runtime {
  container_: HTMLElement | null;
  props_: UseGridProps;
  layoutProp_?: Layout | ResponsiveLayouts;
  emitted_?: Layout | ResponsiveLayouts;
  stop_?: () => void;
  tap_?: HTMLElement;
  keyboardResize_?: boolean;
  focus_?: string;
  drop_?: { label: string; source: unknown };
  announce(message: string): void;
}

type GridState = UseGridReturn & { runtime_: Runtime; instructions_: string };
const Context = createContext<GridState | null>(null);

export function useGridContext(): UseGridReturn {
  return useGridState();
}

export function useGridState() {
  const grid = useContext(Context);
  if (!grid) throw new Error('useGridItem must be used inside <Grid>');
  return grid;
}

export function getRuntime(grid: UseGridReturn) {
  return (grid as GridState).runtime_;
}

export function speak(
  runtime: Runtime,
  kind: Exclude<keyof Announcements, 'instructions'>,
  item: LayoutItem,
  extra?: Partial<AnnouncementContext>,
) {
  const label =
    extra?.label ??
    (runtime.container_ &&
      findItem(runtime.container_, item.id)?.getAttribute('aria-label')) ??
    `Widget ${item.id}`;
  const format =
    runtime.props_.announcements?.[kind] ?? DEFAULT_ANNOUNCEMENTS[kind];
  runtime.announce(format(announcementContext(item, label, extra)));
}

export function speakUpdate(
  runtime: Runtime,
  result: UpdateResult,
  item: LayoutItem,
  op: 'move' | 'resize',
  direction?: AnnouncementContext['direction'],
) {
  if (result.blocked || result.changed) {
    speak(
      runtime,
      result.blocked ? 'blocked' : op === 'resize' ? 'resized' : 'moved',
      result.interaction?.placeholder ?? item,
      { op, direction },
    );
  }
}

function clickGrid(
  runtime: Runtime,
  engine: GridEngine,
  event: MouseEvent<HTMLElement>,
) {
  const interaction = engine.getInteraction();
  if (!runtime.tap_ || !interaction?.placeholder || hasModifiers(event)) return;
  const { origin, placeholder, handle } = interaction;
  const { left, top } = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - left;
  const y = event.clientY - top;
  if (handle) {
    const { dir, containerWidth, colWidth, gapX, gapY, rowHeight } =
      engine.getMetrics();
    const rtl = dir === 'rtl';
    const item = origin!;
    const column = Math.floor(
      (rtl ? containerWidth - x : x) / (colWidth + gapX || 1),
    );
    const row = Math.floor(y / (rowHeight + gapY));
    const dx =
      column - item.x + (handle.includes(rtl ? 'w' : 'e') ? 1 - item.w : 0);
    const dy = row - item.y + (handle.includes('s') ? 1 - item.h : 0);
    speakUpdate(
      runtime,
      engine.updateInteraction({ type: 'cells', dx, dy }),
      placeholder,
      'resize',
    );
    return;
  }
  const previous = engine.toPixels(placeholder);
  const dx = x - previous.left - previous.width / 2;
  const dy = y - previous.top - previous.height / 2;
  const visual =
    Math.abs(dx) > Math.abs(dy)
      ? dx < 0
        ? 'left'
        : 'right'
      : dy < 0
        ? 'up'
        : 'down';
  const result = engine.updateInteraction({
    type: 'position',
    left: previous.left + dx,
    top: previous.top + dy,
  });
  speakUpdate(runtime, result, placeholder, 'move', visual);
  runtime.tap_?.focus({ preventScroll: true });
}

export function useGrid(props: UseGridProps = {}): UseGridReturn {
  const [engine] = useState(
    () => props.engine ?? createGrid(props.options, props.layout),
  );
  const [initial] = useState(engine.getSnapshot);
  const snapshot = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    () => initial,
  );
  const id = useId();
  const ids = {
    liveRegion: `${id}-status`,
    instructions: `${id}-instructions`,
  };
  const [runtime] = useState<Runtime>(() => ({
    props_: props,
    container_: null,
    layoutProp_: props.engine ? undefined : props.layout,
    announce(message) {
      const node = runtime.container_?.ownerDocument.getElementById(
        ids.liveRegion,
      );
      if (node)
        node.textContent =
          node.textContent === message ? `${message}\u200b` : message;
    },
  }));

  useLayoutEffect(() => {
    runtime.props_ = props;
  });

  useLayoutEffect(
    () =>
      engine.subscribe((event) => {
        const { props_: current } = runtime;
        switch (event.type) {
          case 'layoutChange': {
            if (runtime.container_ && event.removedIds.length) {
              runtime.focus_ =
                afterRemoval(runtime.container_, event.removedIds) ??
                runtime.focus_;
            }
            runtime.emitted_ = engine.getOptions().breakpoints
              ? event.layouts
              : event.layout;
            current.onLayoutChange?.(event.layout, event);
            break;
          }
          case 'breakpointChange':
            current.onBreakpointChange?.(event.breakpoint, event.cols);
            break;
          case 'interactionStart': {
            const { interaction } = event;
            runtime.keyboardResize_ = false;
            if (
              interaction.origin &&
              (interaction.source === 'keyboard' || runtime.tap_)
            ) {
              speak(runtime, 'lifted', interaction.origin);
            }
            current.onInteractionStart?.(interaction);
            break;
          }
          case 'interactionEnd': {
            const { interaction, committed } = event;
            const { id, source, kind, origin, placeholder, displacedIds } =
              interaction;
            const restoreFocus = source === 'keyboard' || !!runtime.tap_;
            runtime.stop_?.();
            runtime.stop_ = runtime.tap_ = undefined;
            if (committed && placeholder) {
              const drop = kind === 'drop';
              speak(
                runtime,
                drop ? 'added' : 'dropped',
                placeholder,
                drop ? runtime.drop_ : { displaced: displacedIds.length },
              );
              if (drop) current.onDrop?.(placeholder);
              else if (restoreFocus) runtime.focus_ = id;
            } else if (origin) {
              speak(runtime, 'cancelled', origin);
            }
            runtime.drop_ = undefined;
            current.onInteractionEnd?.(interaction, committed);
            break;
          }
        }
      }),
    [engine, runtime],
  );

  useLayoutEffect(() => {
    const node = runtime.container_;
    const dir =
      props.options?.dir ??
      (node &&
        node.ownerDocument.defaultView!.getComputedStyle(node).direction);
    engine.setOptions({ ...props.options, dir: dir === 'rtl' ? 'rtl' : 'ltr' });
    const { layout } = props;
    if (layout === runtime.layoutProp_) return;
    runtime.layoutProp_ = layout;
    if (layout && layout !== runtime.emitted_) engine.setLayout(layout);
  }, [engine, props.options, props.layout, runtime]);

  useLayoutEffect(() => {
    if (runtime.container_ && runtime.focus_ !== undefined) {
      focusItem(runtime.container_, runtime.focus_);
      runtime.focus_ = undefined;
    }
  });

  const containerRef: RefCallback<HTMLElement> = useMemo(
    () => (node: HTMLElement | null) => {
      if (!node) return;
      runtime.container_ = node;
      const view = node.ownerDocument.defaultView!;
      const Observer = view.ResizeObserver;
      let frame = 0;
      const observer =
        Observer &&
        new Observer(([entry]) => {
          const width = entry?.contentRect.width;
          if (width) {
            engine.setContainerWidth(width);
            if (!frame)
              frame = view.requestAnimationFrame(() => {
                node.dataset.gridAnimated = 'true';
              });
          }
        });
      observer?.observe(node);
      const listeners = new AbortController();
      const doc = node.ownerDocument;
      const options = { signal: listeners.signal, capture: true };
      doc.addEventListener(
        'click',
        (event) => {
          if (runtime.tap_ && !node.contains(event.target as Node))
            engine.endInteraction(false);
        },
        options,
      );
      doc.addEventListener(
        'keydown',
        (event) => {
          if (runtime.tap_ && event.key === 'Escape' && !hasModifiers(event)) {
            event.preventDefault();
            engine.endInteraction(false);
          }
        },
        options,
      );
      return () => {
        observer?.disconnect();
        view.cancelAnimationFrame(frame);
        delete node.dataset.gridAnimated;
        listeners.abort();
        if (runtime.stop_ || runtime.tap_) engine.endInteraction(false);
        runtime.stop_?.();
        runtime.stop_ = runtime.tap_ = undefined;
        runtime.container_ = null;
      };
    },
    [engine, runtime],
  );

  function getContainerProps<P extends HTMLAttributes<HTMLElement>>(user?: P) {
    const { metrics, cols, containerHeight, interaction, breakpoint } =
      snapshot;
    return {
      ...mergeProps(
        {
          role: 'region',
          'aria-roledescription': 'dashboard grid',
          tabIndex: -1,
          onClick: (event) => clickGrid(runtime, engine, event),
          className: 'noir-grid',
          style: {
            position: 'relative',
            height: containerHeight,
            '--grid-cols': cols,
            '--grid-row-height': `${metrics.rowHeight}px`,
            '--grid-gap-x': `${metrics.gapX}px`,
            '--grid-gap-y': `${metrics.gapY}px`,
          } as CSSProperties,
        } as P,
        user,
      ),
      dir: props.options?.dir ?? user?.dir,
      ref: containerRef,
      'data-grid': '',
      'data-grid-measured': String(metrics.measured),
      'data-grid-interacting': String(!!interaction),
      'data-grid-blocked': String(!!interaction?.blocked),
      'data-grid-breakpoint': breakpoint,
    };
  }
  const result: GridState = {
    ...snapshot,
    snapshot,
    engine,
    runtime_: runtime,
    ids,
    getContainerProps,
    containerRef,
    instructions_:
      props.announcements?.instructions ?? DEFAULT_ANNOUNCEMENTS.instructions,
    announce: runtime.announce,
    undo: engine.undo,
    redo: engine.redo,
  };
  return result;
}

export interface GridProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onDrop'>, UseGridProps {
  grid?: UseGridReturn;
  label?: string;
  placeholder?: ReactNode | false;
}

type ViewProps = Omit<HTMLAttributes<HTMLDivElement>, 'onDrop'> & {
  grid: UseGridReturn;
  label?: string;
  placeholder?: ReactNode | false;
  innerRef_: Ref<HTMLDivElement>;
};

function GridView({
  grid,
  innerRef_,
  label,
  placeholder,
  children,
  ...attributes
}: ViewProps) {
  useImperativeHandle(
    innerRef_,
    () => getRuntime(grid).container_ as HTMLDivElement,
    [grid.containerRef],
  );
  if (
    process.env.NODE_ENV !== 'production' &&
    !(label || attributes['aria-label'] || attributes['aria-labelledby'])
  )
    console.warn('Grid needs a label or aria-labelledby.');
  return (
    <Context.Provider value={grid as GridState}>
      <div {...grid.getContainerProps({ 'aria-label': label, ...attributes })}>
        {children}
        {grid.interaction?.placeholder && (placeholder ?? <GridPlaceholder />)}
        <div
          id={grid.ids.liveRegion}
          role="status"
          aria-live="assertive"
          aria-atomic="true"
          style={hidden}
        />
        <div id={grid.ids.instructions} style={hidden}>
          {(grid as GridState).instructions_}
        </div>
      </div>
    </Context.Provider>
  );
}

function OwnedGrid({
  config_,
  ...props
}: Omit<ViewProps, 'grid'> & { config_: UseGridProps }) {
  const grid = useGrid(config_);
  return <GridView {...props} grid={grid} />;
}

export const Grid = forwardRef<HTMLDivElement, GridProps>(
  function Grid(props, ref) {
    const { grid, ...attributes } = props;
    for (const key of configKeys) delete attributes[key];
    return grid ? (
      <GridView {...attributes} grid={grid} innerRef_={ref} />
    ) : (
      <OwnedGrid {...attributes} innerRef_={ref} config_={props} />
    );
  },
);

const configKeys = [
  'options',
  'layout',
  'onLayoutChange',
  'onBreakpointChange',
  'onInteractionStart',
  'onInteractionEnd',
  'onDrop',
  'announcements',
  'dragCancel',
  'engine',
] as const satisfies readonly (keyof UseGridProps)[];

export const GridPlaceholder = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(function GridPlaceholder({ children, ...props }, ref) {
  const { engine, snapshot, interaction, runtime_: runtime } = useGridState();
  const target = interaction?.placeholder;
  if (!target) return null;
  const resizing = interaction.kind === 'resize' || runtime.keyboardResize_;
  return (
    <div
      {...mergeProps(
        {
          className: 'noir-grid-placeholder',
          style: { ...place(engine, snapshot, target), pointerEvents: 'none' },
        },
        props,
      )}
      ref={ref}
      aria-hidden="true"
      data-grid-placeholder=""
      data-grid-position={position(target)}
      data-blocked={String(interaction.blocked)}
    >
      {children}
      {resizing && (
        <span
          data-grid-dimensions=""
          aria-hidden="true"
        >{`w:${target.w} h:${target.h}`}</span>
      )}
    </div>
  );
});

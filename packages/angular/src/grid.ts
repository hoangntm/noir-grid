import {
  APP_ID,
  DestroyRef,
  Directive,
  ElementRef,
  InjectionToken,
  Injector,
  NgZone,
  afterEveryRender,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  isDevMode,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { Signal } from '@angular/core';
import {
  DEFAULT_ANNOUNCEMENTS,
  announcementContext,
  createGrid,
} from '@noir-ui/grid-core';
import type {
  AnnouncementContext,
  Announcements,
  ChangeReason,
  Direction,
  GridEngine,
  GridEvent,
  GridOptions,
  GridSnapshot,
  InteractionSnapshot,
  Layout,
  LayoutItem,
  LayoutItemInput,
  PixelRect,
  ResponsiveLayouts,
  StartInteraction,
} from '@noir-ui/grid-core';
import { isPrimaryPress, trackPointer } from './pointer';

export const DEFAULT_DRAG_CANCEL =
  'input, textarea, select, option, button:not([data-grid-drag-handle]), a[href], [contenteditable=""], [contenteditable="true"], [data-grid-no-drag]';

export interface LayoutChangeEvent {
  layout: Layout;
  layouts: ResponsiveLayouts;
  breakpoint: string;
  reason: ChangeReason;
  changedIds: readonly string[];
  fromInteraction: boolean;
}

interface ItemControl {
  name(): string;
  element: HTMLElement;
  keyboardTarget(): HTMLElement;
}

interface DropFeedback {
  label(): string | undefined;
  rect(value: PixelRect | null): void;
  dropped(item: LayoutItem): void;
}

type TapMode = 'move' | 'resize';
type LayoutEvent = Extract<GridEvent, { type: 'layoutChange' }>;

const gridIds = new InjectionToken<() => string>('noir-grid ids', {
  providedIn: 'root',
  factory: () => {
    const appId = inject(APP_ID);
    let next = 0;
    return () => `${appId}-noir-grid-${next++}`;
  },
});

const DOCUMENT_POSITION_FOLLOWING = 4;

@Directive({
  selector: '[noirGrid]',
  exportAs: 'noirGrid',
  standalone: true,
  host: {
    class: 'noir-grid',
    role: 'region',
    'aria-roledescription': 'dashboard grid',
    tabindex: '-1',
    '[attr.aria-label]': 'label()',
    '[attr.data-grid]': '""',
    '[attr.data-grid-breakpoint]': 'breakpoint()',
    '[attr.data-grid-measured]': 'metrics().measured',
    '[attr.data-grid-interacting]': '!!interaction()',
    '[attr.data-grid-blocked]': 'interaction()?.blocked ?? false',
    '[attr.data-grid-pointer-dragging]': 'pointerDragging()',
    '[attr.data-grid-transitions]': 'transitions()',
    '[style.display]': '"block"',
    '[style.position]': '"relative"',
    '[style.direction]': 'options().dir',
    '[style.height.px]': 'snapshot().containerHeight',
    '[style.--grid-cols]': 'cols()',
    '[style.--grid-row-height.px]': 'metrics().rowHeight',
    '[style.--grid-gap-x.px]': 'metrics().gapX',
    '[style.--grid-gap-y.px]': 'metrics().gapY',
  },
})
export class NoirGridDirective {
  readonly options = input<Partial<GridOptions>>({});
  readonly items = model<Layout>([]);
  readonly layouts = model<ResponsiveLayouts | undefined>(undefined);
  readonly label = input<string>();
  readonly announcements = input<Partial<Announcements>>({});
  readonly dragCancel = input(DEFAULT_DRAG_CANCEL);

  readonly layoutChange = output<LayoutChangeEvent>();
  readonly breakpointChange = output<{ breakpoint: string; cols: number }>();
  readonly interactionStart = output<InteractionSnapshot>();
  readonly interactionEnd = output<{
    interaction: InteractionSnapshot;
    committed: boolean;
  }>();
  readonly itemDropped = output<LayoutItem>();

  private readonly state = signal<GridSnapshot | null>(null);
  readonly snapshot: Signal<GridSnapshot> = computed(
    () => this.state() ?? this.engine.getSnapshot(),
  );
  readonly layout: Signal<Layout> = computed(() => this.snapshot().layout);
  readonly preview: Signal<Layout> = computed(() => this.snapshot().preview);
  readonly breakpoint: Signal<string> = computed(
    () => this.snapshot().breakpoint,
  );
  readonly cols: Signal<number> = computed(() => this.snapshot().cols);
  readonly interaction: Signal<InteractionSnapshot | null> = computed(
    () => this.snapshot().interaction,
  );
  readonly canUndo: Signal<boolean> = computed(() => this.snapshot().canUndo);
  readonly canRedo: Signal<boolean> = computed(() => this.snapshot().canRedo);

  /** @internal */
  readonly metrics = computed(() => this.snapshot().metrics);
  /** @internal */
  readonly transitions = signal(false);
  /** @internal */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** @internal */
  readonly instructionsId = `${inject(gridIds)()}-instructions`;
  /** @internal */
  readonly message = signal('');
  /** @internal */
  readonly tap = signal<TapMode | null>(null);
  /** @internal */
  keyboardLiftTarget?: HTMLElement;
  /** @internal */
  readonly previewItems = computed(
    () => new Map(this.preview().map((item) => [item.id, item])),
  );
  /** English defaults merged with the grid's announcement overrides. */
  readonly announcementTemplates: Signal<Readonly<Announcements>> = computed(
    () => ({
      ...DEFAULT_ANNOUNCEMENTS,
      ...this.announcements(),
    }),
  );

  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly controls = new Map<ItemControl, string>();
  private readonly controlVersion = signal(0);
  private readonly owners = computed(() => {
    this.controlVersion();
    const owners = new Map<string, ItemControl>();
    for (const [control, id] of this.controls) {
      const current = owners.get(id);
      if (
        !current ||
        control.element.compareDocumentPosition(current.element) &
          DOCUMENT_POSITION_FOLLOWING
      )
        owners.set(id, control);
    }
    return owners;
  });
  private instance?: GridEngine;
  private previousLayout: Layout = [];
  private lastOptions?: Partial<GridOptions>;
  private lastItems?: Layout;
  private lastLayouts?: ResponsiveLayouts;
  private responsive = false;
  private syncingInputs = false;
  private syncingEvent?: LayoutEvent;
  private mounted = false;
  private disposePointer?: () => void;
  private pressed?: HTMLElement;
  private suppressClick?: HTMLElement;
  private activeDrop?: DropFeedback;

  protected readonly pointerDragging = computed(() => {
    const active = this.interaction();
    return active?.source === 'pointer' && active.kind === 'drag';
  });

  get engine(): GridEngine {
    if (!this.instance) {
      const options = this.options();
      const items = this.items();
      const layouts = this.layouts();
      this.lastOptions = options;
      this.lastItems = items;
      this.lastLayouts = layouts;
      this.responsive = layouts !== undefined;
      const engine = createGrid(options, layouts ?? items);
      this.instance = engine;
      this.previousLayout = engine.getLayout();
      const unsubscribe = engine.subscribe((event) => this.onEvent(event));
      this.destroyRef.onDestroy(() => {
        unsubscribe();
        engine.destroy();
      });
    }
    return this.instance;
  }

  constructor() {
    effect(() => {
      const options = this.options();
      const items = this.items();
      const layouts = this.layouts();
      untracked(() => this.syncInputs(options, items, layouts));
    });
    afterNextRender({
      mixedReadWrite: () => this.zone.runOutsideAngular(() => this.mount()),
    });
    afterEveryRender({
      read: () => {
        const owners = this.owners();
        if (
          owners.size !== this.controls.size &&
          [...this.controls].some(
            ([control, id]) =>
              control.element.compareDocumentPosition(owners.get(id)!.element) &
              DOCUMENT_POSITION_FOLLOWING,
          )
        )
          this.controlVersion.update((version) => version + 1);
      },
    });
  }

  undo(): boolean {
    return this.engine.undo();
  }

  redo(): boolean {
    return this.engine.redo();
  }

  announce(message: string): void {
    this.message.update((previous) =>
      previous === message ? message + '\u200b' : message,
    );
  }

  /** @internal */
  bindItem(control: ItemControl, id: string): void {
    if (this.controls.get(control) === id) return;
    this.controls.set(control, id);
    this.controlVersion.update((version) => version + 1);
  }

  /** @internal */
  unbindItem(control: ItemControl): void {
    if (this.controls.delete(control))
      this.controlVersion.update((version) => version + 1);
  }

  /** @internal */
  ownsItem(control: ItemControl, id: string): boolean {
    return this.owners().get(id) === control;
  }

  /** @internal */
  speak(
    template: Exclude<keyof Announcements, 'instructions'>,
    item: LayoutItem,
    extra?: Partial<AnnouncementContext>,
  ): void {
    const label = this.control(item.id)?.name() ?? `Widget ${item.id}`;
    this.announce(
      this.announcementTemplates()[template](
        announcementContext(item, label, extra),
      ),
    );
  }

  /** @internal */
  listen(mount: (signal: AbortSignal) => void): void {
    const destroyRef = inject(DestroyRef);
    afterNextRender({
      write: () =>
        this.zone.runOutsideAngular(() => {
          const abort = new AbortController();
          destroyRef.onDestroy(() => abort.abort());
          mount(abort.signal);
        }),
    });
  }

  /** @internal */
  press(
    event: PointerEvent,
    target: HTMLElement,
    request: () => StartInteraction,
    wholeItem = false,
    drop?: DropFeedback,
  ): void {
    if (!isPrimaryPress(event) || this.pressed || this.engine.getInteraction())
      return;
    this.pressed = target;
    this.suppressClick = undefined;
    let source: LayoutItemInput | undefined;
    this.disposePointer = trackPointer(event, target, this.element, wholeItem, {
      start: () => {
        const operation = request();
        if (
          !this.engine.startInteraction(operation) ||
          !this.engine.getInteraction()
        )
          return false;
        if (operation.kind === 'drop') source = operation.item;
        this.activeDrop = drop;
        this.suppressClick = target;
        return true;
      },
      update: ({ x, y }, delta, bounds) => {
        if (source && drop) {
          const w = Math.min(this.engine.getCols(), Math.max(1, source.w));
          const { width, height } = this.engine.toPixels({
            x: 0,
            y: 0,
            w,
            h: Math.max(1, source.h),
          });
          const left = x - width / 2;
          const top = y - height / 2;
          drop.rect({ left, top, width, height });
          this.engine.updateInteraction(
            x >= bounds.left &&
              x <= bounds.right &&
              y >= bounds.top &&
              y <= bounds.bottom
              ? {
                  type: 'position',
                  left: left - bounds.left,
                  top: top - bounds.top,
                }
              : { type: 'outside' },
          );
        } else {
          this.engine.updateInteraction({
            type: 'pointer',
            dx: delta.x,
            dy: delta.y,
          });
        }
      },
      end: (commit, started) => {
        if (started && this.engine.getInteraction())
          this.engine.endInteraction(commit);
        this.clearPress();
      },
    });
  }

  /** @internal */
  addFromSource(item: LayoutItemInput, feedback: DropFeedback): void {
    if (this.engine.getInteraction()) return;
    const added = this.engine.addItem(item);
    this.reportDrop(added, feedback);
    this.restoreFocus(added.id);
  }

  private clearPress(): void {
    this.disposePointer?.();
    this.disposePointer = undefined;
    this.pressed = undefined;
    this.activeDrop?.rect(null);
    this.activeDrop = undefined;
  }

  private syncInputs(
    options: Partial<GridOptions>,
    items: Layout,
    layouts: ResponsiveLayouts | undefined,
  ): void {
    const engine = this.engine;
    const optionsChanged = options !== this.lastOptions;
    const detectDirection =
      this.mounted && !!this.lastOptions?.dir && !options.dir;
    const layoutsChanged = layouts !== this.lastLayouts;
    const itemsChanged = items !== this.lastItems;
    if (layoutsChanged) this.responsive = layouts !== undefined;
    this.lastOptions = options;
    this.lastItems = items;
    this.lastLayouts = layouts;
    this.syncingInputs = true;
    try {
      if (optionsChanged) engine.setOptions(options);
      if (detectDirection) {
        afterNextRender(
          { read: () => this.readDirection() },
          { injector: this.injector },
        );
      }
      if (this.responsive ? layoutsChanged : itemsChanged || layoutsChanged) {
        engine.setLayout(this.responsive && layouts ? layouts : items, {
          history: false,
        });
      }
    } finally {
      this.syncingInputs = false;
      const event = this.syncingEvent;
      this.syncingEvent = undefined;
      if (event) this.publishLayout(event);
    }
  }

  private publishLayout(event: LayoutEvent): void {
    const { layout, layouts, breakpoint, reason, changedIds, fromInteraction } =
      event;
    this.lastItems = layout;
    this.lastLayouts = layouts;
    this.items.set(layout);
    this.layouts.set(layouts);
    this.layoutChange.emit({
      layout,
      layouts,
      breakpoint,
      reason,
      changedIds,
      fromInteraction,
    });
  }

  private onEvent(event: GridEvent): void {
    this.state.set(this.engine.getSnapshot());
    switch (event.type) {
      case 'layoutChange': {
        this.focusAfterRemoval(event);
        this.previousLayout = event.layout;
        if (this.syncingInputs) this.syncingEvent = event;
        else this.publishLayout(event);
        break;
      }
      case 'breakpointChange':
        this.breakpointChange.emit({
          breakpoint: event.breakpoint,
          cols: event.cols,
        });
        break;
      case 'interactionStart':
        this.interactionStart.emit(event.interaction);
        break;
      case 'interactionEnd':
        this.finishInteraction(event.interaction, event.committed);
        this.interactionEnd.emit({
          interaction: event.interaction,
          committed: event.committed,
        });
        break;
    }
  }

  private finishInteraction(
    interaction: InteractionSnapshot,
    committed: boolean,
  ): void {
    const { id, kind, origin, placeholder, displacedIds } = interaction;
    const drop = this.activeDrop;
    const target = this.keyboardLiftTarget;
    this.keyboardLiftTarget = undefined;
    this.tap.set(null);
    this.clearPress();
    if (committed && placeholder) {
      if (kind === 'drop') this.reportDrop(placeholder, drop);
      else
        this.speak('dropped', placeholder, { displaced: displacedIds.length });
    } else if (origin) this.speak('cancelled', origin);

    if (
      this.mounted &&
      committed &&
      target &&
      this.element.ownerDocument.activeElement === target
    )
      this.restoreFocus(id, target);
  }

  private reportDrop(item: LayoutItem, feedback?: DropFeedback): void {
    this.speak('added', item, {
      label: feedback?.label() ?? `Widget ${item.id}`,
    });
    this.itemDropped.emit(item);
    feedback?.dropped(item);
  }

  private control(id: string): ItemControl | undefined {
    return this.owners().get(id);
  }

  private focusAfterRemoval(event: LayoutEvent): void {
    if (!this.mounted || !event.removedIds.length) return;
    const focused = this.element.ownerDocument.activeElement;
    const index = this.previousLayout.findIndex(
      ({ id }) =>
        event.removedIds.includes(id) &&
        this.control(id)?.element.contains(focused),
    );
    if (index < 0) return;
    const remaining = new Set(event.layout.map(({ id }) => id));
    const nearby = [
      ...this.previousLayout.slice(index + 1),
      ...this.previousLayout.slice(0, index).reverse(),
    ];
    this.restoreFocus(nearby.find(({ id }) => remaining.has(id))?.id);
  }

  private restoreFocus(id?: string, initiatingTarget?: HTMLElement): void {
    if (!this.mounted) return;
    const original = this.element.ownerDocument.activeElement;
    afterNextRender(
      {
        write: () => {
          const doc = this.element.ownerDocument;
          if (doc.activeElement !== original && doc.activeElement !== doc.body)
            return;
          const target =
            (initiatingTarget?.isConnected && initiatingTarget) ||
            (id && this.control(id)?.keyboardTarget()) ||
            this.element;
          target.focus({ preventScroll: true });
          target.scrollIntoView?.({ block: 'nearest' });
        },
      },
      { injector: this.injector },
    );
  }

  private readDirection(): void {
    if (this.options().dir) return;
    const element = this.element;
    const direction =
      element.ownerDocument.defaultView!.getComputedStyle(element).direction;
    const dir: Direction = direction === 'rtl' ? 'rtl' : 'ltr';
    this.engine.setOptions({ dir });
  }

  private mount(): void {
    const element = this.element;
    const doc = element.ownerDocument;
    const view = doc.defaultView!;
    const abort = new AbortController();
    const { signal } = abort;
    this.mounted = true;
    this.readDirection();
    if (
      isDevMode() &&
      !this.label() &&
      !element.getAttribute('aria-labelledby')
    ) {
      console.warn('noir-grid: give the grid a label or aria-labelledby.');
    }
    let frame = 0;
    const measure = (width: number) => {
      this.engine.setContainerWidth(width);
      if (width > 0 && !frame && !this.transitions()) {
        frame = view.requestAnimationFrame(() => {
          frame = view.requestAnimationFrame(() => this.transitions.set(true));
        });
      }
    };
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(([entry]) => {
            if (entry) measure(entry.contentRect.width);
          })
        : undefined;
    observer?.observe(element);
    if (!observer) measure(element.clientWidth);
    doc.addEventListener(
      'pointerdown',
      () => {
        if (!this.pressed) this.suppressClick = undefined;
      },
      { capture: true, signal },
    );
    doc.addEventListener(
      'click',
      (event) => {
        if (
          event.detail &&
          this.suppressClick?.contains(event.target as Node)
        ) {
          this.suppressClick = undefined;
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      { capture: true, signal },
    );
    doc.addEventListener(
      'click',
      (event) => {
        if (this.tap() && !element.contains(event.target as Node))
          this.engine.endInteraction(false);
      },
      { capture: true, signal },
    );
    doc.addEventListener(
      'click',
      (event) => {
        if (!this.tap() || !element.contains(event.target as Node)) return;
        const selector = this.dragCancel();
        if (!selector || !(event.target as Element).closest(selector))
          this.placeTap(event);
      },
      { signal },
    );
    doc.addEventListener(
      'keydown',
      (event) => {
        if (
          event.key !== 'Escape' ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey
        )
          return;
        if (
          this.pressed ||
          this.tap() ||
          this.interaction()?.source === 'pointer'
        ) {
          event.preventDefault();
          if (this.engine.getInteraction()) this.engine.endInteraction(false);
          else this.clearPress();
        }
      },
      { signal },
    );
    this.destroyRef.onDestroy(() => {
      this.mounted = false;
      abort.abort();
      this.clearPress();
      observer?.disconnect();
      view.cancelAnimationFrame(frame);
    });
  }

  private placeTap(event: MouseEvent): void {
    const interaction = this.engine.getInteraction();
    const origin = interaction?.origin;
    if (!interaction || !origin) return;
    const bounds = this.element.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    if (this.tap() === 'move') {
      const { width, height } = this.engine.toPixels(origin);
      const result = this.engine.updateInteraction({
        type: 'position',
        left: x - width / 2,
        top: y - height / 2,
      });
      const item = result.interaction?.placeholder;
      this.keyboardLiftTarget?.focus({ preventScroll: true });
      if (item && result.changed) this.speak('moved', item);
      else if (result.blocked) {
        const rect = this.engine.toPixels(origin);
        const dx = x - rect.left - width / 2;
        const dy = y - rect.top - height / 2;
        this.speak('blocked', origin, {
          direction:
            Math.abs(dx) >= Math.abs(dy)
              ? dx < 0
                ? 'left'
                : 'right'
              : dy < 0
                ? 'up'
                : 'down',
        });
      }
      return;
    }
    const handle = interaction.handle;
    if (!handle) return;
    const { colWidth, rowHeight, gapX, gapY, dir } = this.engine.getMetrics();
    const west = handle.includes('w');
    const horizontal = west || handle.includes('e');
    const fromStart = dir === 'rtl' ? bounds.right - event.clientX : x;
    const startEdge = west !== (dir === 'rtl');
    const north = handle.includes('n');
    const vertical = north || handle.includes('s');
    const col = Math.floor((fromStart + gapX / 2) / (colWidth + gapX));
    const row = Math.floor((y + gapY / 2) / (rowHeight + gapY));
    const result = this.engine.updateInteraction({
      type: 'cells',
      dx: horizontal ? col - origin.x + (startEdge ? 0 : 1 - origin.w) : 0,
      dy: vertical ? row - origin.y + (north ? 0 : 1 - origin.h) : 0,
    });
    const item = result.interaction?.placeholder;
    if (item && result.changed) this.speak('resized', item);
    else if (result.blocked) this.speak('blocked', origin, { op: 'resize' });
  }
}

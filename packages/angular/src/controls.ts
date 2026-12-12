import {
  DestroyRef,
  Directive,
  ElementRef,
  NgZone,
  afterNextRender,
  computed,
  inject,
  input,
  isDevMode,
  output,
  signal,
} from '@angular/core';
import type { Signal } from '@angular/core';
import type {
  LayoutItem,
  LayoutItemInput,
  PixelRect,
  ResizeHandle,
} from '@noir-ui/grid-core';
import { NoirGridDirective } from './grid';
import { NoirGridItemDirective } from './item';
import { placement } from './position';

@Directive({
  selector: '[noirDragHandle]',
  standalone: true,
  host: {
    type: 'button',
    '[attr.aria-label]': '"Move " + item.name()',
    '[attr.aria-describedby]': 'item.grid.instructionsId',
    '[attr.aria-pressed]': 'item.isLifted()',
    '[attr.aria-disabled]': 'item.draggable() ? null : true',
    '[attr.disabled]': 'item.draggable() ? null : ""',
    '[attr.tabindex]': 'item.handle() ? null : -1',
    '[attr.data-grid-drag-handle]': '""',
    '[style.touch-action]': '"none"',
    '[style.cursor]': 'cursor()',
    '(keydown)': 'item.key($event, element)',
    '(click)': 'click($event)',
  },
})
export class NoirDragHandleDirective {
  protected readonly item = inject(NoirGridItemDirective);
  protected readonly element =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly cursor = computed(() => {
    const active = this.item.active();
    if (
      !this.item.draggable() ||
      (active?.source === 'pointer' && active.blocked)
    )
      return 'not-allowed';
    return active?.source === 'pointer' && active.kind === 'drag'
      ? 'grabbing'
      : 'grab';
  });

  constructor() {
    this.item.grid.listen((signal) =>
      this.element.addEventListener(
        'pointerdown',
        (event) => {
          if (this.item.draggable())
            this.item.grid.press(event, this.element, () => ({
              kind: 'drag',
              id: this.item.id(),
            }));
        },
        { signal },
      ),
    );
  }

  protected click(event: MouseEvent): void {
    if (!this.item.draggable()) return;
    const grid = this.item.grid;
    const interaction = grid.engine.getInteraction();
    if (interaction && interaction.id !== this.item.id()) return;
    event.stopPropagation();
    if (interaction?.source === 'keyboard') grid.engine.endInteraction(true);
    else if (!interaction) this.item.lift('drag', undefined, true);
  }
}

@Directive({
  selector: '[noirResizeHandle]',
  standalone: true,
  host: {
    'aria-hidden': 'true',
    '[attr.tabindex]': '-1',
    '[attr.data-grid-resize-handle]': 'handle()',
    '[hidden]': '!enabled()',
    '[style.display]': 'enabled() ? null : "none"',
    '[style.touch-action]': '"none"',
    '[style.cursor]': 'handle() + "-resize"',
    '(click)': 'click($event)',
  },
})
export class NoirResizeHandleDirective {
  readonly handle = input<ResizeHandle, ResizeHandle | ''>('se', {
    alias: 'noirResizeHandle',
    transform: (value) => value || 'se',
  });
  private readonly item = inject(NoirGridItemDirective);
  private readonly element =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly enabled = computed(() =>
    this.item.resizeHandles().includes(this.handle()),
  );

  constructor() {
    if (isDevMode())
      afterNextRender(() => {
        if (
          this.element.matches(
            'button, a[href], input, select, textarea, summary, [contenteditable]',
          )
        )
          console.warn(
            'noir-grid: use a non-interactive element for noirResizeHandle.',
          );
      });
    this.item.grid.listen((signal) =>
      this.element.addEventListener(
        'pointerdown',
        (event) => {
          if (this.enabled())
            this.item.grid.press(event, this.element, () => ({
              kind: 'resize',
              id: this.item.id(),
              handle: this.handle(),
            }));
        },
        { signal },
      ),
    );
  }

  protected click(event: MouseEvent): void {
    if (!this.enabled()) return;
    const grid = this.item.grid;
    const interaction = grid.engine.getInteraction();
    if (
      interaction &&
      (interaction.id !== this.item.id() ||
        interaction.kind !== 'resize' ||
        interaction.handle !== this.handle())
    )
      return;
    event.stopPropagation();
    if (interaction) grid.engine.endInteraction(true);
    else this.item.lift('resize', this.handle(), true);
  }
}

@Directive({
  selector: '[noirGridPlaceholder]',
  standalone: true,
  host: {
    class: 'noir-grid-placeholder',
    'aria-hidden': 'true',
    '[attr.data-grid-placeholder]': '""',
    '[attr.data-blocked]': 'grid.interaction()?.blocked ?? false',
    '[style.position]': '"absolute"',
    '[style.pointer-events]': '"none"',
    '[style.display]': 'item() ? "block" : "none"',
    '[style]': 'position()',
  },
})
export class NoirGridPlaceholderDirective {
  protected readonly grid = inject(NoirGridDirective);
  protected readonly item = computed(
    () => this.grid.interaction()?.placeholder,
  );
  protected readonly position = computed(() => {
    const item = this.item();
    const metrics = this.grid.metrics();
    return placement(
      item,
      metrics,
      item && metrics.measured ? this.grid.engine.toPixels(item) : undefined,
    );
  });
}

@Directive({
  selector: '[noirDropSource]',
  exportAs: 'noirDropSource',
  standalone: true,
  host: {
    type: 'button',
    '[attr.aria-label]': '"Add " + name()',
    '[attr.data-grid-drop-source]': '""',
    '[attr.data-dragging]': 'isDragging()',
    '[style.touch-action]': '"none"',
    '(click)': 'add()',
  },
})
export class NoirDropSourceDirective {
  readonly item = input.required<LayoutItemInput | (() => LayoutItemInput)>({
    alias: 'noirDropSource',
  });
  readonly grid = input.required<NoirGridDirective>({
    alias: 'noirDropSourceGrid',
  });
  readonly label = input.required<string>({ alias: 'noirDropSourceLabel' });
  readonly dropped = output<LayoutItem>();

  private readonly element =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly rect = signal<PixelRect | null>(null);
  readonly previewRect: Signal<PixelRect | null> = this.rect.asReadonly();
  readonly isDragging: Signal<boolean> = computed(
    () => this.previewRect() !== null,
  );
  protected readonly name = computed(() => this.label().trim() || 'widget');

  private readonly feedback = {
    label: this.name,
    rect: (value: PixelRect | null) => this.rect.set(value),
    dropped: (item: LayoutItem) => this.dropped.emit(item),
  };

  constructor() {
    const zone = inject(NgZone);
    const destroyRef = inject(DestroyRef);
    afterNextRender({
      write: () =>
        zone.runOutsideAngular(() => {
          const abort = new AbortController();
          destroyRef.onDestroy(() => abort.abort());
          this.element.addEventListener(
            'pointerdown',
            (event) =>
              this.grid().press(
                event,
                this.element,
                () => ({ kind: 'drop', item: this.readItem() }),
                false,
                this.feedback,
              ),
            { signal: abort.signal },
          );
        }),
    });
  }

  protected add(): void {
    this.grid().addFromSource(this.readItem(), this.feedback);
  }

  private readItem(): LayoutItemInput {
    const value = this.item();
    return typeof value === 'function' ? value() : value;
  }
}

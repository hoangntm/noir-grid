import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  isDevMode,
} from '@angular/core';
import type { Signal } from '@angular/core';
import { resolveKeyboardCommand } from '@noir-ui/grid-core';
import type { LayoutItem, ResizeHandle } from '@noir-ui/grid-core';
import { NoirGridDirective } from './grid';
import { placement } from './position';

const noHandles: readonly ResizeHandle[] = [];

@Directive({
  selector: '[noirGridItem]',
  exportAs: 'noirGridItem',
  standalone: true,
  host: {
    class: 'noir-grid-item',
    role: 'group',
    'aria-roledescription': 'widget',
    '[attr.aria-label]': 'name()',
    '[attr.aria-describedby]': 'rootIsTarget() ? grid.instructionsId : null',
    '[attr.tabindex]': 'rootIsTarget() ? 0 : -1',
    '[attr.data-grid-item]': '""',
    '[attr.data-grid-id]': 'id()',
    '[attr.data-dragging]': 'isDragging()',
    '[attr.data-resizing]': 'isResizing()',
    '[attr.data-lifted]': 'isLifted()',
    '[attr.data-static]': 'isStatic()',
    '[attr.data-displaced]': 'isDisplaced()',
    '[attr.data-blocked]': 'active()?.blocked ?? false',
    '[attr.data-grid-floating]': '!!floating()',
    '[style.position]': '"absolute"',
    '[style.box-sizing]': '"border-box"',
    '[style]': 'position()',
    '[style.z-index]': 'active() ? "var(--grid-z-active, 10)" : null',
    '[style.transition]': 'floating() ? "none" : null',
    '[hidden]': '!item()',
    '[attr.inert]': 'item() ? null : ""',
    '(keydown)': 'onRootKey($event)',
    '(focusout)': 'onFocusOut($event)',
  },
})
export class NoirGridItemDirective {
  readonly id = input.required<string>({ alias: 'noirGridItem' });
  readonly label = input<string>();
  readonly handle = input(false, { transform: booleanAttribute });
  /** @internal */
  readonly grid = inject(NoirGridDirective);
  /** @internal */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly ownsItem = computed(() =>
    this.grid.ownsItem(this, this.id()),
  );
  readonly item: Signal<LayoutItem | undefined> = computed(() =>
    this.ownsItem() ? this.grid.previewItems().get(this.id()) : undefined,
  );
  /** @internal */
  readonly active = computed(() => {
    const interaction = this.grid.interaction();
    return this.ownsItem() && interaction?.id === this.id()
      ? interaction
      : null;
  });
  readonly isDragging: Signal<boolean> = computed(
    () => this.active()?.kind === 'drag',
  );
  readonly isResizing: Signal<boolean> = computed(
    () => this.active()?.kind === 'resize',
  );
  readonly isLifted: Signal<boolean> = computed(
    () =>
      this.active()?.source === 'keyboard' ||
      (!!this.active() && !!this.grid.tap()),
  );
  readonly isStatic: Signal<boolean> = computed(() => !!this.item()?.static);
  readonly isDisplaced: Signal<boolean> = computed(
    () =>
      this.ownsItem() &&
      (this.grid.interaction()?.displacedIds.includes(this.id()) ?? false),
  );
  /** @internal */
  readonly draggable = computed(() => {
    const item = this.item();
    return (
      !!item &&
      !item.static &&
      item.draggable !== false &&
      this.grid.snapshot().options.draggable
    );
  });
  /** @internal */
  readonly resizable = computed(() => {
    const item = this.item();
    return (
      !!item &&
      !item.static &&
      item.resizable !== false &&
      this.grid.snapshot().options.resizable
    );
  });
  readonly resizeHandles: Signal<readonly ResizeHandle[]> = computed(() =>
    this.resizable()
      ? (this.item()?.resizeHandles ??
        this.grid.snapshot().options.resizeHandles)
      : noHandles,
  );
  /** Handle to render as a native button for a resize-only widget in handle mode. */
  readonly resizeKeyboardHandle = computed(() =>
    this.handle() && !this.draggable() && this.resizable()
      ? (this.resizeHandles()[0] ?? 'se')
      : undefined,
  );
  /** @internal */
  readonly name = computed(() => this.label() || `Widget ${this.id()}`);
  protected readonly rootIsTarget = computed(
    () => !this.handle() && (this.draggable() || this.resizable()),
  );
  protected readonly floating = computed(() => {
    const active = this.active();
    return active?.source === 'pointer' && !this.grid.tap()
      ? active.rect
      : null;
  });
  protected readonly position = computed(() => {
    const item = this.item();
    const metrics = this.grid.metrics();
    return placement(
      item,
      metrics,
      this.floating() ??
        (item && metrics.measured
          ? this.grid.engine.toPixels(item)
          : undefined),
    );
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.grid.unbindItem(this));
    this.grid.listen((signal) =>
      this.element.addEventListener(
        'pointerdown',
        (event) => {
          if (this.handle() || !this.draggable() || event.defaultPrevented)
            return;
          const target = event.target as Element;
          const selector = this.grid.dragCancel();
          const cancel = selector && target.closest(selector);
          if (
            (cancel && this.element.contains(cancel)) ||
            target.closest('[data-grid-drag-handle], [data-grid-resize-handle]')
          )
            return;
          this.grid.press(
            event,
            this.element,
            () => ({ kind: 'drag', id: this.id() }),
            true,
          );
        },
        { signal },
      ),
    );
    if (isDevMode()) {
      afterNextRender(() => {
        if (!this.label())
          console.warn(`noir-grid: give widget ${this.id()} a label.`);
      });
      const bindingIssue = computed(() =>
        !this.ownsItem() ? 'duplicate' : !this.item() ? 'missing' : null,
      );
      effect(() => {
        const id = this.id();
        const issue = bindingIssue();
        if (issue === 'duplicate')
          console.warn(`noir-grid: duplicate item host for "${id}".`);
        else if (issue === 'missing')
          console.warn(`noir-grid: item "${id}" has no layout entry.`);
      });
    }
  }

  ngOnChanges(): void {
    this.grid.bindItem(this, this.id());
  }

  /** @internal */
  keyboardTarget(): HTMLElement {
    if (!this.handle()) return this.element;
    return (
      this.element.querySelector<HTMLElement>(
        '[data-grid-drag-handle]:not(:disabled), [data-grid-resize-handle][tabindex="0"]',
      ) ?? this.element
    );
  }

  protected onRootKey(event: KeyboardEvent): void {
    if (this.rootIsTarget() || (!this.draggable() && !this.resizable()))
      this.key(event, this.element);
  }

  /** @internal */
  key(event: KeyboardEvent, target: HTMLElement): void {
    if (event.target !== target || !this.item()) return;
    const active = this.active();
    if (
      (active && !this.isLifted()) ||
      (!active && this.grid.engine.getInteraction())
    )
      return;
    const command = resolveKeyboardCommand(event, {
      lifted: !!active,
      dir: this.grid.metrics().dir,
    });
    if (!command) return;
    // A pointer-sourced tap resize uses cells, which cannot accept keyboard steps.
    if (command.type === 'step' && active?.source === 'pointer') return;
    event.preventDefault();
    const engine = this.grid.engine;
    switch (command.type) {
      case 'lift':
        if (!event.repeat)
          this.lift(this.draggable() ? 'drag' : 'resize', target);
        break;
      case 'drop':
        if (!event.repeat) engine.endInteraction(true);
        break;
      case 'cancel':
        engine.endInteraction(false);
        break;
      case 'step': {
        if (active?.kind === 'resize') command.op = 'resize';
        const { changed, blocked, interaction } =
          engine.updateInteraction(command);
        const item = interaction?.placeholder;
        if (!item) break;
        if (blocked)
          this.grid.speak('blocked', item, {
            op: command.op,
            direction: command.direction,
          });
        else if (changed)
          this.grid.speak(command.op === 'move' ? 'moved' : 'resized', item);
        break;
      }
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    if (event.target === this.grid.keyboardLiftTarget && !this.grid.tap()) {
      this.grid.engine.endInteraction(false);
    }
  }

  /** @internal */
  lift(
    kind: 'drag' | 'resize',
    target: HTMLElement,
    handle?: ResizeHandle,
    tap = false,
  ): void {
    const item = this.item();
    if (!item || this.grid.engine.getInteraction()) return;
    const source = handle ? 'pointer' : 'keyboard';
    const request =
      kind === 'resize'
        ? ({ kind, id: item.id, source, handle } as const)
        : ({ kind, id: item.id, source } as const);
    if (source === 'keyboard') this.grid.keyboardLiftTarget = target;
    if (this.grid.engine.startInteraction(request)) {
      if (tap) this.grid.tap.set(kind === 'resize' ? 'resize' : 'move');
      this.grid.speak('lifted', item);
    } else {
      this.grid.keyboardLiftTarget = undefined;
      this.grid.speak('locked', item);
    }
  }
}

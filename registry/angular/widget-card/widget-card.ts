import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { UiDragHandle } from '@/registry/angular/drag-handle/drag-handle';
import { UiGridItem } from '@/registry/angular/grid-item/grid-item';
import { UiResizeHandles } from '@/registry/angular/resize-handle/resize-handle';

@Component({
  selector: 'ui-widget-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiDragHandle, UiResizeHandles],
  host: { class: 'flex h-full flex-col' },
  template: `
    <header class="flex min-w-0 items-center gap-2 px-3 pt-2">
      @if (item && !item.isStatic()) {
        <button uiDragHandle></button>
      }
      <h2 class="min-w-0 truncate text-sm font-semibold">{{ title() }}</h2>
    </header>
    <div class="min-h-0 flex-1 overflow-auto px-3 py-2">
      <ng-content />
    </div>
    @if (item) {
      <ui-resize-handles />
      @if (item.item(); as rect) {
        @if (
          item.isLifted() ||
          item.isDragging() ||
          item.isResizing() ||
          item.isStatic()
        ) {
          <span
            aria-hidden="true"
            class="pointer-events-none absolute end-1 bottom-1 bg-(--grid-item-bg) px-1 font-mono text-xs text-(--grid-accent)"
          >
            @if (itemHost?.blocked()) {
              blocked
            } @else {
              x:{{ rect.x }} y:{{ rect.y }} · w:{{ rect.w }} h:{{ rect.h }}
              @if (item.isStatic()) {
                · static
              }
            }
          </span>
        }
      }
    }
  `,
})
export class UiWidgetCard {
  readonly title = input.required<string>();
  protected readonly itemHost = inject(UiGridItem, { optional: true });
  protected readonly item = this.itemHost?.gridItem;
}

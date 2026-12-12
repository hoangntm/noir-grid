import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  NoirGridItemDirective,
  NoirResizeHandleDirective,
} from '@noir-ui/grid-angular';

@Component({
  selector: 'ui-resize-handle, button[uiResizeHandle]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NoirResizeHandleDirective,
      inputs: ['noirResizeHandle: handle'],
    },
  ],
  host: { class: 'absolute size-6' },
  template: '',
  styles: `
    :host([data-grid-resize-handle^='n']) {
      top: -12px;
    }
    :host([data-grid-resize-handle^='s']) {
      bottom: -12px;
    }
    :host([data-grid-resize-handle$='w']) {
      left: -12px;
    }
    :host([data-grid-resize-handle$='e']) {
      right: -12px;
    }
    :host(:is([data-grid-resize-handle='n'], [data-grid-resize-handle='s'])) {
      left: calc(50% - 12px);
    }
    :host(:is([data-grid-resize-handle='e'], [data-grid-resize-handle='w'])) {
      top: calc(50% - 12px);
    }
    :host(:focus-visible) {
      outline: 2px solid var(--grid-focus-ring);
      outline-offset: var(--grid-focus-ring-offset);
    }
    :host::after {
      content: '';
      position: absolute;
      inset: 50% auto auto 50%;
      width: 7px;
      height: 7px;
      transform: translate(-50%, -50%);
      background: var(--grid-item-bg);
      border: 1px solid var(--grid-handle-fg);
      opacity: 0;
    }
    :host-context(.noir-grid-item:is(:hover, :focus-within))::after {
      opacity: 1;
    }
    :host-context(
      .noir-grid-item:is(
        [data-lifted='true'],
        [data-dragging='true'],
        [data-resizing='true']
      )
    )::after {
      opacity: 1;
      border-color: var(--grid-accent);
    }
    @media (pointer: coarse) {
      :host([data-grid-resize-handle='se'])::after {
        opacity: 1;
      }
    }
  `,
})
export class UiResizeHandle {}

@Component({
  selector: 'ui-resize-handles',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiResizeHandle],
  host: { class: 'contents' },
  template: `
    @if (item.resizeKeyboardHandle(); as keyboard) {
      <button uiResizeHandle [handle]="keyboard"></button>
    }
    @for (handle of item.resizeHandles(); track handle) {
      @if (handle !== item.resizeKeyboardHandle()) {
        <ui-resize-handle [handle]="handle" />
      }
    }
    @if (item.isLifted() || item.isDragging() || item.isResizing()) {
      @for (corner of corners; track corner) {
        @if (
          !item.resizeHandles().includes(corner) &&
          corner !== item.resizeKeyboardHandle()
        ) {
          <span
            aria-hidden="true"
            class="pointer-events-none absolute size-[7px] border border-(--grid-accent) bg-(--grid-item-bg)"
            [style.top.px]="corner[0] === 'n' ? -4 : null"
            [style.bottom.px]="corner[0] === 's' ? -4 : null"
            [style.left.px]="corner[1] === 'w' ? -4 : null"
            [style.right.px]="corner[1] === 'e' ? -4 : null"
          ></span>
        }
      }
    }
  `,
})
export class UiResizeHandles {
  protected readonly item = inject(NoirGridItemDirective);
  protected readonly corners = ['nw', 'ne', 'sw', 'se'] as const;
}

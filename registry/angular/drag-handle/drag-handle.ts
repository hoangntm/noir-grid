import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NoirDragHandleDirective } from '@noir-ui/grid-angular';

@Component({
  selector: 'button[uiDragHandle]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NoirDragHandleDirective],
  host: {
    class:
      'inline-grid size-6 shrink-0 place-items-center text-(--grid-handle-fg) hover:bg-(--grid-handle-bg-hover) hover:text-(--grid-item-fg) aria-pressed:text-(--grid-accent) disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring) focus-visible:outline-offset-(--grid-focus-ring-offset)',
  },
  template: `
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="currentColor"
    >
      <path
        d="M3 1h2v2H3zm4 0h2v2H7zM3 5h2v2H3zm4 0h2v2H7zM3 9h2v2H3zm4 0h2v2H7z"
      />
    </svg>
  `,
})
export class UiDragHandle {}

import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  booleanAttribute,
  inject,
  input,
} from '@angular/core';
import { NoirGridA11y, NoirGridDirective } from '@noir-ui/grid-angular';
import { UiGridPlaceholder } from '@/registry/angular/grid-placeholder/grid-placeholder';

@Component({
  selector: 'ui-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NoirGridA11y, UiGridPlaceholder],
  hostDirectives: [
    {
      directive: NoirGridDirective,
      inputs: [
        'options',
        'items',
        'layouts',
        'label',
        'announcements',
        'dragCancel',
      ],
      outputs: [
        'itemsChange',
        'layoutsChange',
        'layoutChange',
        'breakpointChange',
        'interactionStart',
        'interactionEnd',
        'itemDropped',
      ],
    },
  ],
  host: {
    class:
      'bg-(--grid-bg) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring) focus-visible:outline-offset-(--grid-focus-ring-offset)',
    '[class]': 'classes()',
  },
  template: `
    <ng-content />
    @if (showPlaceholder()) {
      <ui-grid-placeholder />
    }
    <div noirGridA11y></div>
  `,
  styles: `
    ui-grid[data-grid-interacting='true'] {
      background-image:
        linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
        linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
      background-size:
        calc((100% + var(--grid-gap-x)) / var(--grid-cols)) 100%,
        100% calc(var(--grid-row-height) + var(--grid-gap-y));
    }
    ui-grid[data-grid-transitions='true'] > .noir-grid-item {
      transition: transform var(--grid-transition-duration)
        var(--grid-transition-easing);
    }
    ui-grid[data-grid-transitions='true']
      > .noir-grid-item[data-lifted='true'] {
      transition-duration: min(120ms, var(--grid-transition-duration));
    }
    ui-grid[data-grid-blocked='true']:has([data-grid-floating='true']) {
      cursor: not-allowed;
    }
    ui-grid[data-grid-blocked='true']
      [data-grid-floating='true']
      :is([data-grid-drag-handle], [data-grid-resize-handle]) {
      cursor: not-allowed !important;
    }
  `,
})
export class UiGrid {
  readonly showPlaceholder = input(true, { transform: booleanAttribute });
  readonly classes = input('');
  readonly grid = inject(NoirGridDirective);
}

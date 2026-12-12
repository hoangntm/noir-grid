import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  inject,
  input,
} from '@angular/core';
import { NoirGridPlaceholderDirective } from './controls';
import { NoirGridDirective } from './grid';
import { NoirGridItemDirective } from './item';

/** Renders the live region and keyboard instructions for a grid directive host. */
@Component({
  selector: '[noirGridA11y]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" aria-live="assertive" aria-atomic="true">
      {{ grid.message() }}
    </div>
    <div [id]="grid.instructionsId">
      {{ grid.announcementTemplates().instructions }}
    </div>
  `,
  host: {
    style:
      'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0',
  },
})
export class NoirGridA11y {
  protected readonly grid = inject(NoirGridDirective);
}

@Component({
  selector: 'noir-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoirGridPlaceholderDirective, NoirGridA11y],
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
  template: `
    <ng-content />
    @if (showPlaceholder()) {
      <div noirGridPlaceholder></div>
    }
    <div noirGridA11y></div>
  `,
})
export class NoirGrid {
  readonly showPlaceholder = input(true, { transform: booleanAttribute });
  readonly grid = inject(NoirGridDirective);
}

@Component({
  selector: 'noir-grid-item',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NoirGridItemDirective,
      inputs: ['noirGridItem: id', 'label', 'handle'],
    },
  ],
  template: '<ng-content />',
})
export class NoirGridItem {
  readonly gridItem = inject(NoirGridItemDirective);
}

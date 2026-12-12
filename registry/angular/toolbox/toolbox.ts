import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NoirDropSourceDirective } from '@noir-ui/grid-angular';

@Component({
  selector: 'ui-toolbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-wrap items-center gap-2',
    role: 'group',
    'aria-label': 'Widget toolbox',
  },
  template: '<ng-content />',
})
export class UiToolbox {}

@Component({
  selector: 'button[uiToolboxItem]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NoirDropSourceDirective,
      inputs: [
        'noirDropSource: uiToolboxItem',
        'noirDropSourceGrid: grid',
        'noirDropSourceLabel: label',
      ],
      outputs: ['dropped'],
    },
  ],
  host: {
    class:
      'min-h-10 border border-(--grid-item-border) bg-(--grid-item-bg) px-3 text-sm text-(--grid-item-fg) hover:bg-(--grid-handle-bg-hover) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring) focus-visible:outline-offset-(--grid-focus-ring-offset)',
  },
  template: `
    <ng-content />
    @if (source.previewRect(); as rect) {
      <span
        aria-hidden="true"
        class="pointer-events-none fixed border border-dashed border-(--grid-accent) bg-(--grid-placeholder-bg) p-2"
        [style.z-index]="'calc(var(--grid-z-active) + 1)'"
        [style.left.px]="rect.left"
        [style.top.px]="rect.top"
        [style.width.px]="rect.width"
        [style.height.px]="rect.height"
        >{{ source.label() }}</span
      >
    }
  `,
})
export class UiToolboxItem {
  protected readonly source = inject(NoirDropSourceDirective);
}

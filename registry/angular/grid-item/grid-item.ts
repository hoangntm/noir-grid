import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NoirGridItemDirective } from '@noir-ui/grid-angular';

@Component({
  selector: 'ui-grid-item',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NoirGridItemDirective,
      inputs: ['noirGridItem: id', 'label', 'handle'],
    },
  ],
  host: {
    class:
      'bg-(--grid-item-bg) text-(--grid-item-fg) outline-offset-(--grid-focus-ring-offset) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring) rounded-(--grid-item-radius) border border-(--grid-item-border) shadow-(--grid-item-shadow) data-[lifted=true]:shadow-(--grid-item-shadow-active) data-[dragging=true]:border-(--grid-accent) data-[resizing=true]:border-(--grid-accent) data-[lifted=true]:border-(--grid-accent) data-[blocked=true]:border-dashed data-[blocked=true]:border-(--grid-blocked)',
  },
  template: '<ng-content />',
  styles: `
    :host([data-blocked='true']) {
      background-image: repeating-linear-gradient(
        135deg,
        var(--grid-blocked) 0 1px,
        transparent 1px 6px
      );
    }
    @media (forced-colors: active) {
      :host {
        border-color: CanvasText;
        box-shadow: none;
      }
      :host(:focus-visible) {
        outline-color: Highlight;
      }
      :host(
        :is(
          [data-dragging='true'],
          [data-resizing='true'],
          [data-lifted='true']
        )
      ) {
        border-color: Highlight;
      }
      :host([data-blocked='true']) {
        border-color: GrayText;
        background-image: repeating-linear-gradient(
          135deg,
          GrayText 0 1px,
          transparent 1px 6px
        );
      }
    }
  `,
})
export class UiGridItem {
  readonly gridItem = inject(NoirGridItemDirective);
}

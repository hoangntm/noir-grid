import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import {
  NoirGridDirective,
  NoirGridItemDirective,
} from '@noir-ui/grid-angular';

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
      'bg-(--grid-item-bg) text-(--grid-item-fg) outline-offset-(--grid-focus-ring-offset) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring) rounded-(--grid-item-radius) border border-(--grid-item-border) shadow-(--grid-item-shadow)',
  },
  template: '<ng-content />',
  styles: `
    :host(
      :is([data-lifted='true'], [data-dragging='true'], [data-resizing='true'])
    ) {
      border-color: var(--grid-accent);
      box-shadow: var(--grid-item-shadow-active);
    }
    :host([data-blocked='true']) {
      border-color: var(--grid-blocked);
      border-style: dashed;
    }
    :host([data-blocked='true'])::before {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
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
      }
      :host([data-blocked='true'])::before {
        forced-color-adjust: none;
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
  private readonly grid = inject(NoirGridDirective);
  readonly blocked = computed(() => {
    const interaction = this.grid.interaction();
    return (
      !!interaction?.blocked && interaction.id === this.gridItem.item()?.id
    );
  });
}

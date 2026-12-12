import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import {
  NoirGridDirective,
  NoirGridPlaceholderDirective,
} from '@noir-ui/grid-angular';

@Component({
  selector: 'ui-grid-placeholder',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NoirGridPlaceholderDirective],
  host: {
    class:
      'rounded-(--grid-item-radius) bg-(--grid-placeholder-bg) outline-1 -outline-offset-1 outline-dashed outline-(--grid-placeholder-border)',
  },
  template: `
    @if (target(); as item) {
      <span
        class="absolute right-1 bottom-1 font-mono text-xs text-(--grid-accent)"
      >
        x:{{ item.x }} y:{{ item.y }} · w:{{ item.w }} h:{{ item.h }}
      </span>
    }
  `,
})
export class UiGridPlaceholder {
  private readonly grid = inject(NoirGridDirective);
  protected readonly target = computed(
    () => this.grid.interaction()?.placeholder,
  );
}

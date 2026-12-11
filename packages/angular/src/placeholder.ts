import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ui-grid-placeholder',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: 'noir-grid is in pre-alpha.',
})
export class NoirGridPlaceholder {}

import { Component } from '@angular/core';
import { NoirDropSourceDirective, NoirGrid } from '../../src/index';

@Component({
  imports: [NoirGrid, NoirDropSourceDirective],
  template: `
    <noir-grid #grid label="Workspace" />
    <button
      [noirDropSource]="{ id: 'note', w: 1, h: 1 }"
      [noirDropSourceGrid]="grid.grid"
    >
      Note
    </button>
  `,
})
export class MissingDropSourceLabel {}

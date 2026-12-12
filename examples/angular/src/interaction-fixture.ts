import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  NoirDropSourceDirective,
  NoirGrid,
  NoirGridItem,
  NoirResizeHandleDirective,
} from '@noir-ui/grid-angular';
import type {
  Direction,
  GridOptions,
  Layout,
  LayoutItemInput,
} from '@noir-ui/grid-angular';

const options: Partial<GridOptions> = {
  cols: 6,
  compact: 'none',
  rowHeight: 60,
  gap: [8, 8],
};

@Component({
  selector: 'ui-interaction-fixture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NoirGrid,
    NoirGridItem,
    NoirResizeHandleDirective,
    NoirDropSourceDirective,
  ],
  template: `
    <main [attr.dir]="inherited()">
      <h1>Grid interactions</h1>
      <button type="button" (click)="options.set(baseOptions)">
        Use inherited direction
      </button>
      <button type="button" (click)="setDirection('rtl')">
        Inherit RTL and set LTR
      </button>
      <button
        [noirDropSource]="source"
        [noirDropSourceGrid]="grid.grid"
        noirDropSourceLabel="Sample"
      >
        Sample content
      </button>
      <div class="scroller" data-scroll-fixture>
        <noir-grid
          #grid
          label="Gesture grid"
          [items]="layout"
          [options]="options()"
        >
          <noir-grid-item [id]="'whole'" label="Whole item">
            Whole item
            <button type="button" noirResizeHandle>Resize</button>
          </noir-grid-item>
          <noir-grid-item [id]="'anchor'" label="Anchor">Anchor</noir-grid-item>
        </noir-grid>
      </div>
      <button type="button">After grid</button>
    </main>
  `,
  styles: `
    main {
      margin: 36px auto;
      max-width: 840px;
      padding-inline: 20px;
    }
    .scroller {
      block-size: 320px;
      margin-block: 20px;
      overflow: auto;
    }
    noir-grid-item {
      background: var(--grid-item-bg);
      border: 1px solid var(--grid-item-border);
      padding: 8px;
    }
    button[noirResizeHandle] {
      position: absolute;
      inset-inline-end: 0;
      bottom: 0;
    }
  `,
})
export class InteractionFixture {
  protected readonly baseOptions = options;
  protected readonly options = signal<Partial<GridOptions>>({
    ...options,
    dir: 'rtl',
  });
  protected readonly inherited = signal<Direction>('ltr');
  protected readonly source: LayoutItemInput = { id: 'sample', w: 1, h: 1 };
  protected readonly layout: Layout = [
    { id: 'whole', x: 1, y: 1, w: 2, h: 2 },
    { id: 'anchor', x: 0, y: 12, w: 1, h: 1, static: true },
  ];

  protected setDirection(dir: Direction): void {
    this.inherited.set(dir);
    this.options.set({ ...options, dir: dir === 'rtl' ? 'ltr' : 'rtl' });
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  effect,
  inject,
  input,
  runInInjectionContext,
  viewChild,
} from '@angular/core';
import {
  DEFAULT_BREAKPOINTS,
  announcementContext,
} from '@noir-ui/grid-angular';
import type {
  GridOptions,
  LayoutItem,
  LayoutItemInput,
  ResponsiveLayouts,
} from '@noir-ui/grid-angular';
import { UiGrid, UiGridItemTemplate } from '@/registry/angular/grid/grid';
import { UiGridItem } from '@/registry/angular/grid-item/grid-item';
import { injectLayoutPersist } from '@/registry/angular/layout-persist/layout-persist';
import { UiToolbox, UiToolboxItem } from '@/registry/angular/toolbox/toolbox';
import { UiWidgetCard } from '@/registry/angular/widget-card/widget-card';

const initial: ResponsiveLayouts = {
  lg: [
    { id: 'activity', x: 0, y: 0, w: 4, h: 2 },
    { id: 'notes', x: 5, y: 0, w: 4, h: 2 },
    { id: 'reference', x: 0, y: 3, w: 6, h: 2, static: true },
  ],
};
const names: Record<string, string> = {
  activity: 'Activity',
  notes: 'Notes',
  reference: 'Reference',
};

@Component({
  selector: 'ui-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    UiGrid,
    UiGridItem,
    UiGridItemTemplate,
    UiToolbox,
    UiToolboxItem,
    UiWidgetCard,
  ],
  host: { class: 'block' },
  template: `
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <ui-toolbox>
        <button
          [uiToolboxItem]="newWidget"
          [grid]="dashboard.grid"
          label="note"
        >
          Add note
        </button>
      </ui-toolbox>
      <div
        class="flex flex-wrap gap-2"
        role="group"
        aria-label="Layout controls"
      >
        <button
          type="button"
          class="dashboard-control"
          (click)="dashboard.grid.undo()"
          [disabled]="!dashboard.grid.canUndo()"
        >
          Undo
        </button>
        <button
          type="button"
          class="dashboard-control"
          (click)="dashboard.grid.redo()"
          [disabled]="!dashboard.grid.canRedo()"
        >
          Redo
        </button>
        <button type="button" class="dashboard-control" (click)="reset()">
          Reset layout
        </button>
      </div>
    </div>
    <p class="mb-4 text-sm">
      <span class="font-mono">{{ dashboard.grid.cols() }}</span> columns
    </p>
    <ui-grid
      #dashboard
      label="Dashboard widgets"
      [options]="options"
      [layouts]="initial"
      (keydown)="historyKey($event)"
    >
      <ng-template uiGridItem let-item>
        <ui-grid-item [id]="item.id" [label]="title(item)" handle>
          <ui-widget-card [title]="title(item)">
            @switch (item.id) {
              @case ('activity') {
                <p class="text-sm">
                  Move or resize this widget with its handle.
                </p>
              }
              @case ('reference') {
                <p class="text-sm">
                  This widget stays anchored when the grid moves around it.
                </p>
              }
              @default {
                <button
                  type="button"
                  class="dashboard-control"
                  (click)="remove(item)"
                  [attr.aria-label]="'Remove ' + title(item)"
                >
                  Remove
                </button>
              }
            }
          </ui-widget-card>
        </ui-grid-item>
      </ng-template>
    </ui-grid>
  `,
  styles: `
    .dashboard-control {
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid var(--grid-item-border);
      background: var(--grid-item-bg);
      color: var(--grid-item-fg);
      font-size: 14px;
    }
    .dashboard-control:hover:not(:disabled) {
      background: var(--grid-handle-bg-hover);
    }
    .dashboard-control:disabled {
      opacity: 0.45;
    }
    .dashboard-control:focus-visible {
      outline: 2px solid var(--grid-focus-ring);
      outline-offset: var(--grid-focus-ring-offset);
    }
  `,
})
export class UiDashboard {
  readonly historyShortcuts = input(false);
  protected readonly initial = initial;
  protected readonly options: Partial<GridOptions> = {
    breakpoints: DEFAULT_BREAKPOINTS,
    rowHeight: 56,
    gap: [16, 16],
    compact: 'none',
    resizeHandles: ['se', 'e', 's'],
  };
  private readonly grid = viewChild(UiGrid);
  private readonly injector = inject(Injector);
  private next = 1;

  constructor() {
    effect(() => {
      const grid = this.grid()?.grid;
      if (grid)
        runInInjectionContext(this.injector, () =>
          injectLayoutPersist(grid, { key: 'noir-grid-dashboard' }),
        );
    });
  }

  protected readonly newWidget = (): LayoutItemInput => {
    const engine = this.grid()!.grid.engine;
    let id: string;
    do id = `note-${this.next++}`;
    while (engine.getItem(id));
    return { id, w: 2, h: 2 };
  };

  protected title(item: LayoutItem): string {
    return names[item.id] ?? `Note ${item.id.slice(5)}`;
  }

  protected remove(item: LayoutItem): void {
    const grid = this.grid()!.grid;
    if (grid.engine.removeItem(item.id)) {
      grid.announce(
        grid
          .announcementTemplates()
          .removed(announcementContext(item, this.title(item))),
      );
    }
  }

  protected reset(): void {
    this.grid()?.grid.engine.setLayout(initial);
  }

  protected historyKey(event: KeyboardEvent): void {
    if (
      !this.historyShortcuts() ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.key.toLowerCase() !== 'z' ||
      (event.target as Element).closest(
        'input, textarea, select, [contenteditable]',
      )
    )
      return;
    event.preventDefault();
    const grid = this.grid()?.grid;
    if (event.shiftKey) grid?.redo();
    else grid?.undo();
  }
}

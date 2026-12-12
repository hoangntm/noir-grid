'use client';

import {
  announcementContext,
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_BREAKPOINTS,
  useGrid,
  type GridOptions,
  type LayoutItem,
  type ResponsiveLayouts,
} from '@noir-ui/grid-react';
import type { KeyboardEvent } from 'react';
import { Grid } from '@/registry/react/grid/grid';
import { useLayoutPersist } from '@/registry/react/layout-persist/use-layout-persist';
import { Toolbox, ToolboxItem } from '@/registry/react/toolbox/toolbox';
import { WidgetCard } from '@/registry/react/widget-card/widget-card';

const OPTIONS: Partial<GridOptions> = {
  breakpoints: DEFAULT_BREAKPOINTS,
  rowHeight: 62,
  gap: [18, 18],
  compact: 'none',
};
const DEFAULT_LAYOUTS: ResponsiveLayouts = {
  lg: [
    { id: 'activity', x: 0, y: 0, w: 4, h: 2, minW: 2, minH: 2 },
    { id: 'checklist', x: 6, y: 0, w: 6, h: 3, minW: 2, minH: 2 },
    { id: 'handoff', x: 0, y: 3, w: 5, h: 2, minW: 2, minH: 2 },
  ],
  md: [
    { id: 'activity', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { id: 'checklist', x: 4, y: 0, w: 4, h: 3, minW: 2, minH: 2 },
    { id: 'handoff', x: 0, y: 3, w: 4, h: 2, minW: 2, minH: 2 },
  ],
  sm: [
    { id: 'activity', x: 0, y: 0, w: 4, h: 2, minW: 2, minH: 2 },
    { id: 'checklist', x: 0, y: 2, w: 4, h: 3, minW: 2, minH: 2 },
    { id: 'handoff', x: 0, y: 5, w: 4, h: 2, minW: 2, minH: 2 },
  ],
};
const CONTENT: Record<string, { title: string; text: string }> = {
  activity: {
    title: 'Activity',
    text: 'Review changes before the next release.',
  },
  checklist: {
    title: 'Release checklist',
    text: 'Confirm the browser checks and review the release notes.',
  },
  handoff: {
    title: 'Handoff',
    text: 'Share the layout and identify the next owner.',
  },
};
const button =
  'min-h-10 border border-(--grid-item-border) bg-(--grid-item-bg) px-3 text-(--grid-item-fg) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring) disabled:opacity-40';

export function Dashboard({
  keyboardShortcuts = false,
}: { keyboardShortcuts?: boolean } = {}) {
  const grid = useGrid({ options: OPTIONS, layout: DEFAULT_LAYOUTS });
  useLayoutPersist({ grid, key: 'noir-grid-dashboard' });

  function createNote() {
    let index = 1;
    while (grid.engine.getItem(`notes-${index}`)) index++;
    return {
      id: `notes-${index}`,
      w: 3,
      h: 2,
      minW: 2,
      minH: 2,
      data: { title: `Notes ${index}` },
    };
  }

  function renderItem(item: LayoutItem) {
    const detail = Object.hasOwn(CONTENT, item.id)
      ? CONTENT[item.id]
      : undefined;
    const title = detail?.title ?? `Notes ${item.id.replace(/^notes-/, '')}`;
    return (
      <WidgetCard
        id={item.id}
        title={title}
        actions={
          <button
            type="button"
            aria-label={`Remove ${title}`}
            className="min-h-6 min-w-6 text-(--grid-handle-fg) focus-visible:outline-2 focus-visible:outline-(--grid-focus-ring)"
            onClick={() => {
              if (grid.engine.removeItem(item.id))
                grid.announce(
                  DEFAULT_ANNOUNCEMENTS.removed(
                    announcementContext(item, title),
                  ),
                );
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        }
      >
        <p>{detail?.text ?? 'Leave a note for the next review.'}</p>
      </WidgetCard>
    );
  }

  function shortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (
      !keyboardShortcuts ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.key.toLowerCase() !== 'z'
    )
      return;
    if (
      (event.target as HTMLElement).closest(
        'input, textarea, select, [contenteditable]',
      )
    )
      return;
    event.preventDefault();
    if (event.shiftKey) grid.redo();
    else grid.undo();
  }

  return (
    <div onKeyDown={shortcut}>
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Toolbox>
          <ToolboxItem grid={grid} item={createNote} label="notes widget" />
        </Toolbox>
        <div
          role="group"
          aria-label="Layout history"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            className={button}
            onClick={grid.undo}
            disabled={!grid.canUndo}
          >
            Undo
          </button>
          <button
            type="button"
            className={button}
            onClick={grid.redo}
            disabled={!grid.canRedo}
          >
            Redo
          </button>
          <button
            type="button"
            className={button}
            onClick={() => grid.engine.setLayout(DEFAULT_LAYOUTS)}
          >
            Reset layout
          </button>
        </div>
        <p className="ms-auto text-sm text-(--grid-handle-fg)">
          {grid.cols} columns
        </p>
      </div>
      <Grid grid={grid} label="Dashboard widgets">
        {renderItem}
      </Grid>
    </div>
  );
}

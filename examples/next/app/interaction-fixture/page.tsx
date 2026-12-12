'use client';

import { Grid, GridItem, ResizeHandle, type Layout } from '@noir-ui/grid-react';
import { WidgetCard } from '../../components/noir-grid/widget-card';

const options = {
  cols: 8,
  rowHeight: 64,
  gap: [16, 16],
  compact: 'none',
} as const;
const layout: Layout = [
  { id: 'touch', x: 0, y: 0, w: 2, h: 2 },
  { id: 'whole', x: 4, y: 0, w: 2, h: 1, draggable: false },
  { id: 'handle', x: 0, y: 3, w: 2, h: 1, draggable: false },
  { id: 'locked', x: 4, y: 3, w: 2, h: 1, draggable: false, resizable: false },
];

export default function InteractionFixture() {
  return (
    <main className="mx-auto max-w-5xl p-10">
      <h1 className="mb-6">Grid interaction fixture</h1>
      <Grid label="Test widgets" options={options} layout={layout}>
        <GridItem id="touch" label="Touch surface">
          Touch surface
          <ResizeHandle />
        </GridItem>
        <GridItem id="whole" label="Whole resize">
          Whole resize
        </GridItem>
        <WidgetCard id="handle" title="Handle resize" />
        <GridItem id="locked" label="Locked">
          Locked
        </GridItem>
      </Grid>
    </main>
  );
}

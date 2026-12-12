# @noir-ui/grid-react

Use the headless React 19 adapter with the bundled stylesheet or your own styles. All grid-core exports are available from the adapter entry point.

```tsx
'use client';

import { DragHandle, Grid, GridItem, ResizeHandle } from '@noir-ui/grid-react';
import '@noir-ui/grid-react/styles.css';

const layout = [{ id: 'notes', x: 0, y: 0, w: 4, h: 2 }];

export function Dashboard() {
  return (
    <Grid label="Dashboard widgets" layout={layout}>
      <GridItem id="notes" label="Notes" handle>
        <DragHandle>Move</DragHandle>
        <p>Notes</p>
        <ResizeHandle />
      </GridItem>
    </Grid>
  );
}
```

Focus the button and press Space or Enter to lift the widget. Move it with the arrow keys or resize it with Shift plus arrows. Press Enter to drop it or Escape to cancel. For tap-to-place, activate a handle, select a point in the grid, then activate the same handle to commit.

For a controlled responsive grid, pass the `detail.layouts` map from `onLayoutChange` back as `layout`. Set `options.initialBreakpoint` when the server knows the initial width range.

See the [Next.js example](../../examples/next) for the Tailwind registry components.

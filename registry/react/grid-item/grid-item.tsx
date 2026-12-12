'use client';

import {
  GridItem as GridItemPrimitive,
  type GridItemProps,
} from '@noir-ui/grid-react';

export type { GridItemProps };

export function GridItem({ className, ...props }: GridItemProps) {
  return (
    <GridItemPrimitive
      {...props}
      className={[
        'bg-(--grid-item-bg) text-(--grid-item-fg) rounded-(--grid-item-radius)',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

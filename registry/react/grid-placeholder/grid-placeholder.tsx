'use client';

import { GridPlaceholder as PlaceholderPrimitive } from '@noir-ui/grid-react';
import type { ComponentProps } from 'react';

export function GridPlaceholder({
  className,
  ...props
}: ComponentProps<typeof PlaceholderPrimitive>) {
  return (
    <PlaceholderPrimitive
      {...props}
      className={['bg-(--grid-placeholder-bg)', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

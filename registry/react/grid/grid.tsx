'use client';

import {
  Grid as GridPrimitive,
  useGridContext,
  type GridProps as PrimitiveProps,
  type LayoutItem,
} from '@noir-ui/grid-react';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { GridPlaceholder } from '@/registry/react/grid-placeholder/grid-placeholder';

export interface GridProps extends Omit<PrimitiveProps, 'children'> {
  children?: ReactNode | ((item: LayoutItem) => ReactNode);
}

function ReadingOrder({ children }: Pick<GridProps, 'children'>) {
  const { layout } = useGridContext();
  if (typeof children === 'function') {
    return layout.map((item) => (
      <Fragment key={item.id}>{children(item)}</Fragment>
    ));
  }

  const items = new Map<string, ReactNode>();
  const other: ReactNode[] = [];
  Children.forEach(children, (child) => {
    if (isValidElement<{ id?: string }>(child) && child.props.id)
      items.set(child.props.id, child);
    else other.push(child);
  });
  return [
    ...layout.map(({ id }) => <Fragment key={id}>{items.get(id)}</Fragment>),
    ...other,
  ];
}

export function Grid({
  children,
  className,
  placeholder = <GridPlaceholder />,
  ...props
}: GridProps) {
  return (
    <GridPrimitive
      {...props}
      className={['bg-(--grid-bg)', className].filter(Boolean).join(' ')}
      placeholder={placeholder}
    >
      <ReadingOrder>{children}</ReadingOrder>
    </GridPrimitive>
  );
}

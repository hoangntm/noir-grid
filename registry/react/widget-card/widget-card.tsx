import type { ReactNode } from 'react';
import { DragHandle } from '@/registry/react/drag-handle/drag-handle';
import { GridItem } from '@/registry/react/grid-item/grid-item';
import { ResizeHandles } from '@/registry/react/resize-handle/resize-handle';

export function WidgetCard({
  id,
  title,
  children,
  actions,
  className,
}: {
  id: string;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <GridItem id={id} label={title} handle className={className}>
      <div className="flex h-full min-w-0 flex-col overflow-auto">
        <header className="flex min-h-10 items-center gap-2 border-b border-(--grid-line) px-2.5">
          <DragHandle />
          <h2 className="min-w-0 flex-1 text-sm font-semibold">{title}</h2>
          {actions}
        </header>
        <div className="p-3 text-sm">{children}</div>
      </div>
      <ResizeHandles />
    </GridItem>
  );
}

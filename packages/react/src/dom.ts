import type { CSSProperties, HTMLAttributes } from 'react';
import type {
  GridEngine,
  GridSnapshot,
  LayoutItem,
  PixelRect,
} from '@noir-ui/grid-core';

export function pixels({ left, top, width, height }: PixelRect): CSSProperties {
  return {
    position: 'absolute',
    left: 0,
    top: 0,
    width,
    height,
    transform: `translate3d(${left}px, ${top}px, 0)`,
  };
}

export function place(
  engine: GridEngine,
  snapshot: GridSnapshot,
  item: LayoutItem,
): CSSProperties {
  const { cols, gapX, gapY, rowHeight, measured } = snapshot.metrics;
  if (measured) return pixels(engine.toPixels(item));
  const { x, y, w, h } = item;
  return {
    position: 'absolute',
    insetInlineStart: `calc(${(100 * x) / cols}% + ${(x * gapX) / cols}px)`,
    top: y * (rowHeight + gapY),
    width: `calc(${(100 * w) / cols}% - ${((cols - w) * gapX) / cols}px)`,
    height: h * rowHeight + (h - 1) * gapY,
  };
}

export function mergeProps<P extends HTMLAttributes<HTMLElement>>(
  base: P,
  user?: P,
): P {
  if (!user) return base;
  const result = { ...base, ...user };
  if (base.className)
    result.className = user.className
      ? `${base.className} ${user.className}`
      : base.className;
  if (base.style) result.style = { ...user.style, ...base.style };
  for (const key in base) {
    const first = user[key];
    const second = base[key];
    if (
      key.startsWith('on') &&
      typeof first === 'function' &&
      typeof second === 'function'
    ) {
      result[key] = ((event: { defaultPrevented: boolean }) => {
        first(event);
        if (!event.defaultPrevented) second(event);
      }) as P[typeof key];
    }
  }
  return result;
}

const itemSelector = '[data-grid-item]';

function itemNodes(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(itemSelector),
  ).filter((item) => item.closest('[data-grid]') === container);
}

export function findItem(container: HTMLElement, id: string) {
  return itemNodes(container).find((item) => item.dataset.gridId === id);
}

export const itemRoot = (node: Element | null) =>
  node?.closest<HTMLElement>(itemSelector);

export function focusItem(container: HTMLElement, id: string) {
  const item = id ? findItem(container, id) : null;
  const target =
    item?.tabIndex === 0
      ? item
      : item?.querySelector<HTMLElement>('[data-grid-drag-handle]:enabled');
  (target ?? container).focus({ preventScroll: true });
  target?.scrollIntoView?.({ block: 'nearest' });
}

export function afterRemoval(
  container: HTMLElement,
  removed: readonly string[],
) {
  const focused = itemRoot(container.ownerDocument.activeElement);
  if (!focused || !removed.includes(focused.dataset.gridId!)) return;
  const order = itemNodes(container);
  const index = order.indexOf(focused);
  if (index < 0) return;
  return (
    order
      .slice(index + 1)
      .concat(order.slice(0, index).reverse())
      .find((item) => !removed.includes(item.dataset.gridId!))?.dataset
      .gridId ?? ''
  );
}

export function position({ x, y, w, h }: LayoutItem) {
  return `x:${x} y:${y} · w:${w} h:${h}`;
}

export const hidden: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
};

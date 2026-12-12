'use client';

import type { PointerEvent as ReactPointerEvent } from 'react';
import type {
  GridEngine,
  LayoutItem,
  StartInteraction,
} from '@noir-ui/grid-core';
import type { Runtime } from './grid.js';
import { hasModifiers } from './dom.js';

function scrollParent(container: HTMLElement): HTMLElement {
  const view = container.ownerDocument.defaultView!;
  for (let node = container.parentElement; node; node = node.parentElement) {
    const { overflowX, overflowY } = view.getComputedStyle(node);
    const scrollable = /^(auto|scroll|overlay)$/;
    if (
      (scrollable.test(overflowX) && node.scrollWidth > node.clientWidth) ||
      (scrollable.test(overflowY) && node.scrollHeight > node.clientHeight)
    )
      return node;
  }
  return (container.ownerDocument.scrollingElement ??
    container.ownerDocument.documentElement) as HTMLElement;
}

function speed(distance: number) {
  return Math.max(0, 48 - Math.max(0, distance)) / 3;
}

function autoScroll(
  node: HTMLElement,
  view: Window,
  { clientX: x, clientY: y }: PointerEvent,
) {
  const viewport =
    node === node.ownerDocument.scrollingElement ||
    node === node.ownerDocument.documentElement;
  const rect = viewport
    ? { left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight }
    : node.getBoundingClientRect();
  const left = node.scrollLeft;
  const top = node.scrollTop;
  node.scrollBy(
    speed(rect.right - x) - speed(x - rect.left),
    speed(rect.bottom - y) - speed(y - rect.top),
  );
  return left !== node.scrollLeft || top !== node.scrollTop;
}

/** Owns input listeners and a single pending animation frame for one press. */
export function startPointer<E extends StartInteraction>(
  runtime: Runtime,
  engine: GridEngine,
  event: ReactPointerEvent<HTMLElement>,
  request: () => E | undefined,
  longPress = false,
  move?: (point: PointerEvent, rect: DOMRect, input: E) => void,
  onDrop?: (item: LayoutItem) => void,
) {
  const { container_: container } = runtime;
  if (
    !container ||
    !event.isPrimary ||
    (event.pointerType === 'mouse' && event.button !== 0) ||
    runtime.stop_ ||
    engine.getInteraction()
  )
    return;
  const pressed = event.target as Element;
  const document = pressed.ownerDocument;
  const view = document.defaultView!;
  const { pointerId, clientX, clientY } = event;
  const touch = event.pointerType === 'touch';
  const ready = (next: Event) =>
    !touch || !longPress || next.timeStamp - event.timeStamp >= 300;
  let input: E | undefined;
  let frame = 0;
  let point = event.nativeEvent;
  const start = container.getBoundingClientRect();
  const scroll = scrollParent(container);
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  pressed.setPointerCapture?.(pointerId);

  function update() {
    const rect = container!.getBoundingClientRect();
    if (move) move(point, rect, input!);
    else
      engine.updateInteraction({
        type: 'pointer',
        dx: point.clientX - clientX - (rect.left - start.left),
        dy: point.clientY - clientY - (rect.top - start.top),
      });
  }

  function tick() {
    frame = 0;
    const moved = autoScroll(scroll, view, point);
    update();
    if (moved && !listeners.signal.aborted)
      frame = view.requestAnimationFrame(tick);
  }

  function stop() {
    listeners.abort();
    view.cancelAnimationFrame(frame);
    if (pressed.hasPointerCapture?.(pointerId))
      pressed.releasePointerCapture(pointerId);
    if (input) {
      // A release after dragging or cancelling must not activate the pressed control.
      const click = (event: MouseEvent) => {
        if (!event.detail) return;
        event.preventDefault();
        event.stopPropagation();
      };
      document.addEventListener('click', click, { capture: true, once: true });
      document.addEventListener(
        'pointerdown',
        () => document.removeEventListener('click', click, true),
        { capture: true, once: true },
      );
    }
  }

  function finish(up?: PointerEvent) {
    if (input && up) {
      point = up;
      update();
    }
    stop();
    runtime.stop_ = undefined;
    if (input) {
      const { item } = engine.endInteraction(!!up);
      if (item) onDrop?.(item);
    }
  }

  document.addEventListener(
    'pointermove',
    (move) => {
      if (move.pointerId !== pointerId) return;
      point = move;
      if (!input) {
        if (
          Math.hypot(move.clientX - clientX, move.clientY - clientY) <
          (touch ? 8 : 4)
        )
          return;
        const start = ready(move) && !engine.getInteraction() && request();
        if (!start || !engine.startInteraction(start)) {
          finish();
          return;
        }
        input = start;
      }
      if (!frame) frame = view.requestAnimationFrame(tick);
    },
    options,
  );
  for (const name of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const) {
    document.addEventListener(
      name,
      (end) => {
        if (end.pointerId === pointerId)
          finish(name === 'pointerup' ? end : undefined);
      },
      options,
    );
  }
  document.addEventListener(
    'keydown',
    (key) => {
      if (key.key === 'Escape' && !hasModifiers(key)) {
        key.preventDefault();
        finish();
      }
    },
    options,
  );
  if (touch && longPress) {
    document.addEventListener(
      'touchmove',
      (move) => {
        if (ready(move) && move.touches.length === 1) move.preventDefault();
      },
      { ...options, passive: false },
    );
  }
  runtime.stop_ = stop;
}

type Point = { x: number; y: number };

interface PointerHooks {
  start(): boolean;
  update(point: Point, delta: Point, bounds: DOMRect): void;
  end(commit: boolean, started: boolean): void;
}

export function isPrimaryPress(event: PointerEvent): boolean {
  return (
    event.isPrimary && (event.pointerType !== 'mouse' || event.button === 0)
  );
}

function scrollAncestor(
  element: HTMLElement,
  view: Window,
): HTMLElement | Window {
  for (
    let node = element.parentElement;
    node && node !== element.ownerDocument.body;
    node = node.parentElement
  ) {
    const { overflowX, overflowY } = view.getComputedStyle(node);
    if (
      (/(auto|scroll|overlay)/.test(overflowY) &&
        node.scrollHeight > node.clientHeight) ||
      (/(auto|scroll|overlay)/.test(overflowX) &&
        node.scrollWidth > node.clientWidth)
    )
      return node;
  }
  return view;
}

function edgeVelocity(point: number, start: number, end: number): number {
  const band = 48;
  const fromStart = point - start;
  const fromEnd = end - point;
  const distance = Math.min(fromStart, fromEnd);
  return distance >= band
    ? 0
    : (fromStart < fromEnd ? -16 : 16) * (1 - Math.max(0, distance) / band);
}

export function trackPointer(
  event: PointerEvent,
  target: HTMLElement,
  container: HTMLElement,
  wholeItem: boolean,
  hooks: PointerHooks,
): () => void {
  const view = container.ownerDocument.defaultView!;
  const controller = new AbortController();
  const { signal } = controller;
  const id = event.pointerId;
  const start = { x: event.clientX, y: event.clientY };
  const initial = container.getBoundingClientRect();
  const threshold = event.pointerType === 'touch' ? 8 : 4;
  const waitForPress = wholeItem && event.pointerType === 'touch';
  let ready = !waitForPress;
  let point = start;
  let previous: Point | undefined;
  let previousBounds: DOMRect | undefined;
  let scroller: HTMLElement | Window | undefined;
  let active = false;
  let frame = 0;
  const touchTimer = waitForPress
    ? view.setTimeout(() => {
        ready = true;
      }, 300)
    : 0;

  function update(): void {
    const bounds = container.getBoundingClientRect();
    if (
      point.x === previous?.x &&
      point.y === previous.y &&
      bounds.left === previousBounds?.left &&
      bounds.top === previousBounds.top &&
      bounds.width === previousBounds.width &&
      bounds.height === previousBounds.height
    )
      return;
    previous = point;
    previousBounds = bounds;
    hooks.update(
      point,
      {
        x: point.x - start.x - (bounds.left - initial.left),
        y: point.y - start.y - (bounds.top - initial.top),
      },
      bounds,
    );
  }

  function scroll(): boolean {
    if (!scroller) return false;
    const viewport = scroller === view;
    const element = viewport
      ? (container.ownerDocument.scrollingElement as HTMLElement)
      : (scroller as HTMLElement);
    if (!element) return false;
    const bounds = viewport
      ? { left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight }
      : element.getBoundingClientRect();
    if (
      point.x < bounds.left - 48 ||
      point.x > bounds.right + 48 ||
      point.y < bounds.top - 48 ||
      point.y > bounds.bottom + 48
    )
      return false;
    const dx = edgeVelocity(point.x, bounds.left, bounds.right);
    const dy = edgeVelocity(point.y, bounds.top, bounds.bottom);
    if (!dx && !dy) return false;
    const { scrollLeft, scrollTop } = element;
    scroller.scrollBy({ left: dx, top: dy, behavior: 'instant' });
    return scrollLeft !== element.scrollLeft || scrollTop !== element.scrollTop;
  }

  function tick(): void {
    frame = 0;
    if (signal.aborted) return;
    const scrolled = scroll();
    update();
    if (scrolled && !signal.aborted) schedule();
  }

  function schedule(): void {
    if (!frame) frame = view.requestAnimationFrame(tick);
  }

  function dispose(): void {
    if (signal.aborted) return;
    controller.abort();
    view.clearTimeout(touchTimer);
    view.cancelAnimationFrame(frame);
    if (target.hasPointerCapture?.(id)) target.releasePointerCapture(id);
  }

  function finish(commit: boolean): void {
    if (signal.aborted) return;
    if (active && commit) update();
    dispose();
    hooks.end(commit, active);
  }

  // Listen on the window as a fallback when capture is unavailable or interrupted.
  view.addEventListener(
    'pointermove',
    (move) => {
      if (move.pointerId !== id) return;
      point = { x: move.clientX, y: move.clientY };
      if (!active) {
        if (Math.hypot(point.x - start.x, point.y - start.y) < threshold)
          return;
        if (!ready || !hooks.start()) {
          finish(false);
          return;
        }
        active = true;
        scroller = scrollAncestor(container, view);
      }
      schedule();
    },
    { signal },
  );
  view.addEventListener(
    'scroll',
    () => {
      if (active) schedule();
    },
    { capture: true, passive: true, signal },
  );
  view.addEventListener(
    'pointerup',
    (up) => {
      if (up.pointerId !== id) return;
      point = { x: up.clientX, y: up.clientY };
      finish(true);
    },
    { signal },
  );
  const cancel = (e: PointerEvent) => {
    if (e.pointerId === id) finish(false);
  };
  view.addEventListener('pointercancel', cancel, { signal });
  target.addEventListener('lostpointercapture', cancel, { signal });
  if (waitForPress) {
    target.addEventListener(
      'touchmove',
      (move) => {
        if (ready && move.cancelable) move.preventDefault();
      },
      { passive: false, signal },
    );
  }
  try {
    target.setPointerCapture?.(id);
  } catch {
    // A synthetic pointer or an element detached during pointerdown cannot capture.
  }
  return dispose;
}

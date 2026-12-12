import { parseHTML } from 'linkedom';
import { act, createElement as h, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createGrid,
  DragHandle,
  Grid,
  GridItem,
  useDropSource,
  useGrid,
  useGridItem,
  type GridOptions,
  type Layout,
  type UseGridProps,
  type UseGridReturn,
} from '../src/index.js';

const layout: Layout = [{ id: 'notes', x: 1, y: 0, w: 2, h: 1 }];
const options: Partial<GridOptions> = { cols: 6, rowHeight: 48 };
let document: Document;
let mount: HTMLElement;
let unmount: (() => void) | undefined;
let measure: (width: number) => void;

beforeEach(() => {
  const { window } = parseHTML(
    '<!doctype html><html><body><main></main></body></html>',
  );
  class ResizeObserver {
    constructor(
      callback: (entries: { contentRect: { width: number } }[]) => void,
    ) {
      measure = (width) => callback([{ contentRect: { width } }]);
    }
    observe() {}
    disconnect() {}
  }
  Object.assign(window, {
    ResizeObserver,
    getComputedStyle: () => ({ direction: 'ltr' }),
  });
  window.requestAnimationFrame = () => 1;
  window.cancelAnimationFrame = () => {};
  document = window.document;
  mount = document.querySelector('main')!;
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(async () => {
  if (unmount) await act(unmount);
  unmount = undefined;
  vi.unstubAllGlobals();
});

describe('useGrid', () => {
  it('syncs controlled options and layouts, uses the latest callbacks, and survives Strict Mode', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const start = vi.fn();
    const end = vi.fn();
    const onBreakpointChange = vi.fn();
    const engine = createGrid();
    const root = createRoot(mount);
    unmount = () => root.unmount();
    let grid: UseGridReturn;
    function Harness(props: UseGridProps) {
      grid = useGrid(props);
      return h(
        Grid,
        { grid, label: 'Schedule' },
        h(GridItem, { id: 'notes', label: 'Notes' }),
      );
    }
    const render = async (props: UseGridProps) =>
      act(() => root.render(h(StrictMode, null, h(Harness, props))));
    const props = { engine, options, layout, onLayoutChange: first };
    await render(props);
    expect(engine.getCols()).toBe(6);
    expect(engine.getItem('notes')?.x).toBe(1);
    expect(first).toHaveBeenCalledTimes(1);
    await render({
      ...props,
      onLayoutChange: second,
      onInteractionStart: start,
      onInteractionEnd: end,
    });
    await act(() => {
      engine.startInteraction({
        id: 'notes',
        kind: 'drag',
        source: 'keyboard',
      });
      engine.updateInteraction({ type: 'step', dx: 1, dy: 0 });
      engine.endInteraction();
    });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith(
      engine.getLayout(),
      expect.objectContaining({
        changedIds: ['notes'],
        fromInteraction: true,
        reason: 'move',
      }),
    );
    expect(start).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'notes' }),
      true,
    );
    expect(grid!.canUndo).toBe(true);
    const echo = second.mock.calls[0]![0];
    await render({ ...props, layout: echo, onLayoutChange: second });
    expect(second).toHaveBeenCalledTimes(1);
    await render({
      ...props,
      layout: echo,
      onBreakpointChange,
      options: {
        ...options,
        breakpoints: [
          { name: 'small', minWidth: 0, cols: 3 },
          { name: 'large', minWidth: 500, cols: 6 },
        ],
      },
    });
    await act(() => measure(400));
    expect(onBreakpointChange).toHaveBeenLastCalledWith('small', 3);
    expect(grid!.snapshot.metrics.containerWidth).toBe(400);
    await act(() => root.unmount());
    unmount = undefined;
    expect(engine.getBreakpoint()).toBe('small');
  });

  it('renders an exact unmeasured server and client snapshot', async () => {
    const tree = h(
      Grid,
      { label: 'Schedule', layout, options: { ...options, dir: 'rtl' } },
      h(
        GridItem,
        { id: 'notes', label: 'Notes', handle: true },
        h(DragHandle, null, 'Move'),
      ),
    );
    const html = renderToString(tree);
    mount.innerHTML = html;
    const before = mount.innerHTML;
    const recoverable = vi.fn();
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    try {
      const root = hydrateRoot(mount, tree, {
        onRecoverableError: recoverable,
      });
      unmount = () => root.unmount();
      await act(async () => {});
      expect(mount.innerHTML).toBe(before);
      expect(
        mount.querySelector('[data-grid]')?.getAttribute('data-grid-measured'),
      ).toBe('false');
      expect(
        mount.querySelector('[data-grid-item]')?.getAttribute('style'),
      ).toContain('inset-inline-start:calc(');
      await act(() => measure(600));
      expect(
        mount.querySelector('[data-grid-item]')?.getAttribute('style'),
      ).toContain('translate3d');
      expect(consoleError).not.toHaveBeenCalled();
      expect(recoverable).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe('useGridItem and useDropSource', () => {
  it('rejects useGridItem outside a grid', () => {
    function Bare() {
      useGridItem('notes');
      return null;
    }
    expect(() => renderToString(h(Bare))).toThrow(
      'useGridItem must be used inside <Grid>',
    );
  });

  it('renders preview geometry and flags and respects static items', async () => {
    const engine = createGrid(options, [
      ...layout,
      { id: 'fixed', x: 5, y: 0, w: 1, h: 1, static: true },
    ]);
    const root = createRoot(mount);
    unmount = () => root.unmount();
    function Item({ id }: { id: string }) {
      const item = useGridItem(id, { label: id });
      return h(
        'div',
        { ...item.rootProps, style: item.style },
        h('button', item.dragHandleProps),
        item.resizeHandles.join(','),
      );
    }
    await act(() =>
      root.render(
        h(
          Grid,
          { engine, label: 'Schedule' },
          h(Item, { id: 'notes' }),
          h(Item, { id: 'fixed' }),
        ),
      ),
    );
    expect(
      mount
        .querySelector('[data-grid-id="fixed"] button')
        ?.hasAttribute('disabled'),
    ).toBe(true);
    expect(mount.querySelector('[data-grid-id="fixed"]')?.textContent).toBe('');
    await act(() => {
      engine.startInteraction({
        kind: 'drag',
        id: 'notes',
        source: 'keyboard',
      });
      engine.updateInteraction({ type: 'step', dx: 1, dy: 0 });
    });
    const notes = mount.querySelector('[data-grid-id="notes"]')!;
    expect(notes.getAttribute('data-lifted')).toBe('true');
    expect(notes.getAttribute('data-grid-position')).toBe('x:2 y:0 · w:2 h:1');
    expect(engine.getItem('notes')?.x).toBe(1);
    await act(() => {
      engine.updateInteraction({ type: 'step', dx: 1, dy: 0 });
      engine.updateInteraction({ type: 'step', dx: 1, dy: 0 });
    });
    expect(notes.getAttribute('data-blocked')).toBe('true');
    expect(
      mount
        .querySelector('[data-grid-placeholder]')
        ?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect(
      mount.querySelector('[data-grid]')?.getAttribute('data-grid-blocked'),
    ).toBe('true');
  });

  it('adds a toolbox item on button activation and emits its callbacks', async () => {
    const onDrop = vi.fn();
    const onSourceDrop = vi.fn();
    const engine = createGrid();
    const root = createRoot(mount);
    unmount = () => root.unmount();
    function Harness() {
      const grid = useGrid({ engine, onDrop });
      const { sourceProps } = useDropSource(
        grid,
        () => ({ id: 'new', w: 1, h: 1 }),
        { onDrop: onSourceDrop },
      );
      return h(
        'section',
        null,
        h('button', sourceProps),
        h(
          Grid,
          { grid, label: 'Schedule' },
          h(GridItem, { id: 'new', label: 'New' }),
        ),
      );
    }
    await act(() => root.render(h(Harness)));
    await act(() => mount.querySelector('button')!.click());
    expect(engine.getItem('new')).toEqual(
      expect.objectContaining({ id: 'new', x: 0, y: 0 }),
    );
    expect(onDrop).toHaveBeenCalledWith(engine.getItem('new'));
    expect(onSourceDrop).toHaveBeenCalledWith(engine.getItem('new'));
    expect(mount.querySelector('[role="status"]')?.textContent).toContain(
      'Added widget',
    );
  });
});

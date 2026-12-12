'use client';

import {
  resolveKeyboardCommand,
  type LayoutItem,
  type ResizeHandle as Direction,
  type StartInteraction,
} from '@noir-ui/grid-core';
import * as React from 'react';
import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type Ref,
} from 'react';
import {
  hasModifiers,
  itemRoot,
  mergeProps,
  pixels,
  place,
  position,
  preventModifiedActivation,
} from './dom.js';
import {
  DEFAULT_DRAG_CANCEL,
  speak,
  speakUpdate,
  useGridState,
} from './grid.js';
import { startPointer } from './pointer.js';

type DataAttributes = Record<`data-${string}`, string | undefined>;
type RootProps = HTMLAttributes<HTMLElement> & DataAttributes;
type ResizeProps = ButtonHTMLAttributes<HTMLElement> & DataAttributes;

export interface UseGridItemOptions {
  handle?: boolean;
  label?: string;
}

export interface UseGridItemReturn {
  item: LayoutItem | undefined;
  style: CSSProperties;
  rootProps: RootProps;
  dragHandleProps: ButtonHTMLAttributes<HTMLButtonElement> & DataAttributes;
  getResizeHandleProps(handle: Direction): ResizeProps;
  resizeHandles: readonly Direction[];
  keyboardResizeHandle: Direction | undefined;
  isDragging: boolean;
  isResizing: boolean;
  isLifted: boolean;
  isStatic: boolean;
  isDisplaced: boolean;
}

const Context = createContext<UseGridItemReturn | null>(null);

export function useGridItemContext(): UseGridItemReturn {
  const value = useContext(Context);
  if (!value)
    throw new Error('useGridItemContext must be used inside <GridItem>');
  return value;
}

export function useGridItem(
  id: string,
  { handle = false, label }: UseGridItemOptions = {},
): UseGridItemReturn {
  const { engine, snapshot, ids, runtime_: runtime } = useGridState();
  const { interaction, options, preview } = snapshot;
  const item = preview.find((candidate) => candidate.id === id);
  const name = label ?? `Widget ${id}`;
  const warned = useRef(false);
  useEffect(() => {
    if (
      process.env.NODE_ENV !== 'production' &&
      item &&
      !label &&
      !warned.current
    ) {
      warned.current = true;
      console.warn(`Grid item "${id}" needs an accessible label.`);
    }
  }, [id, item, label]);

  const active =
    interaction?.id === id && interaction.kind !== 'drop' ? interaction : null;
  const isDragging = active?.kind === 'drag';
  const isResizing = active?.kind === 'resize';
  const isLifted = Boolean(
    active && (active.source === 'keyboard' || runtime.tap_),
  );
  const isStatic = Boolean(item?.static);
  const isDisplaced = Boolean(interaction?.displacedIds.includes(id));
  const canDrag = Boolean(
    item && options.draggable && item.draggable !== false && !isStatic,
  );
  const canResize = Boolean(
    item && options.resizable && item.resizable !== false && !isStatic,
  );
  const resizeHandles = canResize
    ? (item?.resizeHandles ?? options.resizeHandles)
    : [];
  const rootTarget = !handle && (canDrag || canResize);
  const locked = !canDrag && !canResize;
  const keyboardResizeHandle =
    handle && canResize && !canDrag ? (resizeHandles[0] ?? 'se') : undefined;
  const pointerRect =
    active?.source === 'pointer' && !isLifted ? active.rect : null;
  const style: CSSProperties = item
    ? {
        ...(pointerRect ? pixels(pointerRect) : place(engine, snapshot, item)),
        zIndex: active ? 'var(--grid-z-active, 10)' : undefined,
        transition: pointerRect ? 'none' : undefined,
      }
    : {};

  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget || !item) return;
    if (event.currentTarget.tagName === 'BUTTON')
      preventModifiedActivation(event);
    const interaction = engine.getInteraction();
    const lifted = interaction?.id === id && interaction.source === 'keyboard';
    if (interaction && !lifted) return;
    const command = resolveKeyboardCommand(event, {
      lifted,
      dir: engine.getMetrics().dir,
    });
    if (!command) return;
    event.preventDefault();
    if (event.repeat && command.type !== 'step') return;
    switch (command.type) {
      case 'lift':
        if (
          !engine.startInteraction({
            kind: !canDrag && canResize ? 'resize' : 'drag',
            id,
            source: 'keyboard',
          })
        )
          speak(runtime, 'locked', item, { label: name });
        break;
      case 'drop':
      case 'cancel':
        engine.endInteraction(command.type === 'drop');
        break;
      case 'step': {
        const { direction, dx, dy } = command;
        const op = interaction?.kind === 'resize' ? 'resize' : command.op;
        runtime.keyboardResize_ = op === 'resize';
        const result = engine.updateInteraction({ type: 'step', op, dx, dy });
        speakUpdate(runtime, result, item, op, direction);
        break;
      }
    }
  }

  function blur(event: FocusEvent<HTMLElement>) {
    const interaction = engine.getInteraction();
    if (
      event.target === event.currentTarget &&
      interaction?.id === id &&
      interaction.source === 'keyboard' &&
      !runtime.tap_
    )
      engine.endInteraction(false);
  }

  function pointerDown(
    event: PointerEvent<HTMLElement>,
    resize?: Direction,
    whole = false,
  ) {
    if (resize ? !resizeHandles.includes(resize) : !canDrag) return;
    const target = event.target as Element;
    const current = event.currentTarget;
    if (
      whole &&
      (itemRoot(target) !== current ||
        target.closest('[data-grid-drag-handle], [data-grid-resize-handle]'))
    )
      return;
    const selector = runtime.props_.dragCancel ?? DEFAULT_DRAG_CANCEL;
    const cancelled = selector && target.closest(selector);
    if (
      !resize &&
      cancelled &&
      itemRoot(current)?.contains(cancelled) &&
      !cancelled.hasAttribute('data-grid-drag-handle')
    )
      return;
    startPointer(
      runtime,
      engine,
      event,
      () => engine.getItem(id) && interactionRequest('pointer', resize),
      whole,
    );
  }

  function interactionRequest(
    source: 'keyboard' | 'pointer',
    resize?: Direction,
  ): StartInteraction {
    return resize
      ? { kind: 'resize', id, handle: resize, source: 'pointer' }
      : { kind: 'drag', id, source };
  }

  function tap(event: MouseEvent<HTMLElement>, resize?: Direction) {
    if (
      hasModifiers(event) ||
      (resize ? !resizeHandles.includes(resize) : !canDrag)
    )
      return;
    if (!item) return;
    event.stopPropagation();
    const interaction = engine.getInteraction();
    if (interaction) {
      if (
        interaction.id === id &&
        runtime.tap_ &&
        interaction.handle === (resize ?? null)
      )
        engine.endInteraction(true);
      return;
    }
    runtime.tap_ = event.currentTarget;
    if (!engine.startInteraction(interactionRequest('keyboard', resize))) {
      runtime.tap_ = undefined;
      speak(runtime, 'locked', item, { label: name });
    }
  }

  return {
    item,
    style,
    resizeHandles,
    keyboardResizeHandle,
    isDragging,
    isResizing,
    isLifted,
    isStatic,
    isDisplaced,
    rootProps: {
      role: 'group',
      'aria-roledescription': 'widget',
      'aria-label': name,
      'aria-describedby': rootTarget ? ids.instructions : undefined,
      tabIndex: rootTarget ? 0 : locked ? -1 : undefined,
      onKeyDown: !handle || locked ? keyDown : undefined,
      onPointerDown: handle
        ? undefined
        : (event) => pointerDown(event, undefined, true),
      onBlur: blur,
      'data-grid-item': '',
      'data-grid-id': id,
      'data-dragging': String(isDragging),
      'data-resizing': String(isResizing),
      'data-lifted': String(isLifted),
      'data-static': String(isStatic),
      'data-displaced': String(isDisplaced),
      'data-blocked': String(!!active?.blocked),
      'data-grid-position': item && position(item),
      className: 'noir-grid-item',
    },
    dragHandleProps: {
      type: 'button',
      'aria-label': `Move ${name}`,
      'aria-describedby': ids.instructions,
      'aria-pressed': isLifted,
      disabled: !canDrag,
      'aria-disabled': !canDrag || undefined,
      tabIndex: handle ? undefined : -1,
      onPointerDown: (event) => pointerDown(event),
      onKeyDown: keyDown,
      onClick: (event) => tap(event),
      onBlur: blur,
      'data-grid-drag-handle': '',
      style: { touchAction: 'none', cursor: 'grab' },
    },
    getResizeHandleProps(resize) {
      const keyboardTarget = resize === keyboardResizeHandle;
      return {
        type: keyboardTarget ? 'button' : undefined,
        'aria-hidden': keyboardTarget ? undefined : true,
        'aria-label': keyboardTarget ? `Resize ${name}` : undefined,
        'aria-describedby': keyboardTarget ? ids.instructions : undefined,
        'aria-pressed': keyboardTarget ? isLifted : undefined,
        onKeyDown: keyboardTarget ? keyDown : undefined,
        onBlur: keyboardTarget ? blur : undefined,
        onPointerDown: (event) => pointerDown(event, resize),
        onClick: (event) => tap(event, resize),
        'data-grid-resize-handle': resize,
        style: { touchAction: 'none', cursor: `${resize}-resize` },
      };
    },
  };
}

export interface GridItemProps
  extends HTMLAttributes<HTMLDivElement>, UseGridItemOptions {
  id: string;
}

export const GridItem = forwardRef<HTMLDivElement, GridItemProps>(
  function GridItem({ id, handle, label, ...props }, ref) {
    const value = useGridItem(id, { handle, label });
    if (!value.item) return null;
    return (
      <Context.Provider value={value}>
        <div
          {...mergeProps<RootProps>(
            { ...value.rootProps, style: value.style },
            props,
          )}
          ref={ref}
        />
      </Context.Provider>
    );
  },
);

export const DragHandle = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement>
>(function DragHandle(props, ref) {
  const { dragHandleProps } = useGridItemContext();
  return (
    <button
      {...mergeProps<ButtonHTMLAttributes<HTMLButtonElement>>(
        dragHandleProps,
        props,
      )}
      ref={ref}
    />
  );
});

export const ResizeHandle = forwardRef<
  HTMLElement,
  { handle?: Direction } & HTMLAttributes<HTMLElement>
>(function ResizeHandle({ handle, ...props }, ref) {
  const { getResizeHandleProps, resizeHandles, keyboardResizeHandle } =
    useGridItemContext();
  const direction = handle ?? keyboardResizeHandle ?? 'se';
  if (!resizeHandles.includes(direction) && direction !== keyboardResizeHandle)
    return null;
  const { type, ...resize } = getResizeHandleProps(direction);
  const attributes = mergeProps<RootProps>(resize, props);
  if (type)
    return (
      <button {...attributes} type={type} ref={ref as Ref<HTMLButtonElement>} />
    );
  return (
    <div
      {...attributes}
      ref={ref as Ref<HTMLDivElement>}
      aria-hidden="true"
      tabIndex={undefined}
    />
  );
});

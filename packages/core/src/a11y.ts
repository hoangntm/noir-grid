import { freeze } from './primitives.js';
import type { Direction, LayoutItem } from './types.js';

/** Item geometry and accessibility details for a live-region announcement. */
export interface AnnouncementContext {
  label: string;
  col: number;
  row: number;
  w: number;
  h: number;
  displaced: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  op?: 'move' | 'resize';
}

/** Templates used by adapters to announce grid operations. */
export interface Announcements {
  instructions: string;
  lifted(c: AnnouncementContext): string;
  moved(c: AnnouncementContext): string;
  resized(c: AnnouncementContext): string;
  dropped(c: AnnouncementContext): string;
  cancelled(c: AnnouncementContext): string;
  blocked(c: AnnouncementContext): string;
  locked(c: AnnouncementContext): string;
  added(c: AnnouncementContext): string;
  removed(c: AnnouncementContext): string;
}

/** An action resolved from a keyboard event on the active item control. */
export type KeyboardCommand =
  | { type: 'lift' }
  | { type: 'drop' }
  | { type: 'cancel' }
  | {
      type: 'step';
      op: 'move' | 'resize';
      dx: -1 | 0 | 1;
      dy: -1 | 0 | 1;
      direction: 'up' | 'down' | 'left' | 'right';
    };

const position = ({ col, row }: AnnouncementContext) =>
  `column ${col}, row ${row}`;
const size = ({ w, h }: AnnouncementContext) => `${w} by ${h}`;
const placement = (c: AnnouncementContext) => `${position(c)}, ${size(c)}`;

/** Default English announcements and keyboard instructions. */
export const DEFAULT_ANNOUNCEMENTS: Readonly<Announcements> =
  /* @__PURE__ */ freeze<Announcements>({
    instructions:
      'Press Space or Enter to pick up. While picked up, use the arrow keys to move, Shift plus arrow keys to resize, Enter to drop, Escape to cancel.',
    lifted: (c) =>
      `Picked up ${c.label}. Column ${c.col}, row ${c.row}, ${size(c)}.`,
    moved: (c) => `${c.label}, ${placement(c)}.`,
    resized: (c) => `${c.label} resized to ${size(c)}, ${position(c)}.`,
    dropped: (c) =>
      `Dropped ${c.label} at ${placement(c)}.` +
      (c.displaced > 0
        ? ` ${c.displaced} other widget${c.displaced === 1 ? '' : 's'} moved.`
        : ''),
    cancelled: (c) => `Cancelled. ${c.label} returned to ${position(c)}.`,
    blocked: (c) =>
      c.op === 'resize'
        ? `${c.label} cannot be resized further.`
        : `${c.label} cannot move ${c.direction}.`,
    locked: (c) => `${c.label} is locked and cannot be moved.`,
    added: (c) => `Added ${c.label} at ${placement(c)}.`,
    removed: (c) => `Removed ${c.label}.`,
  });

/** Resolve the shared keyboard map, translating visual arrows to logical cell deltas. */
export function resolveKeyboardCommand(
  e: {
    key: string;
    shiftKey: boolean;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
  },
  state: { lifted: boolean; dir: Direction },
): KeyboardCommand | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  if (e.key === ' ' || e.key === 'Enter')
    return { type: state.lifted ? 'drop' : 'lift' };
  if (!state.lifted) return null;
  const end = state.dir === 'rtl' ? -1 : 1;
  const start = state.dir === 'rtl' ? 1 : -1;
  const op = e.shiftKey ? 'resize' : 'move';
  switch (e.key) {
    case 'Escape':
      return { type: 'cancel' };
    case 'ArrowLeft':
      return { type: 'step', op, dx: start, dy: 0, direction: 'left' };
    case 'ArrowRight':
      return { type: 'step', op, dx: end, dy: 0, direction: 'right' };
    case 'ArrowUp':
      return { type: 'step', op, dx: 0, dy: -1, direction: 'up' };
    case 'ArrowDown':
      return { type: 'step', op, dx: 0, dy: 1, direction: 'down' };
    default:
      return null;
  }
}

/** Build an announcement context with one-based logical coordinates and optional overrides. */
export function announcementContext(
  item: LayoutItem,
  label: string,
  extra?: Partial<AnnouncementContext>,
): AnnouncementContext {
  return {
    label,
    col: item.x + 1,
    row: item.y + 1,
    w: item.w,
    h: item.h,
    displaced: 0,
    ...extra,
  };
}

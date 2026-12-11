import { fail, record } from './errors.js';
import { copyItem, validateItem } from './layout.js';
import { cells } from './options.js';
import { orderedRecord, reconcile, transferLayouts } from './responsive.js';
import type { Authored } from './responsive.js';
import type {
  Breakpoint,
  GridOptions,
  NormalizeIssue,
  ResponsiveLayouts,
  SerializedLayout,
} from './types.js';

/** Current serialized layout format version. */
export const SERIALIZED_VERSION = 1;

export function serialize(
  authored: ResponsiveLayouts,
  breakpoints: readonly Breakpoint[],
  includeData: boolean,
): SerializedLayout {
  const entries: [string, SerializedLayout['layouts'][string]][] = [];
  for (const { name, cols } of breakpoints) {
    const items = authored[name];
    if (items)
      entries.push([
        name,
        { cols, items: items.map((item) => copyItem(item, includeData, true)) },
      ]);
  }
  return { version: SERIALIZED_VERSION, layouts: orderedRecord(entries) };
}

function invalid(): never {
  return fail('INVALID_SERIALIZED');
}

type Migration = (input: Record<string, unknown>) => Record<string, unknown>;
// Each published prior version gets a migration from that version to the next.
const migrations: Partial<Record<number, Migration>> = {};

function readSerialized(input: unknown): SerializedLayout {
  if (!record(input) || !cells(input.version)) invalid();
  const version = input.version;
  if (version > SERIALIZED_VERSION) fail('UNSUPPORTED_VERSION', { version });
  let current = input;
  for (let v = version; v < SERIALIZED_VERSION; v++) {
    const next = migrations[v];
    if (!next) invalid();
    current = next(current);
  }
  const { layouts } = current;
  if (!record(layouts)) invalid();
  for (const name of Object.keys(layouts)) {
    const value = layouts[name];
    if (
      !name ||
      !record(value) ||
      !cells(value.cols) ||
      !Array.isArray(value.items)
    )
      invalid();
  }
  // The envelope is checked here; restore validates individual items in the accepted layouts.
  return current as unknown as SerializedLayout;
}

/** Validate the current version or migrate an older persisted layout to it. */
export function migrateSerialized(input: unknown): SerializedLayout {
  const parsed = readSerialized(input);
  try {
    for (const { items } of Object.values(parsed.layouts)) {
      for (const item of items) validateItem(item);
    }
  } catch {
    invalid();
  }
  return parsed;
}

/** Check whether a value has the current serialized layout format. */
export function isSerializedLayout(input: unknown): input is SerializedLayout {
  try {
    migrateSerialized(input);
    return true;
  } catch {
    return false;
  }
}

export function restoreLayouts(
  input: unknown,
  breakpoints: readonly Breakpoint[],
  options: GridOptions,
  issues: NormalizeIssue[],
): Authored {
  const { layouts } = readSerialized(input);
  const keys = Object.keys(layouts).sort();
  const fallback =
    options.breakpoints === null && !Object.hasOwn(layouts, 'default')
      ? keys.sort((a, b) => {
          const left = layouts[a]!.cols;
          const right = layouts[b]!.cols;
          return (
            Math.abs(left - options.cols) - Math.abs(right - options.cols) ||
            right - left
          );
        })[0]
      : undefined;
  const authored = transferLayouts(
    layouts,
    breakpoints,
    options,
    issues,
    fallback,
  );
  if (Object.keys(authored).length === 0)
    fail('INVALID_SERIALIZED', { reason: 'noUsableLayouts' });
  reconcile(authored, breakpoints, options, issues);
  return authored;
}

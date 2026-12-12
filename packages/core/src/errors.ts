import { freeze } from './primitives.js';
import type { GridErrorCode } from './types.js';

/** Error with a stable code and optional machine-readable context. */
export class GridError extends Error {
  override readonly name = 'GridError';
  readonly code: GridErrorCode;
  readonly details: Readonly<Record<string, unknown>> | undefined;

  constructor(
    code: GridErrorCode,
    message: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.code = code;
    this.details = details && freeze({ ...details });
  }
}

/** Identify grid errors, optionally matching a specific error code. */
export function isGridError(e: unknown, code?: GridErrorCode): e is GridError {
  return e instanceof GridError && (code === undefined || e.code === code);
}

export function describe(code: string): string {
  return code[0] + code.slice(1).toLowerCase().replaceAll('_', ' ');
}

export function fail(
  code: GridErrorCode,
  details?: Readonly<Record<string, unknown>>,
): never {
  throw new GridError(code, describe(code), details);
}

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

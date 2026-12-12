import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import {
  ErrorCode,
  NgtscProgram,
  formatDiagnostics,
  ngErrorCode,
  readConfiguration,
} from '@angular/compiler-cli';
import ts from 'typescript';

const { options, errors } = readConfiguration('tsconfig.json');
const program = new NgtscProgram(
  [resolve('test/fixtures/missing-drop-source-label.ts')],
  options,
  ts.createCompilerHost(options),
);
const diagnostics = [
  ...errors,
  ...program.getTsSemanticDiagnostics(),
  ...program.getNgSemanticDiagnostics(),
];
assert.equal(diagnostics.length, 1, formatDiagnostics(diagnostics));
assert.equal(
  diagnostics[0].code,
  ngErrorCode(ErrorCode.MISSING_REQUIRED_INPUTS),
);
assert.match(String(diagnostics[0].messageText), /noirDropSourceLabel/);

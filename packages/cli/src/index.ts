#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { add, diff, init, list, reportError } from './commands.js';
import { helpText } from './help.js';
import { CliError, isFramework } from './project.js';

const globals = {
  cwd: { type: 'string' },
  registry: { type: 'string' },
  yes: { type: 'boolean', short: 'y' },
  silent: { type: 'boolean' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;
const flags = {
  framework: { type: 'string' },
  components: { type: 'string' },
  css: { type: 'string' },
  force: { type: 'boolean' },
  overwrite: { type: 'boolean' },
  path: { type: 'string' },
  'dry-run': { type: 'boolean' },
  'no-install': { type: 'boolean' },
  'exit-code': { type: 'boolean' },
} as const;
const commands = {
  init: ['framework', 'components', 'css', 'force'],
  add: ['overwrite', 'path', 'dry-run', 'no-install'],
  diff: ['exit-code'],
  list: ['framework'],
} as const;

function parse() {
  try {
    return parseArgs({
      options: { ...globals, ...flags },
      allowPositionals: true,
    });
  } catch (error) {
    throw new CliError(
      2,
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function main() {
  const {
    values,
    positionals: [command, ...items],
  } = parse();
  const { version } = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  if (values.version || values.help || command === undefined) {
    if (!values.silent)
      process.stdout.write((values.version ? version : helpText) + '\n');
    return;
  }
  if (
    command !== 'init' &&
    command !== 'list' &&
    command !== 'add' &&
    command !== 'diff'
  ) {
    throw new CliError(2, 'Unknown command ' + command);
  }
  const allowed: readonly string[] = commands[command];
  for (const [flag, value] of Object.entries(values)) {
    if (!Object.hasOwn(globals, flag) && !allowed.includes(flag)) {
      throw new CliError(2, '--' + flag + ' is unavailable for ' + command);
    }
    if (value === '')
      throw new CliError(2, '--' + flag + ' requires a non-empty value');
  }
  if (values.framework && !isFramework(values.framework))
    throw new CliError(2, 'Expected --framework react or angular');
  if (
    (command === 'diff' && items.length > 1) ||
    ((command === 'init' || command === 'list') && items.length)
  ) {
    throw new CliError(2, 'Too many arguments for ' + command);
  }
  if (
    values.json &&
    command !== 'list' &&
    command !== 'diff' &&
    !(command === 'add' && values['dry-run'])
  ) {
    throw new CliError(2, '--json requires list, diff, or add --dry-run');
  }
  const options = {
    ...values,
    cwd: resolve(values.cwd ?? process.cwd()),
    version,
  };
  if (command === 'init') await init(options);
  else if (command === 'add') await add(options, items);
  else if (command === 'list') await list(options);
  else process.exitCode = await diff(options, items[0]);
}

try {
  await main();
} catch (error) {
  process.exitCode = reportError(error);
}

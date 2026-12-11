interface Edit {
  prefix: ' ' | '-' | '+';
  line: string;
}

const lines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

// At each edit distance, keep the farthest matching position on each diagonal.
function myers(before: string[], after: string[]): Edit[] {
  const diagonal = new Map<number, number>([[1, 0]]);
  const trace: Map<number, number>[] = [];
  for (let distance = 0; distance <= before.length + after.length; distance++) {
    // Keep memory bounded on unusually large, entirely unrelated files.
    if (distance > 1024) {
      return [
        ...before.map((line) => ({ prefix: '-' as const, line })),
        ...after.map((line) => ({ prefix: '+' as const, line })),
      ];
    }
    trace.push(new Map(diagonal));
    for (let k = -distance; k <= distance; k += 2) {
      let x = nextX(diagonal, k, distance);
      let y = x - k;
      while (x < before.length && y < after.length && before[x] === after[y]) {
        x++;
        y++;
      }
      diagonal.set(k, x);
      if (x === before.length && y === after.length)
        return backtrack(trace, before, after);
    }
  }
  return [];
}

function goesDown(
  diagonal: Map<number, number>,
  k: number,
  distance: number,
): boolean {
  return (
    k === -distance ||
    (k !== distance &&
      (diagonal.get(k - 1) ?? -1) < (diagonal.get(k + 1) ?? -1))
  );
}

function nextX(
  diagonal: Map<number, number>,
  k: number,
  distance: number,
): number {
  return goesDown(diagonal, k, distance)
    ? (diagonal.get(k + 1) ?? 0)
    : (diagonal.get(k - 1) ?? 0) + 1;
}

function backtrack(
  trace: Map<number, number>[],
  before: string[],
  after: string[],
): Edit[] {
  const edits: Edit[] = [];
  let x = before.length;
  let y = after.length;
  for (let distance = trace.length - 1; distance >= 0; distance--) {
    const k = x - y;
    const previousK = goesDown(trace[distance]!, k, distance) ? k + 1 : k - 1;
    const previousX = trace[distance]!.get(previousK) ?? 0;
    const previousY = previousX - previousK;
    while (x > previousX && y > previousY) {
      edits.push({ prefix: ' ', line: before[--x]! });
      y--;
    }
    if (distance > 0) {
      if (x === previousX) edits.push({ prefix: '+', line: after[--y]! });
      else edits.push({ prefix: '-', line: before[--x]! });
    }
  }
  return edits.reverse();
}

export function unifiedDiff(
  path: string,
  local: string,
  registry: string,
): string {
  if (local === registry) return '';
  const edits = myers(lines(local), lines(registry));
  const hunks: { from: number; to: number }[] = [];
  for (const [index, edit] of edits.entries()) {
    if (edit.prefix === ' ') continue;
    const from = Math.max(0, index - 3);
    const to = Math.min(edits.length, index + 4);
    const last = hunks.at(-1);
    if (last && from <= last.to) last.to = to;
    else hunks.push({ from, to });
  }
  const output = ['--- a/' + path, '+++ b/' + path];
  let oldStart = 1;
  let newStart = 1;
  let cursor = 0;
  for (const { from, to } of hunks) {
    for (; cursor < from; cursor++) {
      if (edits[cursor]!.prefix !== '+') oldStart++;
      if (edits[cursor]!.prefix !== '-') newStart++;
    }
    const hunk = edits.slice(from, to);
    const oldCount = hunk.filter((edit) => edit.prefix !== '+').length;
    const newCount = hunk.filter((edit) => edit.prefix !== '-').length;
    output.push(
      `@@ -${oldStart - Number(oldCount === 0)},${oldCount} +${newStart - Number(newCount === 0)},${newCount} @@`,
    );
    for (const { prefix, line } of hunk) {
      output.push(prefix + line.replace(/\n$/, ''));
      if (!line.endsWith('\n')) output.push('\\ No newline at end of file');
    }
    cursor = to;
    oldStart += oldCount;
    newStart += newCount;
  }
  return output.join('\n') + '\n';
}

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const url = 'http://127.0.0.1:4322';
const grid = (page: Page) =>
  page.getByRole('region', { name: 'Dashboard widgets' });
const activity = (page: Page) =>
  page.getByRole('group', { name: 'Activity', exact: true });
const move = (page: Page) =>
  page.getByRole('button', { name: 'Move Activity', exact: true });
const resize = (page: Page) =>
  activity(page).locator('[data-grid-resize-handle="se"]');

async function bounds(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Expected a visible widget control');
  return box;
}

async function drag(page: Page, locator: Locator, dx: number, dy: number) {
  const box = await bounds(locator);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

async function desktop(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  await expect(grid(page)).toHaveAttribute('data-grid-measured', 'true');
  await expect(grid(page)).toHaveAttribute('data-grid-breakpoint', 'lg');
  return ((await bounds(grid(page))).width + 18) / 12;
}

test('pointer drag commits a move while a subthreshold handle click lifts', async ({
  page,
}) => {
  const pitch = await desktop(page);
  await drag(page, move(page), pitch, 0);
  await expect(activity(page)).toHaveAttribute(
    'data-grid-position',
    'x:1 y:0 · w:4 h:2',
  );
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Dropped Activity at column 2, row 1, 4 by 2.',
  );
  await move(page).click();
  await expect(activity(page)).toHaveAttribute('data-lifted', 'true');
  await expect(page.locator('[data-grid-placeholder]')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
});

test('pointer resize commits the snapped southeast edges', async ({ page }) => {
  const pitch = await desktop(page);
  await drag(page, resize(page), pitch, 80);
  await expect(activity(page)).toHaveAttribute(
    'data-grid-position',
    'x:0 y:0 · w:5 h:3',
  );
  await expect(page.getByRole('status')).toHaveText(
    'Dropped Activity at column 1, row 1, 5 by 3.',
  );
});

test('Escape cancels a pointer drag even when released on its handle', async ({
  page,
}) => {
  const pitch = await desktop(page);
  const box = await bounds(move(page));
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + pitch, y, { steps: 8 });
  await expect(activity(page)).toHaveAttribute('data-dragging', 'true');
  await page.mouse.move(x, y);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
  await expect(activity(page)).toHaveAttribute(
    'data-grid-position',
    'x:0 y:0 · w:4 h:2',
  );
  await expect(page.getByRole('status')).toHaveText(
    'Cancelled. Activity returned to column 1, row 1.',
  );
});

test('keyboard move, resize, blocked feedback and commit retain focus', async ({
  page,
}) => {
  await desktop(page);
  const handle = move(page);
  await handle.focus();
  await handle.press('Space');
  await handle.press('ArrowLeft');
  await expect(activity(page)).toHaveAttribute('data-blocked', 'true');
  await expect(grid(page)).toHaveAttribute('data-grid-blocked', 'true');
  await expect(page.getByRole('status')).toHaveText(
    'Activity cannot move left.',
  );
  await handle.press('ArrowRight');
  await expect(activity(page)).toHaveAttribute('data-blocked', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Activity, column 2, row 1, 4 by 2.',
  );
  await handle.press('Shift+ArrowRight');
  await expect(page.getByRole('status')).toHaveText(
    'Activity resized to 5 by 2, column 2, row 1.',
  );
  await handle.press('ArrowDown');
  await handle.press('Enter');
  await expect(handle).toBeFocused();
  await expect(grid(page).locator('[data-grid-item]').first()).toHaveAttribute(
    'data-grid-id',
    'checklist',
  );
  await expect(activity(page)).toHaveAttribute(
    'data-grid-position',
    'x:1 y:1 · w:5 h:2',
  );
  await expect(page.getByRole('status')).toHaveText(
    'Dropped Activity at column 2, row 2, 5 by 2.',
  );
});

test('touch tap-to-place moves and resizes without dragging', async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const page = await context.newPage();
    const pitch = await desktop(page);
    await move(page).tap();
    const board = await bounds(grid(page));
    await page.touchscreen.tap(board.x + pitch * 3 - 9, board.y + 70);
    await expect(activity(page)).toHaveAttribute(
      'data-grid-position',
      'x:1 y:0 · w:4 h:2',
    );
    await move(page).tap();
    await expect(activity(page)).toHaveAttribute('data-lifted', 'false');

    await resize(page).tap();
    await expect(activity(page)).toHaveAttribute('data-lifted', 'true');
    await page.touchscreen.tap(board.x + pitch * 5.4, board.y + 200);
    await expect(activity(page)).toHaveAttribute(
      'data-grid-position',
      'x:1 y:0 · w:5 h:3',
    );
    await resize(page).tap();
    await expect(activity(page)).toHaveAttribute('data-lifted', 'false');

    await move(page).tap();
    await page.getByRole('heading', { level: 1 }).tap();
    await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
    await expect(page.getByRole('status')).toHaveText(
      'Cancelled. Activity returned to column 2, row 1.',
    );
  } finally {
    await context.close();
  }
});

test('a container breakpoint change preserves the authored layout and DOM order', async ({
  page,
}) => {
  const pitch = await desktop(page);
  await drag(page, move(page), pitch, 0);
  await page.setViewportSize({ width: 640, height: 900 });
  await expect(grid(page)).toHaveAttribute('data-grid-breakpoint', 'sm');
  await expect(activity(page)).toHaveAttribute(
    'data-grid-position',
    'x:0 y:0 · w:4 h:2',
  );
  await expect(grid(page).locator('[data-grid-item]')).toHaveCount(3);
  const ids = await grid(page)
    .locator('[data-grid-item]')
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-grid-id')),
    );
  expect(ids).toEqual(['activity', 'checklist', 'handoff']);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(grid(page)).toHaveAttribute('data-grid-breakpoint', 'lg');
  await expect(activity(page)).toHaveAttribute(
    'data-grid-position',
    'x:1 y:0 · w:4 h:2',
  );
});

test('toolbox, removal, persistence and layout history use their browser entry points', async ({
  page,
}) => {
  await desktop(page);
  const add = page.getByRole('button', { name: 'Add notes widget' });
  await add.press('Enter');
  const notes = page.getByRole('group', { name: 'Notes 1', exact: true });
  await expect(notes).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Move Notes 1', exact: true }),
  ).toBeFocused();
  await expect(page.getByRole('status')).toContainText('Added notes widget');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(notes).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(notes).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('noir-grid-dashboard')),
    )
    .toContain('notes-1');
  await page.reload();
  await expect(notes).toBeVisible();
  await page.getByRole('button', { name: 'Remove Notes 1' }).click();
  await expect(notes).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Removed Notes 1.');
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('noir-grid-dashboard')),
    )
    .not.toContain('notes-1');
});

test('pointer drop from the toolbox creates only one widget', async ({
  page,
}) => {
  const pitch = await desktop(page);
  const source = page.getByRole('button', { name: 'Add notes widget' });
  const button = await bounds(source);
  const board = await bounds(grid(page));
  await drag(
    page,
    source,
    board.x + pitch * 9 - button.x - button.width / 2,
    board.y + 310 - button.y - button.height / 2,
  );
  await expect(
    page.getByRole('group', { name: 'Notes 1', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('group', { name: 'Notes 2', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Added notes widget');
});

test('the React dashboard has zero serious or critical axe violations', async ({
  page,
}) => {
  await desktop(page);
  const scan = new AxeBuilder({ page });
  const initial = await scan.analyze();
  await move(page).press('Space');
  await expect(activity(page)).toHaveAttribute('data-lifted', 'true');
  const lifted = await new AxeBuilder({ page }).analyze();
  const severity = new Set(['serious', 'critical']);
  expect(
    [...initial.violations, ...lifted.violations].filter(({ impact }) =>
      severity.has(impact ?? ''),
    ),
  ).toEqual([]);
});

test('server markup matches hydrated unmeasured markup and hydration reports no errors', async ({
  browser,
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (entry) => {
    if (
      entry.type() === 'error' ||
      /hydrat|server.rendered/i.test(entry.text())
    )
      errors.push(entry.text());
  });
  const noJs = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const server = await noJs.newPage();
    await server.goto(url);
    const html = await grid(server).evaluate((node) => node.outerHTML);
    expect(html).toContain('data-grid-measured="false"');
    expect(html).toContain('inset-inline-start:calc(');

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      // Keep the post-hydration DOM unmeasured until it can be compared with the SSR HTML.
      window.ResizeObserver = class {
        observe() {
          Reflect.set(window, 'dashboardHydrated', true);
        }
        disconnect() {}
        unobserve() {}
      };
    });
    await page.goto(url);
    await page.waitForFunction(
      () => Reflect.get(window, 'dashboardHydrated') === true,
    );
    const hydrated = await grid(page).evaluate((node) => node.outerHTML);
    expect(hydrated).toBe(html);
    expect(errors).toEqual([]);
  } finally {
    await noJs.close();
  }
});

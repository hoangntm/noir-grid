import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { AxeResults } from 'axe-core';

const require = createRequire(import.meta.url);
const grid = (page: Page) =>
  page.getByRole('region', { name: 'Dashboard widgets' });
const activity = (page: Page) => page.getByRole('group', { name: 'Activity' });
const move = (page: Page) =>
  page.getByRole('button', { name: 'Move Activity' });
const resize = (page: Page) =>
  activity(page).locator('[data-grid-resize-handle="se"]');

async function openDashboard(page: Page): Promise<void> {
  await page.goto('/');
  await expect(grid(page)).toHaveAttribute('data-grid-measured', 'true');
  await expect(grid(page)).toHaveAttribute('data-grid-breakpoint', 'lg');
}

async function bounds(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) throw new Error('Expected a rendered bounding box');
  return box;
}

async function drag(
  page: Page,
  target: Locator,
  dx: number,
  dy: number,
): Promise<void> {
  const { x, y, width, height } = await bounds(target);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 10 });
  await page.mouse.up();
}

test('drags and resizes the widget with the pointer', async ({ page }) => {
  await openDashboard(page);
  const initial = await bounds(activity(page));
  await drag(page, move(page), 108, 72);
  await expect(page.getByRole('status')).toHaveText(
    'Dropped Activity at column 2, row 2, 4 by 2.',
  );
  await expect(page.locator('body')).toHaveCSS('cursor', 'auto');
  expect((await bounds(activity(page))).x).toBeGreaterThan(initial.x + 60);
  await drag(page, resize(page), 108, 0);
  await expect(page.getByRole('status')).toHaveText(
    /Dropped Activity .* 5 by 2/,
  );
  expect((await bounds(activity(page))).width).toBeGreaterThan(
    initial.width + 60,
  );
});

test('moves, resizes and restores focus with the keyboard', async ({
  page,
}) => {
  await openDashboard(page);
  await move(page).focus();
  await page.keyboard.press('Space');
  await expect(move(page)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByRole('status')).toHaveText(
    /Activity resized to 5 by 2/,
  );
  const readingOrder = () =>
    grid(page)
      .locator('[data-grid-item]')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-grid-id')),
      );
  expect(await readingOrder()).toEqual(['activity', 'notes', 'reference']);
  await page.keyboard.press('Enter');
  await expect(move(page)).toBeFocused();
  await expect(page.getByRole('status')).toHaveText(
    /Dropped Activity .* 5 by 2/,
  );
  await expect.poll(readingOrder).toEqual(['activity', 'reference', 'notes']);
});

test('cancels a keyboard lift on the first Tab and stays idle on the second', async ({
  page,
}) => {
  await openDashboard(page);
  const notes = page.getByRole('button', { name: 'Move Notes', exact: true });
  await notes.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Remove Notes' }),
  ).toBeFocused();
  await expect(notes).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Cancelled. Notes returned to column 6, row 1.',
  );
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Remove Notes' }),
  ).not.toBeFocused();
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
});

test('commits a tap-to-place move with Enter and resizes with clicks', async ({
  page,
}) => {
  await openDashboard(page);
  const box = await bounds(grid(page));
  const pitch = (box.width + 16) / 12;
  await move(page).click();
  await expect(activity(page)).toHaveAttribute('data-lifted', 'true');
  await page.mouse.click(box.x + 2.5 * pitch, box.y + 138);
  await expect(page.getByRole('status')).toHaveText(
    /Activity, column 2, row 2, 4 by 2/,
  );
  await expect(move(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(activity(page)).toHaveAttribute('data-lifted', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Dropped Activity at column 2, row 2, 4 by 2.',
  );
  await resize(page).click();
  await page.mouse.click(box.x + 5.5 * pitch, box.y + 180);
  await expect(page.getByRole('status')).toHaveText(
    /Activity resized to 5 by 2/,
  );
  await resize(page).click();
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
});

test.describe('touch input', () => {
  test.use({ hasTouch: true });

  test('taps a handle, destination and handle again to place a widget', async ({
    page,
  }) => {
    await openDashboard(page);
    const box = await bounds(grid(page));
    const pitch = (box.width + 16) / 12;
    await move(page).tap();
    await expect(move(page)).toHaveAttribute('aria-pressed', 'true');
    await page.touchscreen.tap(box.x + 2.5 * pitch, box.y + 138);
    await move(page).tap();
    await expect(page.getByRole('status')).toHaveText(
      'Dropped Activity at column 2, row 2, 4 by 2.',
    );
  });
});

test('announces a blocked keyboard step and clears it on Escape', async ({
  page,
}) => {
  await openDashboard(page);
  await move(page).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('status')).toHaveText(
    'Activity cannot move left.',
  );
  await expect(grid(page)).toHaveAttribute('data-grid-blocked', 'true');
  await expect(activity(page)).toHaveAttribute('data-blocked', 'true');
  await expect(activity(page)).toContainText('blocked');
  await expect(grid(page).locator('[data-grid-placeholder]')).toHaveAttribute(
    'data-blocked',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(grid(page)).toHaveAttribute('data-grid-blocked', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Cancelled. Activity returned to column 1, row 1.',
  );
});

test('animates only transforms and honors reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openDashboard(page);
  await expect(grid(page)).toHaveAttribute('data-grid-transitions', 'true');
  await expect(activity(page)).toHaveCSS('transition-property', 'transform');
  await expect(activity(page)).toHaveCSS('transition-duration', '0.18s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(activity(page)).toHaveCSS('transition-duration', '0s');
});

test('styles pointer drag and resize, showing blocked hatching in forced colors', async ({
  page,
}) => {
  await openDashboard(page);
  const harness = async (target: Locator) => {
    const { x, y, width, height } = await bounds(target);
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2, y + height / 2 + 12);
    return { x: x + width / 2, y: y + height / 2 };
  };
  const shadow =
    'rgba(17, 20, 24, 0.04) 0px 1px 0px 0px, rgba(17, 20, 24, 0.22) 0px 12px 32px -8px';
  const start = await harness(move(page));
  await expect(activity(page)).toHaveAttribute('data-dragging', 'true');
  await expect(activity(page)).toHaveCSS('box-shadow', shadow);
  await expect(move(page)).toHaveCSS('cursor', 'grabbing');
  await expect(page.locator('body')).toHaveCSS('cursor', 'grabbing');

  await page.mouse.move(start.x, start.y + 216);
  await expect(activity(page)).toHaveAttribute('data-blocked', 'true');
  await expect(activity(page)).toHaveCSS('border-top-color', 'rgb(75, 83, 92)');
  await expect(activity(page)).toHaveCSS('border-top-style', 'dashed');
  await expect(move(page)).toHaveCSS('cursor', 'not-allowed');
  await expect(page.locator('body')).toHaveCSS('cursor', 'not-allowed');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect
    .poll(() =>
      activity(page).evaluate((element) => {
        const hatch = getComputedStyle(element, '::before');
        return {
          image: hatch.backgroundImage,
          adjust: hatch.forcedColorAdjust,
        };
      }),
    )
    .toEqual({
      image: expect.stringMatching(
        /repeating-linear-gradient.*GrayText|repeating-linear-gradient.*rgb\(/i,
      ),
      adjust: 'none',
    });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('body')).toHaveCSS('cursor', 'auto');
  await expect(move(page)).toHaveCSS('cursor', 'grab');

  await page.emulateMedia({ forcedColors: 'none' });
  await harness(resize(page));
  await expect(activity(page)).toHaveAttribute('data-resizing', 'true');
  await expect(activity(page)).toHaveCSS('box-shadow', shadow);
  await page.mouse.up();
});

test('switches breakpoints and retains the authored desktop layout', async ({
  page,
}) => {
  await openDashboard(page);
  const desktop = await bounds(activity(page));
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(grid(page)).toHaveAttribute('data-grid-breakpoint', 'sm');
  await expect(grid(page)).toHaveCSS('--grid-cols', '4');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(grid(page)).toHaveAttribute('data-grid-breakpoint', 'lg');
  expect(await bounds(activity(page))).toEqual(desktop);
});

test('adds from the toolbox and restores focus after a removal', async ({
  page,
}) => {
  await openDashboard(page);
  const add = page.getByRole('button', { name: 'Add note' });
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Move Note 1', exact: true }),
  ).toBeFocused();
  await expect(page.getByRole('status')).toHaveText(/Added note/);
  await page.getByRole('button', { name: 'Remove Note 1' }).click();
  await expect(page.getByRole('group', { name: 'Note 1' })).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Removed Note 1.');
  await expect(page.getByRole('group', { name: 'Reference' })).toBeFocused();
});

test('drops a widget from the toolbox and restores the saved layout', async ({
  page,
}) => {
  await openDashboard(page);
  const add = page.getByRole('button', { name: 'Add note' });
  const sourceBox = await bounds(add);
  const box = await bounds(grid(page));
  const dx = box.x + box.width - 120 - sourceBox.x - sourceBox.width / 2;
  const dy = box.y + 170 - sourceBox.y - sourceBox.height / 2;
  await drag(page, add, dx, dy);
  await expect(page.getByRole('status')).toHaveText(/Added note/);
  await expect(page.getByRole('group', { name: 'Note 1' })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('noir-grid-dashboard')),
    )
    .toContain('note-1');
  await openDashboard(page);
  await expect(page.getByRole('group', { name: 'Note 1' })).toBeVisible();
});

test('serves widget markup and hydrates in place without Zone.js or hydration errors', async ({
  page,
  request,
}) => {
  const response = await request.get('/');
  expect(response.ok()).toBe(true);
  const html = await response.text();
  expect(html).toMatch(/data-grid-measured="false"/);
  expect(html).toMatch(/data-grid-id="activity"/);
  expect(html).toMatch(/inset-inline-start:\s*calc\(/);
  expect(html).toMatch(/ngh="/);

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (notice) => {
    if (notice.type() === 'error' || /NG05\d{2}/.test(notice.text()))
      errors.push(notice.text());
  });
  const zoneRequests: string[] = [];
  page.on('request', (req) => {
    if (/zone(?:\.min)?\.js/.test(req.url())) zoneRequests.push(req.url());
  });
  // Attach a marker to the parsed SSR host before deferred application scripts run.
  await page.route('/', async (route) => {
    const original = await route.fetch();
    const body = (await original.text()).replace(
      '</ui-app>',
      '</ui-app><script>window.ssrWidget = document.querySelector("[data-grid-id=activity]")</script>',
    );
    await route.fulfill({ response: original, body });
  });
  await openDashboard(page);
  expect(
    await page.evaluate(() => {
      const app = window as Window & { Zone?: unknown; ssrWidget?: Element };
      return {
        zoneless: app.Zone === undefined,
        reused:
          app.ssrWidget === document.querySelector('[data-grid-id=activity]'),
      };
    }),
  ).toEqual({ zoneless: true, reused: true });
  await move(page).focus();
  await page.keyboard.press('Space');
  await expect(move(page)).toHaveAttribute('aria-pressed', 'true');
  expect(zoneRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('has zero serious or critical axe violations at rest and when lifted', async ({
  page,
}) => {
  await openDashboard(page);
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const scan = () =>
    page.evaluate(async () => {
      const app = window as Window & { axe?: { run(): Promise<AxeResults> } };
      if (!app.axe) throw new Error('axe did not load');
      const { violations } = await app.axe.run();
      return violations
        .filter(({ impact }) => impact === 'serious' || impact === 'critical')
        .map(({ id, impact, nodes }) => ({
          id,
          impact,
          targets: nodes.map((node) => node.target),
        }));
    });
  expect(await scan()).toEqual([]);
  await move(page).focus();
  await page.keyboard.press('Space');
  await expect(move(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await scan()).toEqual([]);
});

import { expect, test } from '@playwright/test';
import type { CDPSession, Locator, Page } from '@playwright/test';

const grid = (page: Page) => page.getByRole('region', { name: 'Gesture grid' });
const whole = (page: Page) => page.getByRole('group', { name: 'Whole item' });
const scroll = (page: Page) => page.locator('[data-scroll-fixture]');
const fixtureURL = '/?interaction-fixture';

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) throw new Error('Expected visible element');
  return result;
}

async function openFixture(page: Page) {
  await page.goto(fixtureURL);
  await expect(grid(page)).toHaveAttribute('data-grid-measured', 'true');
}

function touch(
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
  point?: { x: number; y: number },
) {
  return cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: point ? [point] : [],
  });
}

test('drops explicit direction and uses inherited geometry and keyboard direction', async ({
  page,
}) => {
  await openFixture(page);
  const rtl = await box(whole(page));
  await page.getByRole('button', { name: 'Use inherited direction' }).click();
  await expect
    .poll(async () => (await box(whole(page))).x)
    .toBeLessThan(rtl.x - 100);
  await whole(page).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('status')).toHaveText(
    /Whole item, column 3, row 2/,
  );
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Inherit RTL and set LTR' }).click();
  const ltr = await box(whole(page));
  await page.getByRole('button', { name: 'Use inherited direction' }).click();
  await expect
    .poll(async () => (await box(whole(page))).x)
    .toBeGreaterThan(ltr.x + 100);
  await whole(page).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('status')).toHaveText(
    /Whole item, column 1, row 2/,
  );
});

test('renders an explicit toolbox name on the server and skips the resize button when tabbing', async ({
  page,
  request,
}) => {
  const response = await request.get(fixtureURL);
  expect(response.ok()).toBe(true);
  expect(await response.text()).toMatch(/aria-label="Add Sample"/);
  await openFixture(page);
  await expect(page.getByRole('button', { name: 'Add Sample' })).toHaveText(
    'Sample content',
  );
  const resize = whole(page).locator('[data-grid-resize-handle="se"]');
  await expect(resize).toHaveAttribute('aria-hidden', 'true');
  await expect(resize).toHaveAttribute('tabindex', '-1');
  await whole(page).focus();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('group', { name: 'Root resize only' }),
  ).toBeFocused();
});

test('resizes keyboard-only widgets from their root or native handle and announces locked widgets', async ({
  page,
}) => {
  await openFixture(page);
  const status = page.getByRole('status');
  const root = page.getByRole('group', { name: 'Root resize only' });
  await root.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(status).toHaveText(/Root resize only resized to 1 by 2/);
  await page.keyboard.press('Space');
  await expect(status).toHaveText(/Dropped Root resize only .* 1 by 2/);

  const button = page.getByRole('button', {
    name: 'Resize Handle resize only',
  });
  expect(await button.evaluate((element) => element.tagName)).toBe('BUTTON');
  await button.focus();
  await page.keyboard.press('Space');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(status).toHaveText(/Handle resize only resized to 2 by 2/);
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(status).toHaveText(/Cancelled\. Handle resize only returned/);
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  await expect(status).toHaveText(/Dropped Handle resize only .* 1 by 2/);
  await expect(button).toBeFocused();
  await button.evaluate((element: HTMLButtonElement) => element.click());
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await button.evaluate((element: HTMLButtonElement) => element.click());
  await expect(button).toHaveAttribute('aria-pressed', 'false');

  const locked = page.getByRole('group', { name: 'Locked' });
  await expect(locked).toHaveAttribute('tabindex', '-1');
  await locked.focus();
  await page.keyboard.press('Space');
  await expect(status).toHaveText('Locked is locked and cannot be moved.');
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
});

test('cancels a lost capture, restores layout, and accepts another drag', async ({
  page,
}) => {
  await openFixture(page);
  const original = await box(whole(page));
  const pointer = await whole(page).evaluateHandle((element) => {
    const result = { id: 0 };
    element.addEventListener(
      'pointerdown',
      (event) => {
        result.id = (event as PointerEvent).pointerId;
      },
      { once: true },
    );
    return { element, result };
  });
  const x = original.x + 30;
  const y = original.y + 30;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 54);
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'true');
  expect(
    await pointer.evaluate(({ element, result }) =>
      element.hasPointerCapture(result.id),
    ),
  ).toBe(true);
  await pointer.evaluate(({ element, result }) =>
    element.releasePointerCapture(result.id),
  );
  await page.mouse.move(x, y + 55);
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
  await page.mouse.up();
  expect(
    await pointer.evaluate(({ element, result }) =>
      element.hasPointerCapture(result.id),
    ),
  ).toBe(false);
  expect(await box(whole(page))).toEqual(original);
  await expect(page.getByRole('status')).toHaveText(
    /Cancelled\. Whole item returned/,
  );

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 68);
  await page.mouse.up();
  await expect(page.getByRole('status')).toHaveText(
    /Dropped Whole item .* row 3/,
  );
});

test('cancels a lift from the second handle on first Tab and restores that handle after commit', async ({
  page,
}) => {
  await openFixture(page);
  const second = page
    .getByRole('button', { name: 'Move Multiple handles' })
    .nth(1);
  await second.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'true');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Widget action' }),
  ).toBeFocused();
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Cancelled. Multiple handles returned to column 2, row 11.',
  );
  await page.keyboard.press('Tab');
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');

  await second.focus();
  await second.evaluate((element) => {
    const scrollIntoView = element.scrollIntoView.bind(element);
    element.scrollIntoView = (options) => {
      element.setAttribute('data-restored-focus', 'true');
      scrollIntoView(options);
    };
  });
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute('data-restored-focus', 'true');
  await expect(page.getByRole('status')).toHaveText(
    /Dropped Multiple handles .* row 10/,
  );
});

test.describe('touch drag', () => {
  test.use({ hasTouch: true });

  test('starts a handle drag at 8 px and cancels on pointercancel', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    const dashboard = page.getByRole('region', { name: 'Dashboard widgets' });
    await expect(dashboard).toHaveAttribute('data-grid-measured', 'true');
    const handle = page.getByRole('button', { name: 'Move Activity' });
    const widget = page.getByRole('group', { name: 'Activity' });
    const original = await box(widget);
    const target = await box(handle);
    const { x, y } = {
      x: Math.round(target.x + target.width / 2),
      y: Math.round(target.y + target.height / 2),
    };
    const cdp = await context.newCDPSession(page);
    await touch(cdp, 'touchStart', { x, y });
    await touch(cdp, 'touchMove', { x: x + 7, y });
    await expect(dashboard).toHaveAttribute('data-grid-interacting', 'false');
    await touch(cdp, 'touchMove', { x: x + 8, y });
    await expect(dashboard).toHaveAttribute('data-grid-interacting', 'true');
    await touch(cdp, 'touchMove', { x: x + 108, y });
    await expect
      .poll(async () => (await box(widget)).x)
      .toBeCloseTo(original.x + 108);
    await touch(cdp, 'touchCancel');
    await expect(dashboard).toHaveAttribute('data-grid-interacting', 'false');
    await expect(page.getByRole('status')).toHaveText(
      /Cancelled\. Activity returned/,
    );
    expect(await box(widget)).toEqual(original);
  });

  test('scrolls on early whole-item motion and compensates edge scrolling after a long press', async ({
    page,
    context,
  }) => {
    await openFixture(page);
    const cdp = await context.newCDPSession(page);
    const original = await box(whole(page));
    const x = Math.round(original.x + original.width / 2);
    const y = Math.round(original.y + original.height / 2);
    await touch(cdp, 'touchStart', { x, y });
    for (const dy of [20, 50, 90])
      await touch(cdp, 'touchMove', { x, y: y - dy });
    await expect
      .poll(() => scroll(page).evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
    await touch(cdp, 'touchEnd');

    await page.reload();
    await expect(grid(page)).toHaveAttribute('data-grid-measured', 'true');
    const container = await box(scroll(page));
    const edge = Math.round(container.y + container.height - 26);
    await touch(cdp, 'touchStart', { x, y });
    // The adapter uses a real 300 ms long-press timer before taking over touch scrolling.
    await page.waitForTimeout(325);
    await touch(cdp, 'touchMove', { x, y: edge });
    await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'true');
    await expect
      .poll(() => scroll(page).evaluate((element) => element.scrollTop))
      .toBeGreaterThan(20);
    await expect
      .poll(async () => (await box(whole(page))).y)
      .toBeCloseTo(original.y + edge - y, 0);
    await touch(cdp, 'touchEnd');
    await expect(page.getByRole('status')).toHaveText(/Dropped Whole item/);
  });
});

import { expect, test, type Page } from '@playwright/test';

const url = 'http://127.0.0.1:4322/interaction-fixture';
const grid = (page: Page) => page.getByRole('region', { name: 'Test widgets' });

async function openFixture(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  await expect(grid(page)).toHaveAttribute('data-grid-measured', 'true');
}

for (const mode of ['Whole', 'Handle'] as const) {
  test(`${mode}-item resize-only widgets use plain and shifted arrows to resize`, async ({
    page,
  }) => {
    await openFixture(page);
    const name = `${mode} resize`;
    const item = grid(page).getByRole('group', { name, exact: true });
    const target =
      mode === 'Whole'
        ? item
        : item.getByRole('button', { name: `Resize ${name}` });
    if (mode === 'Handle') {
      await expect(
        item.getByRole('button', { name: `Move ${name}` }),
      ).toBeDisabled();
      await expect(target).toHaveAttribute('type', 'button');
    }

    await target.focus();
    await page.keyboard.press('Space');
    await expect(item).toHaveAttribute('data-resizing', 'true');
    await expect(item).toHaveAttribute('data-dragging', 'false');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(page.locator('[data-grid-dimensions]')).toHaveText('w:3 h:2');
    await expect(page.getByRole('status')).toContainText(
      `${name} resized to 3 by 2`,
    );
    await page.keyboard.press('Enter');
    await expect(target).toBeFocused();
    await expect(item).toHaveAttribute('data-lifted', 'false');
    await expect(page.getByRole('status')).toContainText(`Dropped ${name}`);

    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Escape');
    await expect(item).toHaveAttribute(
      'data-grid-position',
      mode === 'Whole' ? 'x:4 y:0 · w:3 h:2' : 'x:0 y:3 · w:3 h:2',
    );
    await expect(page.getByRole('status')).toContainText(
      `Cancelled. ${name} returned`,
    );
  });
}

test('fully locked widgets stay outside the tab order and announce attempted activation', async ({
  page,
}) => {
  await openFixture(page);
  const locked = grid(page).getByRole('group', { name: 'Locked' });
  await expect(locked).toHaveAttribute('tabindex', '-1');
  await locked.focus();
  await page.keyboard.press('Space');
  await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
  await expect(page.getByRole('status')).toHaveText(
    'Locked is locked and cannot be moved.',
  );
});

test('whole-item touch drag waits for a long press and recovers from a native touch cancel', async ({
  browser,
}) => {
  const context = await browser.newContext({ hasTouch: true });
  try {
    const page = await context.newPage();
    await openFixture(page);
    const cdp = await context.newCDPSession(page);
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
      x?: number,
      y?: number,
    ) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x === undefined ? [] : [{ x, y: y! }],
      });
    const item = grid(page).getByRole('group', { name: 'Touch surface' });
    const box = (await item.boundingBox())!;
    const x = Math.round(box.x + 24);
    const y = Math.round(box.y + 42);
    const pitch = ((await grid(page).boundingBox())!.width + 16) / 8;
    const nextGesture = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );

    await touch('touchStart', x, y);
    await touch('touchMove', x + pitch, y);
    await touch('touchEnd');
    await nextGesture();
    await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
    await expect(item).toHaveAttribute(
      'data-grid-position',
      'x:0 y:0 · w:2 h:2',
    );

    await touch('touchStart', x, y);
    await new Promise((resolve) => setTimeout(resolve, 400));
    await touch('touchMove', x + pitch, y);
    await expect(item).toHaveAttribute(
      'data-grid-position',
      'x:1 y:0 · w:2 h:2',
    );
    await touch('touchCancel');
    await nextGesture();
    await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
    await expect(item).toHaveAttribute(
      'data-grid-position',
      'x:0 y:0 · w:2 h:2',
    );
    await expect(page.getByRole('status')).toHaveText(
      'Cancelled. Touch surface returned to column 1, row 1.',
    );

    await touch('touchStart', x, y);
    await new Promise((resolve) => setTimeout(resolve, 400));
    await touch('touchMove', x + pitch, y);
    await expect(item).toHaveAttribute('data-dragging', 'true');
    await touch('touchEnd');
    await expect(grid(page)).toHaveAttribute('data-grid-interacting', 'false');
    await expect(item).toHaveAttribute(
      'data-grid-position',
      'x:1 y:0 · w:2 h:2',
    );
  } finally {
    await context.close();
  }
});

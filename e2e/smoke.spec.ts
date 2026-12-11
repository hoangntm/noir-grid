import { expect, test } from '@playwright/test';

test('serves the coming-soon page from the production build', async ({
  page,
}) => {
  const viewportWidth = 768;
  await page.setViewportSize({ width: viewportWidth, height: 850 });
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('noir-grid — Coming soon');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Coming soon',
  );
  await expect(
    page.getByRole('link', { name: 'View source on GitHub' }),
  ).toHaveAttribute('href', 'https://github.com/hoangntm/noir-grid');
  await expect(page.locator('script')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    viewportWidth,
  );
});

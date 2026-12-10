const { test, expect } = require('@playwright/test');

test('app boots and renders the dashboard shell', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/');
  await page.waitForTimeout(1500);
  await expect(page.locator('#app')).toBeVisible();
  expect(errors).toEqual([]);
});

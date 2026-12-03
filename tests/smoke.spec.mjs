import { test, expect } from '@playwright/test';

test('SweMaps loads and key UI works', async ({ page }) => {
  await page.goto('/?v=test');
  await expect(page.locator('#app')).toBeVisible();
  await expect(page.locator('#map')).toBeVisible();
  await expect(page.locator('#hud-total')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#live-pulse')).toBeVisible();
  await expect(page.locator('#global-search')).toBeVisible();

  // Theme toggle
  await page.locator('#theme-toggle').click();
  await expect(page.locator('body')).toHaveClass(/dark/);

  // Shortcuts modal
  await page.locator('#shortcuts-btn').click();
  await expect(page.locator('#shortcuts-modal')).toBeVisible();
  await page.keyboard.press('Escape');

  // Live pulse toggle
  await page.locator('#live-pulse').check();
  await expect(page.locator('#live-pulse-status')).toContainText(/På/);
});

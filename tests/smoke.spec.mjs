import { test, expect } from '@playwright/test';

test('SweMaps loads and key UI works', async ({ page }) => {
  // Seed first-visit flags so onboarding/whatsnew modals don't intercept clicks.
  await page.addInitScript(() => {
    localStorage.setItem('swemaps.onboarded', '1');
    localStorage.setItem('swemaps.whatsnew.2026.12.04-mega', '1');
  });
  await page.goto('/?v=test');
  await expect(page.locator('#app')).toBeVisible();
  await expect(page.locator('#map')).toBeVisible();
  await expect(page.locator('#hud-total')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#live-pulse')).toBeVisible();
  await expect(page.locator('#global-search')).toBeVisible();
  await expect(page.locator('#near-me')).toBeVisible();
  await expect(page.locator('#radius-filter')).toBeVisible();
  await expect(page.locator('#lang-toggle')).toBeVisible();

  // Belt & braces: close any modal that still appeared (Escape closes topmost first)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape').catch(() => {});

  // Theme toggle
  await page.locator('#theme-toggle').click();
  await expect(page.locator('body')).toHaveClass(/dark/);

  // Shortcuts modal
  await page.locator('#shortcuts-btn').click();
  await expect(page.locator('#shortcuts-modal')).toBeVisible();
  await page.keyboard.press('Escape');

  // Live pulse toggle
  await page.locator('#live-pulse').check();
  await expect(page.locator('#live-pulse-status')).toContainText(/På|On/);

  // Language toggle (cycles SV -> EN -> DE -> NO -> FI -> SV)
  await page.locator('#lang-toggle').click();
  await expect(page.locator('#lang-toggle')).toHaveText(/^(EN|DE|NO|FI|SV)$/);

  // Stats
  await page.locator('#stats-toggle').click();
  await expect(page.locator('#stats-panel')).toBeVisible();

  // Watch favorites toggle exists
  await expect(page.locator('#watch-favs')).toBeVisible();
  await expect(page.locator('#clear-broken-favs')).toBeVisible();
});

test('Language toggle is reversible (SV -> EN -> SV)', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('swemaps.onboarded', '1');
    localStorage.setItem('swemaps.whatsnew.2026.12.04-mega', '1');
  });
  await page.goto('/?v=test');
  const tag = page.locator('[data-i18n="brand.tag"]');
  await expect(tag).toBeVisible();
  const original = await tag.textContent();

  // SV -> EN
  await page.locator('#lang-toggle').click();
  await expect(tag).not.toHaveText(original);
  const english = await tag.textContent();
  expect(english).not.toBe(original);

  // EN -> DE -> NO -> FI -> SV must restore the original markup text
  for (let i = 0; i < 4; i++) await page.locator('#lang-toggle').click();
  await expect(tag).toHaveText(original);
});

test('Huts layer loads OSM cabins', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('swemaps.onboarded', '1');
    localStorage.setItem('swemaps.whatsnew.2026.12.04-mega', '1');
    localStorage.setItem('swemaps.huts', '0'); // start off so the toggle loads it
  });
  await page.goto('/?v=test');
  await expect(page.locator('#toggle-huts')).toBeVisible();
  await page.locator('#toggle-huts').check();
  await expect(page.locator('#hud-huts')).not.toHaveText('0', { timeout: 30000 });
});

test('Permalink restores language, layers and broken-filter', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('swemaps.onboarded', '1');
    localStorage.setItem('swemaps.whatsnew.2026.12.04-mega', '1');
  });
  await page.goto('/?v=test&lang=en&layers=sw&broken=0');
  await expect(page.locator('[data-i18n="brand.tag"]')).toHaveText("Sweden's cameras on the map");
  await expect(page.locator('#toggle-traffic')).not.toBeChecked();
  await expect(page.locator('#toggle-safety')).toBeChecked();
  await expect(page.locator('#toggle-webcam')).toBeChecked();
  await expect(page.locator('#hide-broken')).not.toBeChecked();
});

test('Explorer lists cameras in view', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('swemaps.onboarded', '1');
    localStorage.setItem('swemaps.whatsnew.2026.12.04-mega', '1');
  });
  await page.goto('/?v=test');
  await expect(page.locator('#hud-total')).not.toHaveText('0', { timeout: 25000 });
  await page.locator('#explorer-toggle').click();
  await expect(page.locator('#explorer')).toBeVisible();
  await expect(page.locator('#explorer-list > *').first()).toBeVisible({ timeout: 15000 });
});

test('No critical accessibility violations', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('swemaps.onboarded', '1');
    localStorage.setItem('swemaps.whatsnew.2026.12.04-mega', '1');
  });
  await page.goto('/?v=test');
  await expect(page.locator('#hud-total')).toBeVisible({ timeout: 20000 });
  await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' });
  const violations = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  });
  const critical = violations.filter(v => v.impact === 'critical');
  expect(critical, JSON.stringify(critical)).toEqual([]);
});

test('Permalink keeps radius param', async ({ page }) => {
  await page.goto('/?v=test&r=25');
  await expect(page.locator('#radius-filter')).toHaveValue('25');
});

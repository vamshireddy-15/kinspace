import { expect, test } from '@playwright/test';

test('landing preview and FAQ are honest, interactive and responsive', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Life, better together.' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  const heroPhoto = page.getByRole('img', {
    name: 'Friends preparing a meal together in a sunlit apartment',
  });
  await expect(heroPhoto).toBeVisible();
  await expect
    .poll(() => heroPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  await expect(page.getByText('Illustrative preview · no live data')).toBeVisible();
  const preview = page.getByRole('group', { name: 'Explore workspace types' });
  await preview.getByRole('button', { name: 'Travel' }).click();
  await expect(page.getByRole('heading', { name: 'The next getaway' })).toBeVisible();
  await preview.getByRole('button', { name: 'Private IOUs' }).click();
  await expect(page.getByRole('heading', { name: 'Between us' })).toBeVisible();
  await page.getByText('Is Kinspace available to use yet?', { exact: true }).click();
  await expect(
    page.getByText(/The interactive walkthrough on this page uses sample local data only/),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('landing-light.png'), fullPage: true });
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  if (await menuButton.isVisible()) await menuButton.click();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Make room for/ })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Continue with Google|Google sign-in unavailable/ }),
  ).toBeVisible();
});

test('theme defaults to light, persists dark, and migrates system', async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded-legacy-theme')) {
      localStorage.setItem('kinspace.theme', 'system');
      sessionStorage.setItem('seeded-legacy-theme', '1');
    }
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Life, better together.' })).toBeVisible();
  // Legacy "system" preference migrates cleanly to light even under dark OS preference.
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  expect(await page.evaluate(() => localStorage.getItem('kinspace.theme'))).toBe('light');
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  if (await menuButton.isVisible()) await menuButton.click();
  await expect(page.getByRole('button', { name: 'System theme' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Life, better together.' })).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  if (await menuButton.isVisible()) await menuButton.click();
  await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  if (await page.getByRole('button', { name: 'Close navigation menu' }).isVisible()) {
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('landing-dark.png'), fullPage: true });
  if (await menuButton.isVisible()) await menuButton.click();
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});

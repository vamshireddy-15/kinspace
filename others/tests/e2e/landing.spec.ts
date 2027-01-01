import { expect, test } from '@playwright/test';

test('feature cards open their matching walkthrough and section navigation tracks scroll', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const [link, tab] of [
    ['Try travel demo', 'Travel'],
    ['Try living demo', 'Living'],
    ['Try private IOU demo', 'Private IOUs'],
  ] as const) {
    await page.getByRole('link', { name: link, exact: true }).click();
    await expect(
      page
        .getByRole('group', { name: 'Explore workspace types' })
        .getByRole('button', { name: tab, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/#preview$/);
  }
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  if (await nav.isVisible()) {
    await expect(nav.getByRole('link', { name: 'Live preview' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  } else {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link', { name: 'Live preview' }),
    ).toHaveAttribute('aria-current', 'location');
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
  }
  await page.getByRole('link', { name: 'Back to top' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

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
    name: 'Three people preparing vegetables together in a bright kitchen',
  });
  await expect(heroPhoto).toBeVisible();
  await expect
    .poll(() => heroPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  for (const asset of [
    '/images/hero/cafe.webp',
    '/images/features/group-travel.webp',
    '/images/features/shared-living.webp',
    '/images/features/private-iou.webp',
    '/images/auth/balcony.webp',
  ]) {
    const photo = page.locator(`img[src="${asset}"]`);
    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
  }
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

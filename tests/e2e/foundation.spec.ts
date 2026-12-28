import { expect, test } from '@playwright/test';

test('home and nested route work on refresh', async ({ page }) => {
  await page.goto('/foundation');
  await expect(page.getByRole('heading', { name: 'Engineering foundation' })).toBeVisible();
  await page.getByRole('link', { name: 'Check API availability' }).click();
  await expect(page.getByRole('heading', { name: 'API availability' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'API availability' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Worker API responded successfully.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('API routes do not fall through to SPA HTML', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: 'ok', service: 'kinspace-api' });
  for (const path of ['/api', '/api/unknown']) {
    const response = await request.get(path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
    expect(response.status()).toBe(404);
    expect(response.headers()['content-type']).toContain('application/json');
  }
});

test('PWA manifest and hardened service worker are served cleanly', async ({ request }) => {
  const manifestRes = await request.get('/manifest.webmanifest');
  expect(manifestRes.status()).toBe(200);
  const manifest = (await manifestRes.json()) as {
    start_url: string;
    display: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifest.start_url).toBe('/hub');
  expect(manifest.display).toBe('standalone');
  expect(
    manifest.icons.some((icon) => icon.src === '/kinspace-icon.png' && icon.sizes === '512x512'),
  ).toBe(true);

  const swRes = await request.get('/sw.js');
  expect(swRes.status()).toBe(200);
  const swText = await swRes.text();
  expect(swText).toContain("url.pathname.startsWith('/api')");
  expect(swText).toContain("url.pathname.startsWith('/auth/callback')");
  expect(swText).toContain("req.headers.has('authorization')");
  expect(swText).toContain('url.origin !== self.location.origin');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`foundation is usable by keyboard in ${colorScheme} theme`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto('/foundation');
    const logo = page.getByRole('link', { name: 'Kinspace home' });
    const statusLink = page.getByRole('link', { name: 'Check API availability' });
    // First-time visitors always default to light mode regardless of OS color scheme.
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    if (colorScheme === 'dark') {
      await page.getByRole('button', { name: 'Dark theme' }).click();
      await page.reload();
    }
    await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
    await expect(logo.locator('img')).toBeVisible();
    await expect
      .poll(() => logo.locator('img').evaluate((image: HTMLImageElement) => image.currentSrc))
      .toContain(colorScheme === 'dark' ? 'kinspace-logo-dark.svg' : 'kinspace-logo.svg');
    await page.keyboard.press('Tab');
    await expect(logo).toBeFocused();
    await expect(logo).toHaveCSS('outline-style', 'solid');
    expect((await logo.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Light theme' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Dark theme' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(statusLink).toBeFocused();
    await expect(statusLink).toHaveCSS('outline-style', 'solid');
    expect((await statusLink.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${colorScheme}-home.png`) });
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toHaveText('Worker API responded successfully.');
    const retry = page.getByRole('button', { name: 'Check again' });
    await retry.focus();
    await expect(retry).toHaveCSS('outline-style', 'solid');
    expect((await retry.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toHaveText('Worker API responded successfully.');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${colorScheme}-status.png`) });
  });
}

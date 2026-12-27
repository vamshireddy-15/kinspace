import { expect, test } from '@playwright/test';

const validToken = 'AbC_-1234567890123456789012345678901234';

test('signed-out private IOU route redirects and APIs deny access', async ({ page }) => {
  await page.goto('/ious');
  await expect(page).toHaveURL(/\/sign-in$/);
  for (const apiPath of [
    '/api/ious',
    '/api/workspaces/20000000-0000-4000-8000-000000000010/expenses',
    '/api/workspaces/20000000-0000-4000-8000-000000000010/balances',
  ]) {
    const response = await page.request.get(apiPath);
    expect(response.status()).toBe(401);
    expect(response.headers()['cache-control']).toBe('no-store');
  }
});

test('private IOU invite hides details and preserves pending continuation', async ({ page }) => {
  await page.goto('/ious/invite/short');
  await expect(page.getByRole('heading', { name: 'Invalid private IOU link.' })).toBeVisible();

  await page.goto(`/ious/invite/${validToken}`);
  await expect(page.getByRole('heading', { name: 'Accept a private IOU request.' })).toBeVisible();
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: theme + ' theme' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme.toLowerCase());
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.getByRole('button', { name: 'Sign in with Google to review' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(await page.evaluate(() => sessionStorage.getItem('kinspace.pendingIouInvite'))).toBe(
    `/ious/invite/${validToken}`,
  );
});

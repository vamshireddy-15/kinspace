import { expect, test } from '@playwright/test';

const validToken = 'AbC_-1234567890123456789012345678901234';

test('signed-out workspace routes redirect to sign-in and API denies access', async ({ page }) => {
  for (const path of ['/hub', '/workspaces/20000000-0000-4000-8000-000000000010']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole('heading', { name: /Make room for/ })).toBeVisible();
  }
  const response = await page.request.get('/api/workspaces');
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(response.headers()['content-type']).toContain('application/json');

  const travelRes = await page.request.get(
    '/api/workspaces/20000000-0000-4000-8000-000000000010/travel',
  );
  expect(travelRes.status()).toBe(401);
  expect(travelRes.headers()['cache-control']).toBe('no-store');
  expect(travelRes.headers()['content-type']).toContain('application/json');

  for (const path of [
    '/api/workspaces/20000000-0000-4000-8000-000000000010/travel/photos',
    '/api/workspaces/20000000-0000-4000-8000-000000000010/travel/photos/01.webp/30000000-0000-4000-8000-000000000010',
  ]) {
    const galleryRes = await page.request.get(path);
    expect(galleryRes.status()).toBe(401);
    expect(galleryRes.headers()['cache-control']).toBe('no-store');
    expect(galleryRes.headers()['content-type']).toContain('application/json');
  }

  await page.goto('/activity');
  await expect(page).toHaveURL(/\/sign-in$/);
  const dashRes = await page.request.get('/api/dashboard');
  expect(dashRes.status()).toBe(401);
  expect(dashRes.headers()['cache-control']).toBe('no-store');
  expect(dashRes.headers()['content-type']).toContain('application/json');

  const chatRes = await page.request.get(
    '/api/workspaces/20000000-0000-4000-8000-000000000010/chat',
  );
  expect(chatRes.status()).toBe(401);
  expect(chatRes.headers()['cache-control']).toBe('no-store');
  expect(chatRes.headers()['content-type']).toContain('application/json');
});

test('guest claim route hides workspace details and preserves pending claim path', async ({
  page,
}) => {
  await page.goto('/claim-guest/short');
  await expect(page.getByRole('heading', { name: 'Invalid claim link.' })).toBeVisible();

  await page.goto(`/claim-guest/${validToken}`);
  await expect(page.getByRole('heading', { name: 'Claim your guest profile.' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in with Google to review' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(await page.evaluate(() => sessionStorage.getItem('kinspace.pendingClaim'))).toBe(
    `/claim-guest/${validToken}`,
  );
});

test('join invite route hides workspace details, handles invalid links, and preserves pending path', async ({
  page,
}) => {
  await page.goto('/join/short');
  await expect(page.getByRole('heading', { name: 'Invalid invite link.' })).toBeVisible();
  expect(
    (await page.getByRole('link', { name: 'Go home' }).boundingBox())?.height,
  ).toBeGreaterThanOrEqual(44);

  await page.goto(`/join/${validToken}`);
  await expect(
    page.getByRole('heading', { name: 'You’re invited to join a space.' }),
  ).toBeVisible();
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: theme + ' theme' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme.toLowerCase());
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.getByRole('button', { name: 'Sign in with Google to join' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(await page.evaluate(() => sessionStorage.getItem('kinspace.pendingJoin'))).toBe(
    `/join/${validToken}`,
  );
});

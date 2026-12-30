import { expect, test } from '@playwright/test';

test('email form supports both providers and recovery using synthetic auth responses', async ({
  page,
}) => {
  let settingsRequested = false;
  await page.route('https://*.supabase.co/auth/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path.endsWith('/settings')) {
      settingsRequested = true;
      return route.fulfill({
        headers,
        json: {
          external: { google: true, email: true, phone: false, anonymous: false },
          disable_signup: false,
        },
      });
    }
    if (path.endsWith('/recover')) return route.fulfill({ headers, json: {} });
    return route.fulfill({
      headers,
      status: 400,
      json: { code: 'invalid_credentials', message: 'Synthetic rejection' },
    });
  });
  await page.goto('/sign-in');
  await expect(
    page.getByRole('button', { name: /Continue with Google|Google sign-in unavailable/ }),
  ).toBeVisible();
  test.skip(
    !settingsRequested,
    'Requires local or synthetic Vite auth configuration; no live credentials are used.',
  );
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  const accountMode = page.getByRole('group', { name: 'Email account options' });
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(accountMode.getByRole('button', { name: 'Create an account' })).toBeInViewport({
      ratio: 1,
    });
    await expect(page.getByRole('button', { name: 'Sign in with email' })).toBeInViewport({
      ratio: 1,
    });
  }
  await page.getByLabel('Email address').fill('synthetic@example.com');
  await page.getByLabel('Password', { exact: true }).fill('synthetic-wrong-password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await page.getByRole('button', { name: 'Sign in with email' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not sign in');
  await accountMode.getByRole('button', { name: 'Create an account' }).click();
  await expect(page.getByLabel('New password')).toHaveAttribute('minlength', '10');
  await expect(accountMode.getByRole('button', { name: 'Create an account' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await accountMode.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText('If eligible');
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: theme + ' theme' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

test('protected account and onboarding redirect a signed-out visitor', async ({ page }) => {
  for (const path of ['/account', '/onboarding']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole('heading', { name: /Make room for/ })).toBeVisible();
  }
  const response = await page.request.get('/api/me');
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toBe('no-store');
  for (const apiPath of ['/api/me/export?format=json', '/api/me/deletion-check']) {
    const r = await page.request.get(apiPath);
    expect(r.status()).toBe(401);
    expect(r.headers()['cache-control']).toBe('no-store');
  }
});

test('privacy policy and terms pages render accessibly in light and dark themes', async ({
  page,
}) => {
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', {
        name: path === '/privacy' ? 'Privacy Policy' : 'Terms of Service',
      }),
    ).toBeVisible();
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: theme + ' theme' }).click();
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme.toLowerCase());
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
  }
});

test('cancelled callback removes query parameters and offers retry', async ({ page }) => {
  await page.goto('/auth/callback?error=access_denied&error_description=synthetic');
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('alert')).toContainText('Sign-in was cancelled or expired');
  await expect(page.getByText('synthetic')).toHaveCount(0);
});

test('authentication layout is keyboard accessible and fits light/dark viewports', async ({
  page,
}, info) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: /Make room for/ })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#auth-main')).toBeFocused();
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: theme + ' theme' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme.toLowerCase());
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('auth-' + theme.toLowerCase() + '.png'),
      fullPage: true,
    });
  }
});

test('auth fits narrow and tablet widths with readable text and touch controls', async ({
  page,
}, info) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: /Make room for/ })).toBeVisible();
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: theme + ' theme' }).click();
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme.toLowerCase());
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      expect(
        (await page.getByRole('link', { name: 'Back to Kinspace' }).boundingBox())?.height,
      ).toBeGreaterThanOrEqual(44);
      expect((await page.locator('.auth-google').boundingBox())?.height).toBeGreaterThanOrEqual(44);
      const contrast = await page.evaluate(() => {
        const luminance = (value: string) => {
          const rgb = value
            .match(/[0-9.]+/g)
            ?.slice(0, 3)
            .map(Number) ?? [0, 0, 0];
          const linear = rgb.map((v) =>
            v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
          );
          return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
        };
        const p = document.querySelector('.auth-content p')!;
        const a = luminance(getComputedStyle(p).color);
        const b = luminance(getComputedStyle(document.body).backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      if (width === 768 && info.project.name === 'desktop') {
        await page.screenshot({
          path: info.outputPath('tablet-' + theme.toLowerCase() + '.png'),
          fullPage: true,
        });
      }
    }
  }
});

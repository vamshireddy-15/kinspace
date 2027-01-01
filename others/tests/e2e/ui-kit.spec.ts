import { expect, test } from '@playwright/test';

test('quick navigation searches pages, restores focus, and navigates', async ({ page }) => {
  await page.goto('/foundation/ui');
  const trigger = page.getByRole('button', { name: 'Quick navigation' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Jump to a page' });
  const search = dialog.getByRole('searchbox', { name: 'Search pages' });
  await expect(search).toBeFocused();
  await search.fill('nonexistent');
  await expect(dialog.getByRole('status')).toContainText('No matching pages');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await search.fill('forms');
  await expect(dialog.getByRole('link', { name: 'Forms' })).toBeVisible();
  await search.press('Enter');
  await expect(page).toHaveURL(/\/foundation\/ui\/forms$/);
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('component dialog and feedback navigation work', async ({ page }, testInfo) => {
  await page.goto('/foundation/ui');
  await expect(page.getByRole('heading', { name: 'Components', exact: true })).toBeVisible();
  for (const type of ['living', 'travel']) {
    const cover = page.locator(`.workspace-cover-photo img[src="/images/covers/${type}.webp"]`);
    await cover.scrollIntoViewIfNeeded();
    await expect
      .poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
  }
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#app-main')).toBeFocused();
  const task = page.getByRole('checkbox', { name: 'Clean the kitchen' });
  await task.check();
  await expect(page.getByRole('progressbar', { name: 'Weekly chores' })).toHaveAttribute(
    'value',
    '2',
  );
  await task.uncheck();
  await page.getByRole('button', { name: 'Primary', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Local action count: 1');
  const trigger = page.getByRole('button', { name: 'Open dialog' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Dialog preview' });
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(
    true,
  );
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('components.png'), fullPage: true });
  await page.getByRole('link', { name: 'Feedback', exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { name: 'Feedback', exact: true })).toBeVisible();
  await expect(page.getByText('Connection unavailable', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('form validation and local preview are accessible', async ({ page }, testInfo) => {
  await page.goto('/foundation/ui/forms');
  await page.getByRole('button', { name: 'Update preview' }).click();
  const name = page.getByRole('textbox', { name: 'Space name' });
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toHaveText('Enter at least 3 characters.');
  await name.fill('Demo trip');
  await page.getByLabel('Space type').selectOption('travel');
  await page.getByRole('textbox', { name: 'Description' }).fill('Example only');
  await page.getByRole('button', { name: 'Update preview' }).click();
  await expect(page.getByRole('status')).toContainText('Demo trip');
  await expect(page.getByRole('status')).toContainText('Not saved to a server.');
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('forms-dark.png'), fullPage: true });
});

test('AppShell top-right Sun/Moon theme selector defaults to light and persists', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' });
  await page.goto('/foundation/ui');
  const topbar = page.locator('header.app-topbar');
  const themeGroup = topbar.getByRole('group', { name: 'Color theme' });
  await expect(themeGroup).toBeVisible();
  await expect(themeGroup.getByRole('button', { name: 'System theme' })).toHaveCount(0);
  await expect(themeGroup.getByRole('button', { name: 'Light theme' })).toBeVisible();
  await expect(themeGroup.getByRole('button', { name: 'Dark theme' })).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  // Verify top-right placement within the header on both desktop and mobile.
  const headerBox = await topbar.boundingBox();
  const groupBox = await themeGroup.boundingBox();
  expect(headerBox && groupBox).toBeTruthy();
  expect(groupBox!.x + groupBox!.width / 2).toBeGreaterThan(headerBox!.x + headerBox!.width / 2);
  await page.screenshot({ path: testInfo.outputPath('appshell-light.png') });
  await themeGroup.getByRole('button', { name: 'Dark theme' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(themeGroup.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.screenshot({ path: testInfo.outputPath('appshell-dark.png') });
  await themeGroup.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});

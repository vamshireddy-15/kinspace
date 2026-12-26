import { expect, test } from '@playwright/test';

test('component dialog and feedback navigation work', async ({ page }, testInfo) => {
  await page.goto('/foundation/ui');
  await expect(page.getByRole('heading', { name: 'Components', exact: true })).toBeVisible();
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

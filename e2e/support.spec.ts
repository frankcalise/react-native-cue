import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('a direct support link waits for consent, crosses routes and leaves the goal editable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/guide/8f3k29');
  const dialog = page.getByRole('dialog');
  await expect(button(page, 'Show me')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await button(page, 'Show me').click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(dialog).toHaveAccessibleName('Find your tracker');
  await button(page, 'Open Tracker').click();
  await expect(page).toHaveURL(/\/tracker$/);
  await expect(dialog).toHaveAccessibleName('Check your current goal');
  await button(page, 'Next').click();
  await expect(dialog).toHaveAccessibleName('Choose a new goal');
  await button(page, 'Done').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Guide complete')).toBeVisible();
  await button(page, 'Edit goal').click();
  await button(page, '10,000').click();
  await button(page, 'Finish editing').click();
  await expect(page.getByText('10,000 steps')).toBeVisible();
});

test('a warm link can be declined, skipped, and replayed from step one', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Guided support').click();
  await expect(page).toHaveURL(/\/guide\/8f3k29$/);
  await button(page, 'Not now').click();
  await button(page, 'Guided support').click();
  await button(page, 'Show me').click();
  await button(page, 'Skip tour').click();
  await expect(page.getByText('Guide skipped')).toBeVisible();
  await button(page, 'Open support link').click();
  await button(page, 'Show me').click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Find your tracker');
});

test('unknown, incompatible and offline links never launch a fallback tour', async ({
  page,
}) => {
  for (const [id, message] of [
    ['expired', 'This link is unavailable'],
    ['incompatible', 'This guide needs a newer app'],
    ['offline', 'Couldn’t load this guide'],
  ]) {
    await page.goto('/guide/' + id);
    await expect(page.getByText(message)).toBeVisible();
    await expect(button(page, 'Show me')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await button(page, 'Try again').click();
  await expect(button(page, 'Show me')).toBeVisible();
  await page.goto('/guide/expired');
  await button(page, 'Open sample guide').click();
  await expect(button(page, 'Show me')).toBeVisible();
});

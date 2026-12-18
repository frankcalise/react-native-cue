import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('a remote guide waits for real presses and the goal change event', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/guide/8f3k29');
  const dialog = page.getByRole('dialog');
  await expect(button(page, 'Show me')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await button(page, 'Show me').click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(dialog).toHaveAccessibleName('Find your tracker');
  await expect(button(page, 'Open Tracker')).toHaveCount(0);
  await expect(button(page, 'Next')).toHaveCount(0);
  const outside = await page.getByText('All examples', { exact: true }).boundingBox();
  await page.mouse.click(outside!.x + 10, outside!.y + 10);
  await expect(dialog).toHaveAccessibleName('Find your tracker');
  await button(page, 'View Tracker').click();
  await expect(page).toHaveURL(/\/tracker$/);
  await expect(dialog).toHaveAccessibleName('Check your current goal');
  await button(page, 'Next').click();
  await expect(dialog).toHaveAccessibleName('Open the goal editor');
  await expect(button(page, 'Next')).toHaveCount(0);
  await button(page, 'Edit goal').click();
  await expect(dialog).toHaveAccessibleName('Choose a new goal');
  await button(page, '8,000').click();
  await expect(dialog).toHaveAccessibleName('Choose a new goal');
  const finish = page.getByText('Finish editing', { exact: true });
  await expect(finish.evaluate((element) => !!element.closest('[inert]'))).resolves.toBe(true);
  const other = (await finish.boundingBox())!;
  await page.mouse.click(other.x + 10, other.y + 10);
  await expect(dialog).toHaveAccessibleName('Choose a new goal');
  await button(page, '10,000').click();
  await expect(dialog).toHaveAccessibleName('Finish editing');
  await button(page, 'Finish editing').click();
  await expect(dialog).toHaveAccessibleName('Your goal has changed');
  await button(page, 'Done').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Guide complete')).toBeVisible();
  await expect(page.getByText('10,000 steps')).toBeVisible();
  await button(page, 'Edit goal').click();
  await expect(button(page, 'Finish editing')).toBeVisible();
  await expect(dialog).toHaveCount(0);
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

test('keyboard focus cycles between the allowed control and Skip', async ({ page }) => {
  await page.goto('/guide/8f3k29');
  await button(page, 'Show me').click();
  await expect(page.getByRole('dialog')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'View Tracker')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Skip tour')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'View Tracker')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Check your current goal');
  await page.keyboard.press('Escape');
  await expect(button(page, 'Edit goal')).toBeVisible();
});

for (const action of ['View Tracker', 'Open Tracker']) {
  test('support can also allow either button — ' + action, async ({ page }) => {
    await page.goto('/guide/flexible');
    await button(page, 'Show me').click();
    await expect(button(page, 'View Tracker')).toBeVisible();
    await expect(button(page, 'Open Tracker')).toBeVisible();
    await button(page, action).click();
    await expect(page).toHaveURL(/\/tracker$/);
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Check your current goal');
  });
}

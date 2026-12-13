import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('modal contains keyboard focus and shields the highlighted control', async ({ page }) => {
  const trigger = button(page, 'Play intro');
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Next')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Skip tour')).toBeFocused();
  await button(page, 'Next').click();
  await expect(dialog).toHaveAccessibleName('Try a screen handoff');
  const rect = await page.getByText('Screen handoff', { exact: true }).boundingBox();
  await page.mouse.click(rect!.x + 4, rect!.y + 4);
  await expect(dialog).toHaveAccessibleName('Try a screen handoff');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('navigates and reveals offscreen steps in both directions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await button(page, 'Screen handoff').click();
  await button(page, 'Open Tracker').click();
  await button(page, 'Next').click();
  const goal = page.getByText('Daily step goal', { exact: true });
  await expect(goal).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 760, height: 560 });
  await expect(goal).toBeInViewport({ ratio: 1 });
  await button(page, 'Next tour · Personal best').click();
  await expect(page.getByText('12,462 steps')).toBeInViewport({ ratio: 1 });
  await button(page, 'Done').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('persists Skip, separates memory and resets device progress', async ({ page }) => {
  await button(page, 'Director & storage').click();
  await button(page, 'Start unseen').click();
  await button(page, 'Skip tour').click();
  await page.reload();
  await button(page, 'Director & storage').click();
  await button(page, 'Start unseen').click();
  await expect(page.getByText(/All caught up/)).toBeVisible();
  await button(page, 'Memory').click();
  await button(page, 'Start unseen').click();
  await button(page, 'Skip tour').click();
  await button(page, 'Device').click();
  await button(page, 'Reset progress').click();
  await button(page, 'Start unseen').click();
  await button(page, 'Next').click();
  await button(page, 'Done').click();
});

test('loads local JSON, translates content and controls', async ({ page }) => {
  await button(page, 'JSON & languages').click();
  await button(page, 'Español').click();
  await button(page, 'Play tour').click();
  await expect(page.getByText('Un pequeño aviso')).toBeVisible();
  await button(page, 'Siguiente').click();
  await button(page, 'Listo').click();
});

test('supports custom cards, optional motion and live system changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => {
    document.addEventListener('animationstart', (e) => {
      if (e.target instanceof Element && e.target.closest('[role="dialog"]'))
        document.body.dataset.played = 'yes';
    });
  });
  await button(page, 'Style studio').click();
  await expect(page.getByText('Fade & slide with Reanimated')).toBeVisible();
  await button(page, 'Play tour').click();
  await button(page, 'Next').click();
  await expect(page.locator('body')).toHaveAttribute('data-played', 'yes');
  await button(page, 'Done').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByText('Reduced motion is on')).toBeVisible();
  await button(page, 'Custom').click();
  await button(page, 'Play tour').click();
  await expect(page.getByText(/MILESTONE/)).toBeVisible();
  await expect(
    page.getByRole('dialog').evaluate((node) => node.getAnimations({ subtree: true }).length),
  ).resolves.toBe(0);
  await button(page, 'Skip tour').click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.getByText('Fade & slide with Reanimated')).toBeVisible();
});

test('Next keeps the backdrop and input shield mounted on every frame', async ({ page }) => {
  await button(page, 'Play intro').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const sample = await dialog.evaluateHandle((element) => {
    const mask = element.querySelector('svg path');
    const frames: boolean[] = [];
    const state = { frames, done: false };
    function check() {
      frames.push(!!mask?.isConnected && !!element.parentElement?.querySelector('[inert]'));
      if (!state.done) requestAnimationFrame(check);
    }
    check();
    return state;
  });
  await button(page, 'Next').click();
  await expect(dialog).toHaveAccessibleName('Try a screen handoff');
  const frames = await sample.evaluate((state) => {
    state.done = true;
    return state.frames;
  });
  expect(frames).not.toContain(false);
  await button(page, 'Done').click();
  await expect(dialog).toHaveCount(0);
  await expect(button(page, 'Play intro')).toBeFocused();
});

test('compares the animation presets and bypasses them with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await button(page, 'Animations').click();
  await button(page, 'Slow').click();
  await expect(page.getByText('600 ms')).toBeVisible();
  const dialog = page.getByRole('dialog');
  // Observe the whole entrance. A snapshot after Playwright's visibility
  // check can land before the first animation frame or after cleanup on CI.
  const motion = await page.evaluateHandle(() => {
    const events = { starts: 0, durations: [] as number[] };
    document.addEventListener(
      'animationstart',
      (event) => {
        if (event.target instanceof Element && event.target.closest('[role="dialog"]'))
          events.starts++;
      },
      true,
    );
    document.addEventListener(
      'animationend',
      (event) => {
        if (event.target instanceof Element && event.target.closest('[role="dialog"]'))
          events.durations.push(Math.round(event.elapsedTime * 1000));
      },
      true,
    );
    return events;
  });
  let expected = 0;
  for (const preset of ['Fade', 'Slide', 'Scale', 'Instant']) {
    await button(page, preset).click();
    await button(page, 'Play animation').click();
    for (const [title, action] of [
      ['Read the waveform', 'Next'],
      ['Listen back', 'Done'],
    ]) {
      await expect(dialog).toHaveAccessibleName(title);
      if (preset !== 'Instant') {
        expected++;
        await expect
          .poll(() => motion.evaluate((events) => events.durations))
          .toEqual(Array(expected).fill(600));
      }
      await button(page, action).click();
    }
    await expect(dialog).toHaveCount(0);
    expect(await motion.evaluate((events) => events.starts)).toBe(expected);
  }
  await button(page, 'Scale').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByText(/All cards appear instantly/)).toBeVisible();
  await button(page, 'Play animation').click();
  await expect(dialog).toHaveAccessibleName('Read the waveform');
  await button(page, 'Skip tour').click();
  await expect(dialog).toHaveCount(0);
  expect(await motion.evaluate((events) => events.starts)).toBe(expected);
});

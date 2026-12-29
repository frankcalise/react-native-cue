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
  const mask = await page.getByRole('dialog').locator('svg path').first().elementHandle();
  await button(page, 'Next tour · Personal best').click();
  await expect(page.getByText('12,462 steps')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Your best day');
  expect(await mask?.evaluate((node) => node.isConnected)).toBe(true);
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
  await button(page, 'Step').click();
  await button(page, 'Instant').click();
  let expected = 0;
  for (const preset of ['Fade', 'Slide', 'Scale', 'None']) {
    await button(page, preset).click();
    await button(page, 'Play animation').click();
    for (const [title, action] of [
      ['Read the waveform', 'Next'],
      ['Listen back', 'Done'],
    ]) {
      await expect(dialog).toHaveAccessibleName(title);
      if (preset !== 'None') {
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
  await button(page, 'Step').click();
  await button(page, 'Scale').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByText(/All cards appear instantly/)).toBeVisible();
  await button(page, 'Play animation').click();
  await expect(dialog).toHaveAccessibleName('Read the waveform');
  await button(page, 'Skip tour').click();
  await expect(dialog).toHaveCount(0);
  expect(await motion.evaluate((events) => events.starts)).toBe(expected);
});

test('the outline follows the cutout through intermediate positions and radii', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await button(page, 'Animations').click();
  await button(page, 'None').click();
  await button(page, 'Slow').click();
  await button(page, 'Instant').click(); // Isolate the spotlight from card animation.
  const dialog = page.getByRole('dialog');
  for (const mode of ['moving', 'disabled', 'reduced']) {
    if (mode === 'disabled') await page.getByLabel('Move spotlight', { exact: true }).click();
    if (mode === 'reduced') {
      await page.getByLabel('Move spotlight', { exact: true }).click();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(page.getByText(/All cards appear instantly/)).toBeVisible();
    }
    await button(page, 'Play animation').click();
    const svg = dialog.locator('svg');
    const samples = await svg.evaluateHandle((element) => {
      const mask = element.querySelector('path[fill-rule]')!;
      const ring = element.querySelector<SVGPathElement>('path[stroke]')!;
      const read = () => {
        const d = ring.getAttribute('d')!;
        const { x, y, width, height } = ring.getBBox();
        return {
          x,
          y,
          width,
          height,
          radius: Number(d.match(/A([\d.]+)/)?.[1]),
          aligned: mask.getAttribute('d')!.endsWith(d),
        };
      };
      const frames = [read()];
      const observer = new MutationObserver(() => frames.push(read()));
      observer.observe(ring, { attributes: true, attributeFilter: ['d'] });
      return { frames, observer };
    });
    await button(page, 'Next').click();
    await expect(dialog).toHaveAccessibleName('Listen back');
    await expect.poll(() => samples.evaluate(({ frames }) => frames.at(-1)?.radius)).toBe(30);
    const frames = await samples.evaluate(({ frames, observer }) => {
      observer.disconnect();
      return frames;
    });
    expect(frames.every((f) => f.aligned)).toBe(true);
    const start = frames[0],
      end = frames.at(-1)!;
    expect(start.radius).toBe(12);
    expect(end).toMatchObject({ width: 60, height: 60, radius: 30 });
    const intermediate = frames.filter((f) => f.width < start.width && f.width > end.width);
    if (mode === 'moving') {
      expect(intermediate.length).toBeGreaterThan(1);
      expect(
        intermediate.some(
          (f) =>
            f.y > start.y &&
            f.y < end.y &&
            f.height < start.height &&
            f.height > end.height &&
            f.radius > 12 &&
            f.radius < 30,
        ),
      ).toBe(true);
    } else expect(intermediate).toHaveLength(0);
    await button(page, 'Done').click();
    await expect(dialog).toHaveCount(0);
  }
});

test('tour keeps the same card and controls while follow moves to the next target', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await button(page, 'Animations').click();
  await button(page, 'Slow').click();
  const dialog = page.getByRole('dialog');
  for (const mode of ['Follow', 'Instant', 'Reduced']) {
    if (mode === 'Instant') await button(page, 'Instant').click();
    if (mode === 'Reduced') {
      await button(page, 'Follow').click();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(page.getByText(/All cards appear instantly/)).toBeVisible();
    }
    await button(page, 'Play animation').click();
    await expect(dialog).toHaveAccessibleName('Read the waveform');
    const sample = await button(page, 'Next').evaluateHandle((button) => {
      const frame = button
        .closest('[role="dialog"]')!
        .querySelector('svg')!.nextElementSibling!;
      const surface = frame.firstElementChild!;
      const ys = [frame.getBoundingClientRect().top];
      const state = { frame, button, surface, ys, done: false };
      function read() {
        ys.push(frame.getBoundingClientRect().top);
        if (!state.done) requestAnimationFrame(read);
      }
      read();
      return state;
    });
    await button(page, 'Next').click();
    await expect(dialog).toHaveAccessibleName('Listen back');
    await expect(button(page, 'Done')).toBeVisible();
    await expect
      .poll(() =>
        dialog.evaluate((node) =>
          node.getAnimations({ subtree: true }).some((a) => a.playState === 'running'),
        ),
      )
      .toBe(false);
    const { ys, connected } = await sample.evaluate((state) => {
      state.done = true;
      return {
        ys: [...state.ys, state.frame.getBoundingClientRect().top],
        connected: state.surface.isConnected && state.button.isConnected,
      };
    });
    expect(connected).toBe(true);
    const first = ys[0],
      last = ys.at(-1)!;
    expect(Math.abs(last - first), mode).toBeGreaterThan(20);
    const intermediate = ys.filter(
      (y) => y > Math.min(first, last) + 1 && y < Math.max(first, last) - 1,
    );
    if (mode === 'Follow') expect(intermediate.length).toBeGreaterThan(1);
    else expect(intermediate).toHaveLength(0);
    await button(page, 'Done').click();
  }
});

test('Next fades out the old title and body before revealing the new ones', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await button(page, 'Play intro').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('Start on your cue');
  const frames = await dialog.evaluateHandle((node) => {
    const state = { samples: [] as string[][], done: false };
    // Include Reanimated's temporary exiting copy as well as the new heading.
    function sample() {
      const visible = Array.from(node.querySelectorAll('[role="heading"]'))
        .filter((heading) =>
          heading.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        )
        .map((heading) => heading.textContent!);
      state.samples.push(visible);
      if (!state.done) requestAnimationFrame(sample);
    }
    sample();
    return state;
  });
  await button(page, 'Next').click();
  await expect(dialog).toHaveAccessibleName('Try a screen handoff');
  await expect
    .poll(() => frames.evaluate((state) => state.samples.at(-1)))
    .toEqual(['Try a screen handoff']);
  const samples = await frames.evaluate((state) => {
    state.done = true;
    return state.samples;
  });
  expect(samples[0]).toEqual(['Start on your cue']);
  expect(samples.filter((titles) => titles.length > 1)).toEqual([]);
});

for (const kind of ['default', 'custom']) {
  test(`keeps ${kind} actions pinned while long copy scrolls`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 720 });
    if (kind === 'custom') {
      await button(page, 'Style studio').click();
      await button(page, 'Custom').click();
      await button(page, 'Play tour').click();
    } else {
      await button(page, 'Play intro').click();
    }
    const dialog = page.getByRole('dialog');
    const body = dialog.getByText(
      kind === 'custom' ? /You earned a new badge/ : /This button calls/,
    );
    // Simulate a long translation without changing the example's copy.
    await body.evaluate((node) => {
      node.style.minHeight = '1200px';
    });
    const next = button(page, 'Next');
    const skip = button(page, 'Skip tour');
    await expect(next).toBeInViewport({ ratio: 1 });
    await expect(skip).toBeInViewport({ ratio: 1 });
    const before = [await next.boundingBox(), await skip.boundingBox()];
    const travel = await body.evaluate((node) => {
      const top = node.getBoundingClientRect().top;
      for (let el = node.parentElement; el; el = el.parentElement) {
        if (
          /scroll|auto/.test(getComputedStyle(el).overflowY) &&
          el.scrollHeight > el.clientHeight
        ) {
          el.scrollTop = el.scrollHeight;
          break;
        }
      }
      return top - node.getBoundingClientRect().top;
    });
    expect(travel).toBeGreaterThan(300);
    expect([await next.boundingBox(), await skip.boundingBox()]).toEqual(before);
    await next.click();
    await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
    await button(page, 'Done').click();
    await expect(dialog).toHaveCount(0);
  });
}

test('keeps copy readable when a follow-up action wraps', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 720 });
  await button(page, 'Screen handoff').click();
  await button(page, 'Open Tracker').click();
  await button(page, 'Next').click();
  const follow = button(page, 'Next tour · Personal best');
  await follow.evaluate((node) => {
    node.style.minHeight = '360px';
  });
  const title = page.getByRole('heading', { name: 'Choose a daily goal' });
  await expect(title).toBeInViewport({ ratio: 1 });
  await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
  await expect(follow).toBeInViewport({ ratio: 1 });
  await follow.click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Your best day');
});

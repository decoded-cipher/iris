import { expect, type Page, test } from '@playwright/test';

/** The picture glides between tools, and stays put for people who ask for less motion. */

test.use({ baseURL: 'http://localhost:5175' });

// Added to `window` by the axe-host page.
type FixtureWindow = { openEditor: () => void };

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => typeof (window as unknown as FixtureWindow).openEditor === 'function',
  );
  await page.evaluate(() => (window as unknown as FixtureWindow).openEditor());
  await expect(page.locator('.iris-util-nav-button[data-utility-id="filter"]')).toBeEnabled();
  // Let the opening fade finish.
  await expect.poll(() => runningOnPicture(page)).toBe(0);
}

function runningOnPicture(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      [...document.querySelectorAll('.iris-stage canvas')].flatMap((c) => c.getAnimations()).length,
  );
}

/** Switch tool and report how the picture is transformed in the first two painted frames. */
function switchTool(page: Page, tool: string): Promise<string[]> {
  return page.evaluate(async (id) => {
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    document.querySelector<HTMLElement>(`[data-utility-id="${id}"]`)?.click();
    const seen: string[] = [];
    await nextFrame();
    for (let i = 0; i < 2; i++) {
      await nextFrame();
      const canvas = document.querySelector('.iris-stage canvas');
      if (canvas) seen.push(getComputedStyle(canvas).transform);
    }
    return seen;
  }, tool);
}

test('the picture glides to its new place and settles there', async ({ page }) => {
  await open(page);
  const [first] = await switchTool(page, 'filter');
  expect(first).not.toBe('none');
  await expect.poll(() => runningOnPicture(page)).toBe(0);
});

test('reduced motion turns every movement off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  const opening = await page.evaluate(async () => {
    (window as unknown as FixtureWindow).openEditor();
    while (!document.querySelector('.iris-crop-toolbar')) await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return document
      .getAnimations()
      .filter((a) => a.timeline instanceof DocumentTimeline)
      .map((a) => (a as CSSAnimation).animationName);
  });
  expect(opening).toEqual([]);

  await open(page);
  expect(await switchTool(page, 'filter')).toEqual(['none', 'none']);
  await page.getByRole('button', { name: 'Close image editor' }).hover();
  const moving = await page.evaluate(
    () => document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline).length,
  );
  expect(moving).toBe(0);
});

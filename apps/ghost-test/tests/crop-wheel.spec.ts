import { expect, type Locator, type Page, test } from '@playwright/test';

/** The wheel on Crop and Resize, which have no zoom of their own. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

type FixtureWindow = { openEditor: (options?: object) => unknown };
type Box = { x: number; y: number; width: number; height: number };

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    canvas.getContext('2d')?.fillRect(0, 0, 1200, 800);
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL('image/png') });
  });
  await expect(tab(page, 'crop')).toBeEnabled();
  await page.getByRole('radio', { name: 'Scale' }).click();
}

const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
const scale = (page: Page): Promise<number> =>
  page.getByRole('slider', { name: 'Scale' }).inputValue().then(Number);
const zoom = (page: Page): Locator => page.locator('.iris-zoom-readout');

/** The crop's frame, from the middles of two corners. */
async function frame(page: Page): Promise<Box> {
  const at = async (direction: string): Promise<{ x: number; y: number }> => {
    const box = await page.locator(`.iris-handle[data-direction="${direction}"]`).boundingBox();
    if (!box) throw new Error('No corner');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const [a, b] = [await at('tl'), await at('br')];
  return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
}

function expectSame(a: Box, b: Box): void {
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(a[side] - b[side])).toBeLessThan(1);
  }
}

async function wheel(page: Page, by: number, times: number): Promise<void> {
  for (let i = 0; i < times; i++) await page.mouse.wheel(0, by);
}

test('the wheel changes the picture inside a still frame, as one undo step', async ({ page }) => {
  await open(page);
  const before = await frame(page);
  await page.mouse.move(before.x + 200, before.y + 150);
  await wheel(page, -100, 5);
  await expect.poll(() => scale(page)).toBeGreaterThan(40);
  expectSame(await frame(page), before);

  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeEnabled();
  await undo.click();
  // One step, however many turns of the wheel it took.
  await expect(undo).toBeDisabled();
  await page.getByRole('radio', { name: 'Scale' }).click();
  expect(await scale(page)).toBe(0);
});

test('zooming out ends with the whole picture in the frame', async ({ page }) => {
  await open(page);
  const whole = await frame(page);
  // A wide free crop.
  await page.mouse.move(whole.x + whole.width, whole.y + whole.height);
  await page.mouse.down();
  await page.mouse.move(whole.x + whole.width * 0.7, whole.y + whole.height * 0.4, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Centre the crop' }).click();
  // Until the frame has arrived.
  await page.waitForTimeout(400);
  const wide = await frame(page);
  expect(wide.width / wide.height).toBeGreaterThan(2);

  await page.mouse.move(wide.x + wide.width / 2, wide.y + wide.height / 2);
  await wheel(page, 100, 12);
  await expect.poll(() => scale(page)).toBe(0);
  expectSame(await frame(page), wide);
  // Another turn of the wheel after a rest.
  await page.waitForTimeout(400);
  await wheel(page, 100, 1);
  await expect.poll(async () => (await frame(page)).height).toBeCloseTo(whole.height, 0);
  expectSame(await frame(page), whole);
});

test('the zoom of the other tools neither changes nor shows on Crop and Resize', async ({
  page,
}) => {
  await open(page);
  const fitted = await frame(page);
  await tab(page, 'filter').click();
  await page.mouse.move(640, 350);
  await wheel(page, -100, 5);
  await expect(zoom(page)).not.toHaveText('');
  const zoomed = await zoom(page).textContent();

  await tab(page, 'crop').click();
  expectSame(await frame(page), fitted);
  await tab(page, 'resize').click();
  await page.mouse.move(640, 350);
  await wheel(page, -100, 5);
  await tab(page, 'filter').click();
  await expect(zoom(page)).toHaveText(zoomed ?? '');
});

import { expect, type Locator, type Page, test } from '@playwright/test';

/** What of the picture is outside the crop or the stage runs on, faint, behind the controls. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

type FixtureWindow = { openEditor: (options?: object) => unknown };

async function open(page: Page, isRamp = false): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  // A white picture, or one from black to red, much bigger than the window.
  await page.evaluate((ramp) => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const reds = ctx.createLinearGradient(0, 0, 3000, 0);
      reds.addColorStop(0, '#000');
      reds.addColorStop(1, '#f00');
      ctx.fillStyle = ramp ? reds : '#fff';
      ctx.fillRect(0, 0, 3000, 2000);
    }
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL('image/png') });
  }, isRamp);
  await expect(tab(page, 'crop')).toBeEnabled();
}

const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);

/** What the picture's canvas, the lowest one, has at a point of the page. */
async function pictureAt(
  page: Page,
  point: { x: number; y: number },
): Promise<{ red: number; alpha: number }> {
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('canvas.iris-stage-wide') as HTMLCanvasElement;
    const box = canvas.getBoundingClientRect();
    const scale = canvas.width / box.width;
    const [red = 0, , , alpha = 0] =
      canvas
        .getContext('2d')
        ?.getImageData(Math.round((x - box.x) * scale), Math.round((y - box.y) * scale), 1, 1)
        .data ?? [];
    return { red, alpha };
  }, point);
}

const redAt = async (page: Page, point: { x: number; y: number }): Promise<number> =>
  (await pictureAt(page, point)).red;

/** The same behind the middle of `control`. */
async function behind(control: Locator): Promise<{ red: number; alpha: number }> {
  const box = await control.boundingBox();
  if (!box) throw new Error('Not shown');
  return pictureAt(control.page(), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

/** The middle of one of the crop's corners. */
async function corner(page: Page, direction: 'tl' | 'br'): Promise<{ x: number; y: number }> {
  const box = await page.locator(`.iris-handle[data-direction="${direction}"]`).boundingBox();
  if (!box) throw new Error('No corner');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Drag two corners in, so there is picture left on every side, and centre the crop. */
async function cropIn(page: Page): Promise<void> {
  for (const [from, to] of [
    ['br', 'tl'],
    ['tl', 'br'],
  ] as const) {
    const [a, b] = [await corner(page, from), await corner(page, to)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3, { steps: 6 });
    await page.mouse.up();
  }
  const centre = page.getByRole('button', { name: 'Centre the crop' });
  await centre.click();
  await expect(centre).toBeHidden();
  // Until the frame has arrived.
  await page.waitForTimeout(400);
}

test('a crop leaves the rest of the picture faint behind the controls', async ({ page }) => {
  await open(page);
  const done = page.locator('.iris-button-export');
  expect((await behind(done)).alpha).toBe(0);

  await cropIn(page);
  for (const control of [done, page.getByRole('button', { name: 'Crop shape' })]) {
    await expect.poll(async () => (await behind(control)).alpha).toBe(255);
    const { red } = await behind(control);
    // 15 % of white over the dark background.
    expect(red).toBeGreaterThan(50);
    expect(red).toBeLessThan(80);
  }
  // It is only a picture: everything on top still answers.
  await page.getByRole('button', { name: 'Crop shape' }).click();
  await expect(page.getByRole('radio', { name: 'Custom' })).toBeVisible();
});

test('Resize shows the picture past its area as well', async ({ page }) => {
  await open(page);
  await tab(page, 'resize').click();
  await expect.poll(async () => (await behind(tab(page, 'resize'))).alpha).toBe(255);
  const { red } = await behind(tab(page, 'resize'));
  expect(red).toBeGreaterThan(50);
  expect(red).toBeLessThan(80);
});

test('a drag beside the crop moves the picture under a still frame', async ({ page }) => {
  await open(page, true);
  await cropIn(page);
  const [from, to] = [await corner(page, 'tl'), await corner(page, 'br')];
  const undo = page.locator('.iris-history-undo');
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const before = await redAt(page, middle);

  // From the left of the frame, and well into it.
  const [x, y] = [from.x - 25, middle.y];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y, { steps: 6 });
  await page.mouse.up();
  // The picture gets redder to the right, so its left part came to the middle.
  await expect.poll(async () => before - (await redAt(page, middle))).toBeGreaterThan(10);
  expect(await corner(page, 'tl')).toEqual(from);
  expect(await corner(page, 'br')).toEqual(to);
  // Nothing to centre: the frame never moved.
  await expect(page.getByRole('button', { name: 'Centre the crop' })).toBeHidden();
  await undo.click();
  await expect.poll(() => redAt(page, middle)).toBe(before);
});

for (const tool of ['finetune', 'filter', 'annotate', 'sticker', 'fill', 'redact', 'frame']) {
  test(`${tool} shows a zoomed picture past its area, but nothing else`, async ({ page }) => {
    await open(page);
    await tab(page, tool).click();
    // Nothing is being drawn, so that canvas is not in use.
    const canvases = page.locator('canvas.iris-stage-wide:not(.iris-annotate-live)');
    const shade = page.locator('.iris-stage-shade');
    const areas = () =>
      canvases.evaluateAll((all) => all.map((one) => Math.round(one.clientWidth)));
    const stage = await page.locator('.iris-stage').evaluate((one) => one.clientWidth);
    await expect(shade).toHaveCSS('opacity', '0');
    expect(new Set(await areas())).toEqual(new Set([stage]));

    const zoomIn = page.getByRole('button', { name: 'Zoom in' });
    for (let i = 0; i < 4; i++) await zoomIn.click();
    await expect(shade).toHaveCSS('opacity', '1');
    expect(new Set(await areas())).toEqual(new Set([1280]));
    expect((await behind(tab(page, tool))).alpha).toBe(255);
    // Everything on top still answers.
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await page.keyboard.press('Escape');

    const next = tool === 'fill' ? 'filter' : 'fill';
    await tab(page, next).click();
    await expect(shade).toHaveCount(1);
    await expect(canvases).toHaveCount(1);
  });
}

test('turning a crop keeps its middle still', async ({ page }) => {
  await open(page);
  await cropIn(page);
  await page.getByRole('button', { name: 'Rotate left' }).click();
  // The still point of the turn, on the page, is the middle of the crop.
  const { still, middle } = await page.evaluate(() => {
    const canvas = document.querySelector('.iris-stage-image') as HTMLCanvasElement;
    const stage = document.querySelector('.iris-stage') as HTMLElement;
    const turn = canvas.getAnimations()[0] as Animation;
    const frames = (turn.effect as KeyframeEffect).getKeyframes();
    const [x = 0, y = 0] = String(frames[0]?.transformOrigin).split(' ').map(Number.parseFloat);
    const from = stage.getBoundingClientRect();
    const at = (d: string) =>
      (
        document.querySelector(
          `.iris-stage-container .iris-handle[data-direction="${d}"]`,
        ) as Element
      ).getBoundingClientRect();
    const [a, b] = [at('tl'), at('br')];
    return {
      still: { x: from.x + canvas.offsetLeft + x, y: from.y + canvas.offsetTop + y },
      middle: { x: (a.x + b.right) / 2, y: (a.y + b.bottom) / 2 },
    };
  });
  expect(Math.abs(still.x - middle.x)).toBeLessThan(2);
  expect(Math.abs(still.y - middle.y)).toBeLessThan(2);
});

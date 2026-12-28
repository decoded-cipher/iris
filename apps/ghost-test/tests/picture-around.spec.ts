import { expect, type Locator, type Page, test } from '@playwright/test';

/** Crop and Resize: the rest of the picture runs on, faint, behind the controls. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

type FixtureWindow = { openEditor: (options?: object) => unknown };

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  // A white picture, much bigger than the window.
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 3000, 2000);
    }
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL('image/png') });
  });
  await expect(tab(page, 'crop')).toBeEnabled();
}

const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);

/** What the picture's canvas has behind the middle of `control`: red and how solid it is. */
async function behind(control: Locator): Promise<{ red: number; alpha: number }> {
  return control.evaluate((element) => {
    const canvas = document.querySelector('.iris-stage-image') as HTMLCanvasElement;
    const at = element.getBoundingClientRect();
    const box = canvas.getBoundingClientRect();
    const scale = canvas.width / box.width;
    const x = (at.x + at.width / 2 - box.x) * scale;
    const y = (at.y + at.height / 2 - box.y) * scale;
    const [red = 0, , , alpha = 0] =
      canvas.getContext('2d')?.getImageData(Math.round(x), Math.round(y), 1, 1).data ?? [];
    return { red, alpha };
  });
}

/** Drag two corners in, so there is picture left on every side, and centre the crop. */
async function cropIn(page: Page): Promise<void> {
  const middle = async (direction: string): Promise<{ x: number; y: number }> => {
    const box = await page.locator(`.iris-handle[data-direction="${direction}"]`).boundingBox();
    if (!box) throw new Error('No corner');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  for (const [from, to] of [
    ['br', 'tl'],
    ['tl', 'br'],
  ] as const) {
    const [a, b] = [await middle(from), await middle(to)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3, { steps: 6 });
    await page.mouse.up();
  }
  const centre = page.getByRole('button', { name: 'Centre the crop' });
  await centre.click();
  await expect(centre).toBeHidden();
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

test('other tools have a plain background', async ({ page }) => {
  await open(page);
  await cropIn(page);
  await tab(page, 'filter').click();
  await expect(page.locator('.iris-stage-wide')).toHaveCount(0);
});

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

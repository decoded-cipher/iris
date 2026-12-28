import { expect, type Page, test } from '@playwright/test';

/** Crops that reach outside the picture, and round ones: what the Crop screen shows is what gets saved. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  actionTimeout: 4000,
});

type FixtureWindow = { openEditor: (o?: object) => void; __lastProcess: File | null };

/** A blue 1200 × 800 picture; the PNG has a see-through hole in the middle. */
async function open(page: Page, type: 'image/png' | 'image/jpeg'): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate((type) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#2060e0';
    ctx.fillRect(0, 0, 1200, 800);
    if (type === 'image/png') ctx.clearRect(500, 300, 200, 200);
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL(type) });
  }, type);
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
}

async function goTo(page: Page, tool: string): Promise<void> {
  const tab = page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

async function openMore(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Crop shape' }).click();
  await page.getByRole('button', { name: 'More' }).click();
}

async function squareAround(page: Page): Promise<void> {
  await openMore(page);
  await page.getByRole('switch', { name: 'Space around the picture' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Crop shape' }).click();
  await page.getByRole('radio', { name: '1:1' }).click();
}

async function straighten(page: Page, presses: number): Promise<void> {
  await page.getByRole('slider', { name: 'Rotation' }).focus();
  for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
}

/** 9 × 9 colours spread over the crop box, as the Crop screen shows them. */
async function shownColours(page: Page): Promise<number[][]> {
  await page.waitForTimeout(100);
  return page.evaluate(() => {
    const canvas = document.querySelector('.iris-stage-image') as HTMLCanvasElement;
    const stage = canvas.getBoundingClientRect();
    const middle = (d: string) => {
      const box = (
        document.querySelector(`.iris-stage-container [data-direction="${d}"]`) as HTMLElement
      ).getBoundingClientRect();
      return [box.x + box.width / 2 - stage.x, box.y + box.height / 2 - stage.y] as const;
    };
    const [left, top] = middle('tl');
    const [right, bottom] = middle('br');
    const dpr = canvas.width / stage.width;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    return Array.from({ length: 81 }, (_, i) => {
      const x = left + ((right - left) * ((i % 9) + 0.4)) / 9;
      const y = top + ((bottom - top) * (Math.floor(i / 9) + 0.4)) / 9;
      return Array.from(ctx.getImageData(x * dpr, y * dpr, 1, 1).data);
    });
  });
}

async function save(page: Page): Promise<{ size: number[]; colours: number[][] }> {
  await page.locator('.iris-button-export').click();
  await page.waitForFunction(() => (window as unknown as FixtureWindow).__lastProcess);
  return page.evaluate(async () => {
    const file = (window as unknown as FixtureWindow).__lastProcess as File;
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.drawImage(bitmap, 0, 0);
    const colours = Array.from({ length: 81 }, (_, i) => {
      const x = (bitmap.width * ((i % 9) + 0.4)) / 9;
      const y = (bitmap.height * (Math.floor(i / 9) + 0.4)) / 9;
      return Array.from(ctx.getImageData(x, y, 1, 1).data);
    });
    return { size: [bitmap.width, bitmap.height], colours };
  });
}

/** How many of the 81 spots differ. Two may: they can fall on an edge. */
function differences(a: number[][], b: number[][]): number {
  return a.filter((colour, i) => colour.some((n, c) => Math.abs(n - (b[i]?.[c] ?? 0)) > 24)).length;
}

const isWhite = ([r = 0, g = 0, b = 0]: number[] = []): boolean => Math.min(r, g, b) > 240;

test('a JPEG gets white bands', async ({ page }) => {
  await open(page, 'image/jpeg');
  await squareAround(page);
  const shown = await shownColours(page);
  const { size, colours } = await save(page);
  expect(size).toEqual([1200, 1200]);
  expect(isWhite(colours[4])).toBe(true);
  expect(isWhite(colours[40])).toBe(false);
  expect(differences(shown, colours)).toBe(0);
});

test('a PNG gets see-through bands', async ({ page }) => {
  await open(page, 'image/png');
  await squareAround(page);
  const shown = await shownColours(page);
  const { size, colours } = await save(page);
  expect(size).toEqual([1200, 1200]);
  expect(colours[4]?.[3]).toBe(0);
  expect(differences(shown, colours)).toBe(0);
});

for (const type of ['image/jpeg', 'image/png'] as const) {
  test(`tilted, turned, flipped, filled and drawn on, a ${type} saves what it shows`, async ({
    page,
  }) => {
    await open(page, type);
    await squareAround(page);
    await goTo(page, 'fill');
    await page.locator('.iris-fill-swatch[data-color]').nth(4).click();
    await goTo(page, 'annotate');
    await page.locator('.iris-annotate-tool[data-tool="rect"]').click();
    const box = await page.locator('.iris-stage').boundingBox();
    if (!box) throw new Error('no stage');
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    // From the band above the picture down onto it.
    await page.mouse.move(x - 160, y - 240);
    await page.mouse.down();
    await page.mouse.move(x + 40, y - 60, { steps: 5 });
    await page.mouse.up();
    await goTo(page, 'crop');
    await page.getByRole('button', { name: 'Rotate left' }).click();
    await page.getByRole('button', { name: 'Flip horizontal' }).click();
    await straighten(page, 12);
    const shown = await shownColours(page);
    const { colours } = await save(page);
    expect(differences(shown, colours)).toBeLessThanOrEqual(2);
  });
}

test('turning it on is one step to undo, and turning it off brings the crop back', async ({
  page,
}) => {
  await open(page, 'image/jpeg');
  await openMore(page);
  const room = page.getByRole('switch', { name: 'Space around the picture' });
  await room.click();
  await page.getByLabel('Left (pixels)').fill('-100');
  await page.getByLabel('Left (pixels)').press('Enter');
  await expect(page.getByLabel('Left (pixels)')).toHaveValue('-100');
  await room.click();
  await expect(page.getByLabel('Left (pixels)')).toHaveValue('0');
  await page.keyboard.press('Escape');
  const undo = page.locator('.iris-history-undo');
  for (let i = 0; i < 3; i++) await undo.click();
  await expect(undo).toBeDisabled();
  await expect(page.locator('.iris-history-revert')).toBeDisabled();
});

for (const type of ['image/jpeg', 'image/png'] as const) {
  test(`a round crop of a ${type} loses its corners, also when tilted out of the picture`, async ({
    page,
  }) => {
    await open(page, type);
    await openMore(page);
    await page.getByRole('switch', { name: 'Round', exact: true }).click();
    await expect(page.getByRole('radio', { name: '1:1', includeHidden: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('switch', { name: 'Space around the picture' }).click();
    await page.keyboard.press('Escape');
    await straighten(page, 12);
    if (type === 'image/png') {
      await goTo(page, 'fill');
      await page.locator('.iris-fill-swatch[data-color]').nth(4).click();
      await goTo(page, 'crop');
    }
    const shown = await shownColours(page);
    const { size, colours } = await save(page);
    expect(size[0]).toBe(size[1]);
    if (type === 'image/jpeg') expect(isWhite(colours[0])).toBe(true);
    else expect(colours[0]).toEqual(shown[0]);
    expect(differences(shown, colours)).toBeLessThanOrEqual(2);
  });
}

test('a round crop of a PNG has see-through corners', async ({ page }) => {
  await open(page, 'image/png');
  await openMore(page);
  await page.getByRole('switch', { name: 'Round', exact: true }).click();
  await page.keyboard.press('Escape');
  const { size, colours } = await save(page);
  expect(size).toEqual([800, 800]);
  expect([0, 8, 72].map((i) => colours[i]?.[3])).toEqual([0, 0, 0]);
  expect(colours[4]?.[3]).toBe(255);
});

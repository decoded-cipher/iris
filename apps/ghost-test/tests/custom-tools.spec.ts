import { expect, type Locator, type Page, test } from '@playwright/test';

/** A tool made by the page draws the same on every screen and in the saved picture. */

test.use({
  baseURL: 'http://localhost:5176',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1280, height: 800 },
});

type HostWindow = {
  openEditor(options: object): Editor;
  stamp: object;
  editor: Editor;
};
interface Editor {
  on(event: string, listener: (data: { message: string }) => void): void;
  export(options: object): Promise<File>;
  getEdits(): Promise<object>;
}
type Box = { x: number; y: number; width: number; height: number };

const LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><path fill="#f00" d="M0 0h80v80H0z"/></svg>';

/** Opens the editor, and gives what went wrong, if anything. */
async function open(page: Page, options: { tool?: string; edits?: object } = {}): Promise<string> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  return page.evaluate((given) => {
    const w = window as unknown as HostWindow;
    w.editor = w.openEditor({ customTools: [w.stamp], tool: 'stamp', ...given });
    return new Promise<string>((resolve) => {
      w.editor.on('load', () => resolve(''));
      w.editor.on('loaderror', ({ message }) => resolve(message));
    });
  }, options);
}

async function logoWorks(page: Page): Promise<void> {
  await page.route('**/logo.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: LOGO }),
  );
}
const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
const size = (page: Page): Locator => page.getByRole('slider', { name: 'Logo size' });
async function goTo(page: Page, tool: string): Promise<void> {
  await tab(page, tool).click();
  await expect(tab(page, tool)).toHaveAttribute('aria-selected', 'true');
}

/** Where the red logo is in the picture, in shares of it: on the screen, or in the saved file. */
function findLogo(page: Page, where: 'screen' | 'file'): Promise<Box | null> {
  return page.evaluate(async (from) => {
    const { editor } = window as unknown as HostWindow;
    const layers =
      from === 'screen'
        ? [...document.querySelectorAll<HTMLCanvasElement>('canvas.iris-stage-wide')]
        : [await createImageBitmap(await editor.export({ format: 'image/png' }))];
    const canvas = document.createElement('canvas');
    canvas.width = layers[0]?.width ?? 0;
    canvas.height = layers[0]?.height ?? 0;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    for (const layer of layers) ctx.drawImage(layer, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const bounds = (isPart: (r: number, b: number, a: number) => boolean) => {
      let [left, top, right, bottom] = [width, height, -1, -1];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          if (!isPart(data[i] ?? 0, data[i + 2] ?? 0, data[i + 3] ?? 0)) continue;
          [left, right] = [Math.min(left, x), Math.max(right, x + 1)];
          [top, bottom] = [Math.min(top, y), Math.max(bottom, y + 1)];
        }
      }
      return { left, top, width: right - left, height: bottom - top };
    };
    const picture = bounds((_r, _b, a) => a > 128);
    const logo = bounds((r, b, a) => a > 128 && r > 180 && b < 90);
    if (logo.width < 0) return null;
    return {
      x: (logo.left - picture.left) / picture.width,
      y: (logo.top - picture.top) / picture.height,
      width: logo.width / picture.width,
      height: logo.height / picture.height,
    };
  }, where);
}

async function expectLogo(page: Page, where: 'screen' | 'file', wanted: Box | null): Promise<void> {
  await expect(async () => {
    const found = await findLogo(page, where);
    if (!wanted || !found) return expect(found).toBe(wanted);
    for (const side of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(found[side] - wanted[side])).toBeLessThan(0.006);
    }
  }).toPass({ timeout: 5000 });
}

/** The colour of the first pixel of a screenshot. */
const colorOf = (page: Page, image: Buffer): Promise<number[]> =>
  page.evaluate(
    async (address) => {
      const bitmap = await createImageBitmap(await (await fetch(address)).blob());
      const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(bitmap, 0, 0);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    },
    `data:image/png;base64,${image.toString('base64')}`,
  );

/** A quarter as high as a picture of 3 to 2, in its corner. */
const QUARTER = { x: 5 / 6, y: 0.75, width: 1 / 6, height: 0.25 };

test('draws the same on every screen and in the file', async ({ page }) => {
  await logoWorks(page);
  await open(page);
  await expectLogo(page, 'screen', null);
  await size(page).fill('25');
  await expectLogo(page, 'screen', QUARTER);
  await expectLogo(page, 'file', QUARTER);
  for (const tool of ['crop', 'finetune', 'filter', 'annotate', 'sticker', 'fill', 'redact']) {
    await goTo(page, tool);
    await expectLogo(page, 'screen', QUARTER);
  }
  await goTo(page, 'frame');
  await expectLogo(page, 'screen', QUARTER);
  await goTo(page, 'resize');
  await expect(page.locator('.iris-stage-image').first()).toBeVisible();
  await goTo(page, 'stamp');
  await expect(size(page)).toHaveValue('25');
  await page.getByRole('button', { name: 'No logo' }).click();
  await expectLogo(page, 'screen', null);
});

test('stays in the corner of a crop and of a frame around it', async ({ page }) => {
  await logoWorks(page);
  await open(page);
  await size(page).fill('25');
  await goTo(page, 'crop');
  const corner = page.locator('.iris-handle[data-direction="br"]');
  const middle = async (): Promise<{ x: number; y: number }> => {
    const box = await corner.boundingBox();
    if (!box) throw new Error('no corner');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const from = await middle();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 260, from.y - 200, { steps: 5 });
  // While it is still being dragged, the logo is just inside the corner.
  await expect(async () => {
    const now = await middle();
    const clip = { x: now.x - 24, y: now.y - 24, width: 4, height: 4 };
    const [red = 0, , blue = 0] = await colorOf(page, await page.screenshot({ clip }));
    expect(red).toBeGreaterThan(200);
    expect(blue).toBeLessThan(60);
  }).toPass({ timeout: 5000 });
  await page.mouse.up();

  const inFile = await findLogo(page, 'file');
  if (!inFile) throw new Error('no logo');
  expect(inFile.height).toBeCloseTo(0.25, 1);
  expect(inFile.x + inFile.width).toBeCloseTo(1, 1);
  for (const tool of ['stamp', 'filter', 'annotate', 'frame']) {
    await goTo(page, tool);
    await expectLogo(page, 'screen', inFile);
  }
});

test('comes back from saved edits, drawn from the start', async ({ page }) => {
  await logoWorks(page);
  await open(page);
  await size(page).fill('25');
  const edits = await page.evaluate(() => (window as unknown as HostWindow).editor.getEdits());
  expect(edits).toMatchObject({ version: 2, custom: { stamp: { size: 25 } } });
  await page.unroute('**/logo.svg');
  await page.route('**/logo.svg', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({ contentType: 'image/svg+xml', body: LOGO });
  });
  expect(await open(page, { tool: 'annotate', edits })).toBe('');
  await expectLogo(page, 'screen', QUARTER);
  await expectLogo(page, 'file', QUARTER);
});

test('a logo that can’t be loaded stops Save, not the editor', async ({ page }) => {
  await page.route('**/logo.svg', (route) => route.abort());
  await open(page);
  await size(page).fill('25');
  await expect(page.getByRole('alert')).toContainText('“Stamp” doesn’t work.');
  await goTo(page, 'filter');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('alert')).toContainText('The picture wasn’t saved.');
  const edits = {
    version: 2,
    picture: { width: 1200, height: 800 },
    custom: { stamp: { size: 9 } },
  };
  expect(await open(page, { edits })).not.toBe('');
  await logoWorks(page);
  expect(await open(page, { edits })).toBe('');
});

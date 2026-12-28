import { expect, type Locator, type Page, test } from '@playwright/test';

/** What a page can choose about the layout and about how Crop and Annotate work. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1100, height: 760 },
  actionTimeout: 5000,
});

interface Edits {
  crop?: { x: number; y: number; width: number; height: number };
  annotate?: Array<{ kind: string; x: number; y: number; width: number; height: number }>;
}
interface Editor {
  destroy(): void;
  getEdits(): Promise<Edits>;
}
type FixtureWindow = { openEditor(options?: object): Editor; editor?: Editor };

const crop = (page: Page): Locator => page.locator('.iris-util-nav-button[data-utility-id="crop"]');

/** `size` makes the picture that large instead of 1200 × 800. */
async function open(page: Page, options: object, size?: [number, number]): Promise<void> {
  if (page.url() === 'about:blank') await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    ({ given, sides }) => {
      const w = window as unknown as FixtureWindow;
      w.editor?.destroy();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = sides ?? [1200, 800];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#4a90d9';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      w.editor = w.openEditor({ src: canvas.toDataURL(), ...given });
    },
    { given: options, sides: size },
  );
  await expect(crop(page)).toBeEnabled();
}

const edits = (page: Page): Promise<Edits> =>
  page.evaluate(() => (window as unknown as { editor: Editor }).editor.getEdits());

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
async function boxOf(target: Locator): Promise<Box> {
  const box = await target.boundingBox();
  if (!box) throw new Error('not on the page');
  return box;
}

async function drag(page: Page, from: [number, number], by: [number, number]): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + by[0], from[1] + by[1], { steps: 6 });
  await page.mouse.up();
}

/** The parts of the editor in the order they are seen in, from the top or from the left. */
async function order(page: Page, axis: 'x' | 'y', names: readonly string[]): Promise<string[]> {
  const places = await Promise.all(
    names.map(async (name) => ({ name, at: (await boxOf(page.locator(name)))[axis] })),
  );
  return places.sort((a, b) => a.at - b.at).map(({ name }) => name);
}

const BAR = '.iris-top-bar';
const TOOLS = '.iris-nav-tools';
const ACTIONS = '.iris-util-toolbar';
const STAGE = '.iris-stage';
const CONTROLS = '.iris-util-main';

test('the parts go where the page wants them', async ({ page }) => {
  await open(page, {});
  expect(await order(page, 'y', [BAR, ACTIONS, STAGE, CONTROLS])).toEqual([
    BAR,
    ACTIONS,
    STAGE,
    CONTROLS,
  ]);
  expect(await order(page, 'x', [STAGE, TOOLS])).toEqual([TOOLS, STAGE]);

  await open(page, { layout: { bar: 'bottom', toolColumn: 'right', controls: 'top' } });
  expect(await order(page, 'y', [BAR, ACTIONS, STAGE, CONTROLS])).toEqual([
    ACTIONS,
    CONTROLS,
    STAGE,
    BAR,
  ]);
  expect(await order(page, 'x', [STAGE, TOOLS])).toEqual([STAGE, TOOLS]);

  await open(page, { layout: { direction: 'vertical' } });
  expect(await order(page, 'y', [BAR, STAGE, CONTROLS, TOOLS])).toEqual([
    BAR,
    STAGE,
    CONTROLS,
    TOOLS,
  ]);
  await open(page, { layout: { direction: 'vertical', toolRow: 'top' } });
  expect(await order(page, 'y', [BAR, STAGE, CONTROLS, TOOLS])).toEqual([
    BAR,
    TOOLS,
    STAGE,
    CONTROLS,
  ]);
});

test('a phone can have the tools in a column, and all of it stays on the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  for (const layout of [
    { direction: 'horizontal' },
    { direction: 'horizontal', toolColumn: 'right', bar: 'bottom' },
    { toolRow: 'top', controls: 'top' },
    { bar: 'bottom', toolRow: 'bottom' },
  ]) {
    await open(page, { layout });
    for (const part of [BAR, TOOLS, STAGE, CONTROLS]) {
      const { x, y, width, height } = await boxOf(page.locator(part));
      const name = `${part} with ${JSON.stringify(layout)}`;
      expect(x, name).toBeGreaterThanOrEqual(0);
      expect(y, name).toBeGreaterThanOrEqual(0);
      expect(x + width, name).toBeLessThanOrEqual(390);
      expect(y + height, name).toBeLessThanOrEqual(780);
    }
    expect((await boxOf(page.locator(STAGE))).height).toBeGreaterThan(250);
  }
});

test('what is at the top of the screen keeps off its edge', async ({ page }) => {
  for (const [width, height] of [
    [390, 780],
    [780, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const options of [
      { layout: { bar: 'bottom' } },
      { layout: { bar: 'bottom', direction: 'horizontal' } },
      { hide: ['topBar'] },
      { hide: ['topBar'], layout: { direction: 'horizontal' } },
      { hide: ['topBar'], layout: { direction: 'vertical', toolRow: 'top' } },
    ]) {
      await open(page, options);
      const name = `${width} px wide with ${JSON.stringify(options)}`;
      const flip = page.getByRole('button', { name: 'Flip horizontal' });
      for (const part of [crop(page), flip])
        await expect.poll(async () => (await boxOf(part)).y, name).toBeGreaterThanOrEqual(6);
    }
  }
});

test('the buttons for the controls can come before them', async ({ page }) => {
  const parts = ['.iris-dial:visible', '.iris-choice-row'];
  await open(page, {});
  const [dial = '', tabs = ''] = parts;
  expect(await order(page, 'y', parts)).toEqual([dial, tabs]);
  await open(page, { layout: { controlTabs: 'above' } });
  expect(await order(page, 'y', parts)).toEqual([tabs, dial]);
});

test('a small picture is only made larger on the screen if that is wanted', async ({ page }) => {
  const width = async (): Promise<number> => {
    const left = await boxOf(page.locator('.iris-handles button[data-direction="l"]'));
    const right = await boxOf(page.locator('.iris-handles button[data-direction="r"]'));
    return right.x + right.width / 2 - left.x - left.width / 2;
  };
  await open(page, {}, [200, 100]);
  expect(await width()).toBeGreaterThan(600);
  await open(page, { upscale: false }, [200, 100]);
  expect(await width()).toBeCloseTo(200, 0);
});

test('a drag can move the frame instead of the picture', async ({ page }) => {
  const frame = page.locator('.iris-handles button[data-direction="tl"]');
  const start = { version: 1, picture: { width: 1200, height: 800 } };
  const middle = { ...start, crop: { x: 300, y: 200, width: 600, height: 400 } };

  await open(page, { edits: middle });
  const { x, y, width, height } = await boxOf(page.locator(STAGE));
  const centre: [number, number] = [x + width / 2, y + height / 2];
  const before = await boxOf(frame);
  await drag(page, centre, [60, 40]);
  await expect.poll(async () => (await edits(page)).crop?.x).toBeLessThan(300);
  expect(await boxOf(frame)).toEqual(before);

  await open(page, { edits: middle, crop: { drag: 'frame' } });
  const free = await boxOf(frame);
  await drag(page, centre, [60, 40]);
  await expect.poll(async () => (await edits(page)).crop?.x).toBeGreaterThan(300);
  await expect.poll(async () => (await boxOf(frame)).x - free.x).toBeCloseTo(60, 0);
  expect((await boxOf(frame)).y - free.y).toBeCloseTo(40, 0);
});

test('Crop shows its size, has a button for its limits, and hides its corners', async ({
  page,
}) => {
  await open(page, { crop: { size: true, boundary: true, corners: 'invisible' } });
  const size = page.locator('.iris-crop-size');
  await expect(size).toHaveText('1200 × 800');

  const corner = page.locator('.iris-handles button[data-direction="tl"]');
  const { x, y, width, height } = await boxOf(corner);
  await drag(page, [x + width / 2, y + height / 2], [90, 60]);
  await expect(size).not.toHaveText('1200 × 800');

  await page.getByRole('button', { name: 'Crop shape' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('switch', { name: 'Space around the picture' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Crop boundary' }).click();
  await expect(page.getByRole('radio', { name: 'Edge of image' })).toBeChecked();
  await page.getByRole('radio', { name: 'None' }).click();
  await page.getByRole('button', { name: 'Crop boundary' }).click();
  await expect(page.getByRole('radio', { name: 'None' })).toBeChecked();
});

test('the crop goes back to the middle by itself', async ({ page }) => {
  const corner = page.locator('.iris-handles button[data-direction="tl"]');
  const recenter = page.getByRole('button', { name: 'Centre the crop' });
  for (const autoCenter of [false, true]) {
    await open(page, { crop: { autoCenter } });
    const { x, y, width, height } = await boxOf(corner);
    await drag(page, [x + width / 2, y + height / 2], [200, 120]);
    if (autoCenter) {
      await expect.poll(async () => (await boxOf(corner)).x).toBeLessThan(x + 120);
      await expect(recenter).toBeHidden();
    } else {
      await page.waitForTimeout(1200);
      expect((await boxOf(corner)).x).toBeCloseTo(x + 200, 0);
      await expect(recenter).toBeVisible();
    }
  }
});

test('it goes back after the picture is straightened too', async ({ page }) => {
  const corner = (name: string): Promise<Box> =>
    boxOf(page.locator(`.iris-handles button[data-direction="${name}"]`));
  await open(page, { crop: { autoCenter: true } });
  const stage = await boxOf(page.locator(STAGE));
  const { x, y, width, height } = await corner('tl');
  await drag(page, [x + width / 2, y + height / 2], [200, 120]);
  // At once, before it has gone back from the first drag, and for longer than that takes.
  const dial = await boxOf(page.locator('.iris-dial:visible'));
  const [left, top] = [dial.x + dial.width / 2, dial.y + dial.height / 2];
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(left - 40, top, { steps: 4 });
  await page.waitForTimeout(700);
  await page.mouse.move(left - 90, top, { steps: 4 });
  await page.mouse.up();
  const offCentre = async (): Promise<number> => {
    const [start, end] = [await corner('tl'), await corner('br')];
    return Math.abs((start.x + end.x + end.width) / 2 - stage.x - stage.width / 2);
  };
  await expect.poll(offCentre).toBeLessThan(1);
  await page.waitForTimeout(600);
  expect(await offCentre()).toBeLessThan(1);
});

test('a shape can be added as its tool is chosen, and a text only by a drag', async ({ page }) => {
  const tool = (id: string): Locator => page.locator(`.iris-annotate-tool[data-tool="${id}"]`);
  const kinds = async (): Promise<string[]> =>
    ((await edits(page)).annotate ?? []).map(({ kind }) => kind);

  await open(page, { tool: 'annotate', annotate: { addOnSelect: true } });
  await tool('rect').click();
  await tool('arrow').click();
  await tool('freehand').click();
  expect(await kinds()).toEqual(['rect', 'arrow']);

  await open(page, { tool: 'annotate', annotate: { clickToAddText: false } });
  await tool('text').click();
  const { x, y } = await boxOf(page.locator(STAGE));
  await page.mouse.click(x + 300, y + 200);
  await expect(page.locator('.iris-annotate-text-editor')).toBeHidden();
  await drag(page, [x + 300, y + 200], [80, 30]);
  await expect(page.locator('.iris-annotate-text-editor')).toBeFocused();
});

test('View moves a zoomed picture and draws nothing', async ({ page }) => {
  await open(page, { tool: 'annotate' });
  await expect(page.locator('.iris-annotate-tool[data-tool="view"]')).toHaveCount(0);

  const rect = { kind: 'rect', x: 500, y: 300, width: 200, height: 200 };
  const drawn = {
    version: 1,
    picture: { width: 1200, height: 800 },
    annotate: [{ ...rect, strokeColor: '#ffffff', fillColor: '#ffffff', strokeWidth: 8 }],
  };
  await open(page, { tool: 'annotate', annotate: { viewTool: true }, edits: drawn });
  await page.locator('.iris-annotate-tool[data-tool="view"]').click();
  const stage = await boxOf(page.locator(STAGE));
  const pixel = (dx: number): Promise<number> =>
    page.locator('canvas.iris-annotate-shapes').evaluate(
      (element, [left, top]) => {
        const canvas = element as HTMLCanvasElement;
        const { x, y, width } = canvas.getBoundingClientRect();
        const scale = canvas.width / width;
        const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
        return ctx.getImageData((left - x) * scale, (top - y) * scale, 1, 1).data[3] ?? 0;
      },
      [stage.x + stage.width / 2 + dx, stage.y + stage.height / 2] as const,
    );
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => pixel(0)).toBe(255);
  await drag(page, [stage.x + stage.width / 2, stage.y + stage.height / 2], [-260, 0]);
  await expect.poll(() => pixel(0)).toBe(0);
  expect(await pixel(-260)).toBe(255);
  expect((await edits(page)).annotate).toHaveLength(1);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('moved drawings stick to the middle of the picture, with a line', async ({ page }) => {
  await open(page, { tool: 'sticker', annotate: { snap: true } });
  await page.locator('.iris-sticker-tile').first().click();
  const { x, y, width, height } = await boxOf(page.locator(STAGE));
  const centre: [number, number] = [x + width / 2, y + height / 2];
  const placed = (await edits(page)).annotate?.[0];
  await page.mouse.move(...centre);
  await page.mouse.down();
  await page.mouse.move(centre[0] + 40, centre[1] + 3, { steps: 6 });
  await expect(page.locator('.iris-snap-line[data-axis="y"]')).toBeVisible();
  await expect(page.locator('.iris-snap-line[data-axis="x"]')).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('.iris-snap-line[data-axis="y"]')).toBeHidden();
  const moved = (await edits(page)).annotate?.[0];
  expect(moved?.x).toBeGreaterThan((placed?.x ?? 0) + 20);
  expect(moved?.y).toBeCloseTo(placed?.y ?? 0, 0);
});

test('Select and the button for own stickers can be left out', async ({ page }) => {
  await open(page, { tool: 'annotate', hide: ['select', 'upload'] });
  await expect(page.locator('.iris-annotate-tool').first()).toBeVisible();
  await expect(page.locator('.iris-annotate-tool[data-tool="select"]')).toHaveCount(0);
  await page.locator('.iris-util-nav-button[data-utility-id="sticker"]').click();
  await expect(page.locator('.iris-sticker-tile').first()).toBeVisible();
  await expect(page.locator('.iris-sticker-upload')).toHaveCount(0);
});

test('animations can go against the setting of the system', async ({ page }) => {
  const shape = page.getByRole('button', { name: 'Crop shape' });
  const lasts = (): Promise<number> =>
    shape.evaluate((button) => Number.parseFloat(getComputedStyle(button).transitionDuration));
  await open(page, {});
  expect(await lasts()).toBeLessThan(0.01);
  await open(page, { animations: 'always' });
  expect(await lasts()).toBeGreaterThan(0.05);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, { animations: 'never' });
  expect(await lasts()).toBeLessThan(0.01);
});

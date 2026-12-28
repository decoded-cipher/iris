import { expect, type Locator, type Page, test } from '@playwright/test';

/** What a page can choose about the layout. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1100, height: 760 },
  actionTimeout: 5000,
});

interface Editor {
  destroy(): void;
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

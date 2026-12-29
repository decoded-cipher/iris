import { expect, type Locator, type Page, test } from '@playwright/test';

/** The rows of tools and settings: how wide they get, and how a mouse and a finger scroll them. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1400, height: 900 } });

type FixtureWindow = { openEditor: (options?: object) => unknown };

/** An editor of the given size, in a page long enough to scroll. */
async function open(page: Page, width: number, height: number): Promise<Locator> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    ([w, h]) => {
      document.body.innerHTML = `
        <div id="place" style="width: ${w}px; height: ${h}px"></div>
        <p style="height: 2000px">More</p>`;
      const container = document.getElementById('place');
      (window as unknown as FixtureWindow).openEditor({ container });
    },
    [width, height],
  );
  const editor = page.locator('#place');
  await expect(tab(editor, 'crop')).toBeEnabled();
  return editor;
}

const tab = (editor: Locator, tool: string): Locator =>
  editor.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
const tool = (editor: Locator, name: string): Locator =>
  editor.getByRole('toolbar').getByRole('button', { name, exact: true });
const left = (strip: Locator): Promise<number> => strip.evaluate((element) => element.scrollLeft);
const top = (strip: Locator): Promise<number> => strip.evaluate((element) => element.scrollTop);

/** From a script: a click that Playwright tries again scrolls the page and the editor first. */
const press = (button: Locator): Promise<void> =>
  button.evaluate((element) => (element as HTMLElement).click());

/** Drag from the middle of `from`, and hold still before letting go so nothing glides on. */
async function drag(page: Page, from: Locator, x: number, y = 0): Promise<void> {
  const box = await from.boundingBox();
  if (!box) throw new Error('Nothing to drag');
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + x, at.y + y, { steps: 8 });
  await page.waitForTimeout(100);
  await page.mouse.up();
}

test.describe('with a mouse', () => {
  test('the rows stop growing, and show that there is more', async ({ page }) => {
    const editor = await open(page, 1120, 672);
    await tab(editor, 'annotate').click();
    const row = editor.getByRole('toolbar');
    const widthOf = async (strip: Locator) => (await strip.boundingBox())?.width ?? 0;
    expect(await widthOf(row)).toBeLessThan(700);
    expect(await row.evaluate((strip) => strip.scrollWidth - strip.clientWidth)).toBeGreaterThan(0);

    await tool(editor, 'Text').click();
    const settings = editor.locator('.iris-panel-controls');
    expect(await widthOf(settings)).toBeLessThan(700);
    expect(
      await settings.evaluate((strip) => strip.scrollWidth - strip.clientWidth),
    ).toBeGreaterThan(0);
  });

  test('dragging a row scrolls it and presses nothing', async ({ page }) => {
    const editor = await open(page, 1120, 672);
    await tab(editor, 'annotate').click();
    const row = editor.getByRole('toolbar');
    await drag(page, tool(editor, 'Arrow'), -80);
    expect(await left(row)).toBeGreaterThan(60);
    await expect(tool(editor, 'Sharpie')).toHaveAttribute('aria-pressed', 'true');

    await tool(editor, 'Ellipse').click();
    await expect(tool(editor, 'Ellipse')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a press that shakes a little is still a press', async ({ page }) => {
    const editor = await open(page, 1120, 672);
    await tab(editor, 'annotate').click();
    await drag(page, tool(editor, 'Line'), 3);
    await expect(tool(editor, 'Line')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a thrown row glides on, unless less motion is asked for', async ({ page }) => {
    const editor = await open(page, 375, 640);
    await tab(editor, 'filter').click();
    const strip = editor.locator('.iris-filter-strip');
    await expect.poll(() => left(strip)).toBe(0);
    async function flick(): Promise<number> {
      await strip.evaluate((element) => {
        element.scrollLeft = 0;
      });
      const box = await strip.boundingBox();
      if (!box) throw new Error('No strip');
      await page.mouse.move(box.x + 300, box.y + 30);
      await page.mouse.down();
      await page.mouse.move(box.x + 200, box.y + 30, { steps: 4 });
      await page.mouse.up();
      const atRelease = await left(strip);
      await page.waitForTimeout(500);
      return (await left(strip)) - atRelease;
    }
    // On a busy computer the release can come so late that the row was held still.
    await expect(async () => expect(await flick()).toBeGreaterThan(20)).toPass();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await flick()).toBe(0);
  });

  test('scrolling the settings keeps the text being written', async ({ page }) => {
    const editor = await open(page, 1120, 672);
    await tab(editor, 'annotate').click();
    await tool(editor, 'Text').click();
    await editor.locator('.iris-annotate-hit').click({ position: { x: 400, y: 200 } });
    const text = editor.locator('.iris-annotate-text-editor');
    await expect(text).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Hel');

    const settings = editor.locator('.iris-panel-controls');
    await drag(page, settings.getByRole('combobox', { name: 'Line height' }), -120);
    expect(await left(settings)).toBeGreaterThan(80);
    await expect(text).toBeFocused();
    await page.keyboard.type('l');
    await drag(page, settings.getByText('text align'), 60);
    await expect(text).toBeFocused();
    await page.keyboard.type('o');
    await expect(text).toHaveValue('Hello');
  });

  test('the wheel moves a row sideways and never the page behind it', async ({ page }) => {
    const editor = await open(page, 1120, 672);
    await press(tab(editor, 'annotate'));
    const row = editor.getByRole('toolbar');
    const box = await row.boundingBox();
    if (!box) throw new Error('No row');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 20);
    await expect.poll(() => left(row)).toBe(50);
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 200);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test('the tool rail can be dragged on its side and along the bottom', async ({ page }) => {
    const short = await open(page, 1000, 560);
    await drag(page, tab(short, 'fill'), 0, -100);
    expect(await top(short.getByRole('tablist'))).toBeGreaterThan(50);
    await expect(tab(short, 'crop')).toHaveAttribute('aria-selected', 'true');

    const narrow = await open(page, 330, 640);
    await drag(page, tab(narrow, 'fill'), -60);
    expect(await left(narrow.getByRole('tablist'))).toBeGreaterThan(30);
    await expect(tab(narrow, 'crop')).toHaveAttribute('aria-selected', 'true');
  });

  test('stickers and the custom color can be dragged like the rest', async ({ page }) => {
    const tiny = await open(page, 250, 640);
    await press(tab(tiny, 'sticker'));
    await press(tiny.getByRole('button', { name: 'AI labels' }));
    const stickers = tiny.locator('.iris-sticker-strip');
    await drag(page, stickers.locator('img').nth(1), -40);
    expect(await left(stickers)).toBeGreaterThan(20);

    const editor = await open(page, 375, 640);
    await tab(editor, 'fill').click();
    const colors = editor.locator('.iris-fill-strip');
    const custom = editor.getByLabel('Any other color');
    await custom.scrollIntoViewIfNeeded();
    const before = await left(colors);
    const presses = await custom.evaluateHandle((input) => {
      const seen = { count: 0 };
      input.addEventListener('click', () => {
        seen.count++;
      });
      return seen;
    });
    await drag(page, custom, 80);
    expect(await left(colors)).toBeLessThan(before - 50);
    expect(await presses.evaluate((seen) => seen.count)).toBe(0);
  });
});

test.describe('with a finger', () => {
  // Still, or a button is measured while it slides in.
  test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion: 'reduce' } });
  test.skip(({ browserName }) => browserName === 'firefox', 'no phone mode in Firefox');

  for (const [name, width, height] of [
    ['upright', 390, 760],
    ['sideways', 760, 390],
  ] as const) {
    test(`${name}, a tap just outside a button still finds it`, async ({ page }) => {
      await page.setViewportSize({ width: 800, height: 800 });
      const editor = await open(page, width, height);
      const missed: string[] = [];
      async function check(buttons: Locator, above: number, below: number): Promise<void> {
        missed.push(
          ...(await buttons.first().evaluate(
            (button, [up, down]) => {
              const box = button.getBoundingClientRect();
              const x = box.left + box.width / 2;
              const spots = { above: box.top - up, below: box.bottom + down };
              return Object.entries(spots)
                .filter(([, y]) => !button.contains(document.elementFromPoint(x, y)))
                .map(([side]) => `${button.textContent} ${side}`);
            },
            [above, below],
          )),
        );
      }
      // Sideways the rows sit closer together.
      const above = name === 'upright' ? 6 : 2;
      await check(editor.locator('.iris-action'), above, -1);
      // Four buttons that fit must not fade as if there were more.
      const hidden = await editor
        .locator('.iris-crop-toolbar')
        .evaluate((strip) => strip.scrollWidth - strip.clientWidth);
      expect(hidden).toBe(0);
      await tab(editor, 'finetune').click();
      await check(editor.locator('.iris-choice'), above, 5);
      await tab(editor, 'annotate').click();
      await check(editor.locator('.iris-annotate-tool'), above, 5);
      expect(missed).toEqual([]);
    });
  }
});

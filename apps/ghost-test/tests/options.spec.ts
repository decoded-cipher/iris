import { expect, type Page, test } from '@playwright/test';

/** What a page can change about the editor, in the real bundle. No Ghost needed. */

test.use({ baseURL: 'http://localhost:5175' });

interface Editor {
  readonly canUndo: boolean;
  export(): Promise<File>;
  getEdits(): Promise<Record<string, unknown>>;
  destroy(): void;
}
type FixtureWindow = { openEditor: (options?: object) => Editor; editor: Editor };

async function open(page: Page, options: object = {}): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await reopen(page, options);
}

async function reopen(page: Page, options: object, hasTools = true): Promise<void> {
  await page.evaluate((given) => {
    const known = window as unknown as FixtureWindow;
    known.editor?.destroy();
    known.editor = known.openEditor(given);
  }, options);
  const tool = page.locator('.iris-util-nav-button').first();
  await expect(tool).toBeEnabled();
  await expect(tool).toBeVisible({ visible: hasTools });
}

const canUndo = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as FixtureWindow).editor.canUndo);

const colorOf = (page: Page, selector: string): Promise<string> =>
  page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);

async function savedAs(page: Page): Promise<object> {
  return page.evaluate(async () => {
    const { editor } = window as unknown as FixtureWindow;
    const file = await editor.export();
    const { width, height } = await createImageBitmap(file);
    const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return { type: file.type, width, height, hash: [...new Uint8Array(hash)].join() };
  });
}

test('colours set on the page win in both themes, wherever they are', async ({ page }) => {
  await open(page);
  expect(await colorOf(page, '.iris-modal')).toBe('rgb(33, 34, 36)');
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = `.iris-editor {
      --iris-background: rgb(10, 20, 80); --iris-accent: rgb(0, 200, 90); --iris-radius: 0px;
    }`;
    // Before the editor's own stylesheet.
    document.head.prepend(style);
  });
  for (const theme of ['dark', 'light']) {
    await reopen(page, { theme });
    expect(await colorOf(page, '.iris-modal')).toBe('rgb(10, 20, 80)');
    expect(await colorOf(page, '.iris-button-export')).toBe('rgb(0, 200, 90)');
  }
  await page.setViewportSize({ width: 390, height: 780 });
  expect(await colorOf(page, '.iris-modal')).toBe('rgb(10, 20, 80)');
});

test('the shade around a crop has the colour of the background', async ({ page }) => {
  await open(page, { theme: 'light' });
  const corner = page.locator('.iris-handles button').first();
  const box = await corner.boundingBox();
  if (!box) throw new Error('no corner');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + 150, { steps: 4 });
  await page.mouse.up();
  const shaded = (): Promise<number> =>
    page.locator('canvas.iris-stage-image').evaluate(
      (element, [left, top]) => {
        const canvas = element as HTMLCanvasElement;
        const { x, y, width } = canvas.getBoundingClientRect();
        const scale = canvas.width / width;
        const at = [(left - x) * scale, (top - y) * scale] as const;
        return Math.min(...(canvas.getContext('2d')?.getImageData(...at, 1, 1).data ?? []));
      },
      [x + 40, y + 40] as const,
    );
  // The blue picture under white, once the next frame is drawn.
  await expect.poll(shaded).toBeGreaterThan(220);
});

test('an automatic theme follows the system while the editor is open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, { theme: 'auto' });
  expect(await colorOf(page, '.iris-modal')).toBe('rgb(255, 255, 255)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => colorOf(page, '.iris-modal')).toBe('rgb(33, 34, 36)');
});

test('the page decides the format and the largest size', async ({ page }) => {
  await open(page, { output: { format: 'image/webp', maxWidth: 600, maxHeight: 5000 } });
  expect(await savedAs(page)).toMatchObject({ type: 'image/webp', width: 600, height: 400 });
  const edits = await page.evaluate(() =>
    (window as unknown as FixtureWindow).editor.getEdits().then(Object.keys),
  );
  expect(edits).not.toContain('resize');
  await page.locator('.iris-button-settings').click();
  await expect(page.locator('.iris-settings')).toBeVisible();
  await expect(page.locator('.iris-settings-format')).toHaveCount(0);
});

test('the order of the buttons changes nothing in the picture', async ({ page }) => {
  await open(page);
  await page.locator('.iris-util-nav-button[data-utility-id="filter"]').click();
  await page.locator('.iris-filter-thumb').nth(2).click();
  await page.locator('.iris-util-nav-button[data-utility-id="frame"]').click();
  await page.locator('.iris-frame-thumb').nth(3).click();
  const before = await savedAs(page);
  const edits = await page.evaluate(() => (window as unknown as FixtureWindow).editor.getEdits());
  await reopen(page, { tools: ['frame', 'resize', 'filter', 'crop'], edits });
  await expect(page.locator('.iris-root[data-tab="frame"]')).toBeVisible();
  expect(await savedAs(page)).toEqual(before);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).editor.getEdits())).toEqual(
    edits,
  );
});

test('a page can leave out parts of the editor', async ({ page }) => {
  const stage = page.locator('.iris-stage');
  const height = async (): Promise<number> => (await stage.boundingBox())?.height ?? 0;
  const dial = page.locator('.iris-dial');
  const choices = page.getByRole('radiogroup', { name: 'Dial' });
  await open(page);
  await expect(dial.filter({ visible: true })).toHaveCount(1);
  await expect(choices).toBeVisible();
  const whole = await height();

  await reopen(page, { hide: ['scale', 'cropShape', 'flipVertical', 'cropHandles'] });
  await expect(page.getByRole('slider', { name: 'Rotation' })).toHaveCount(1);
  await expect(page.getByRole('slider', { name: 'Scale' })).toHaveCount(0);
  await expect(choices).toHaveCount(0);
  await expect(page.locator('.iris-crop-toolbar button')).toHaveText([
    'Rotate left',
    'Flip horizontal',
  ]);
  await expect(page.locator('.iris-handle').first()).toBeHidden();
  const oneDial = await height();
  expect(oneDial).toBeGreaterThan(whole);

  await reopen(page, { hide: ['rotation', 'scale'] });
  await expect(dial).toHaveCount(0);
  await expect.poll(height).toBeGreaterThan(oneDial);

  await reopen(page, { hide: ['topBar', 'toolList'] }, false);
  await expect(page.getByRole('button', { name: 'Rotate left' })).toBeVisible();
  await expect(page.locator('.iris-button-export')).toBeHidden();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect.poll(async () => (await stage.boundingBox())?.x).toBe(0);
  // The keys still work.
  await page.getByRole('button', { name: 'Rotate left' }).click();
  await expect.poll(() => canUndo(page)).toBe(true);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => canUndo(page)).toBe(false);
});

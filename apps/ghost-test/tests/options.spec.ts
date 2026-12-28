import { expect, type Page, test } from '@playwright/test';

/** What a page can change about the editor, in the real bundle. No Ghost needed. */

test.use({ baseURL: 'http://localhost:5175' });

interface Editor {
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

async function reopen(page: Page, options: object): Promise<void> {
  await page.evaluate((given) => {
    const known = window as unknown as FixtureWindow;
    known.editor?.destroy();
    known.editor = known.openEditor(given);
  }, options);
  await expect(page.locator('.iris-util-nav-button').first()).toBeEnabled();
}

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
  const shaded = await page.locator('canvas.iris-stage-image').evaluate(
    (element, [left, top]) => {
      const canvas = element as HTMLCanvasElement;
      const { x, y, width } = canvas.getBoundingClientRect();
      const scale = canvas.width / width;
      const at = [(left - x) * scale, (top - y) * scale] as const;
      return [...(canvas.getContext('2d')?.getImageData(...at, 1, 1).data ?? [])];
    },
    [x + 40, y + 40] as const,
  );
  // The blue picture under white.
  expect(Math.min(...shaded)).toBeGreaterThan(220);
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

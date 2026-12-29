import { expect, type Locator, type Page, test } from '@playwright/test';

/**
 * Escape on a page that keeps it to itself. While the editor is open, Ghost stops the key on
 * `window` for feature images and in its settings, but not for the pictures inside a post.
 */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

type Options = { src: string; util?: string; willClose: () => boolean };
type FixtureWindow = {
  pintura: { openDefaultEditor(options: Options): { destroy(): void } };
  __editor: { destroy(): void };
  /** How often Escape got as far as the page, which closes its own dialogs with it. */
  __escapes: number;
};

async function open(page: Page, util: string, { isBlocked = true, closes = false } = {}) {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    ({ util, isBlocked, closes }) => {
      const host = window as unknown as FixtureWindow;
      const block = (): void =>
        window.addEventListener(
          'keydown',
          (event) => {
            if (event.key === 'Escape') event.stopPropagation();
          },
          { capture: true },
        );
      host.__escapes = 0;
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') host.__escapes++;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 800;
      canvas.getContext('2d')?.fillRect(0, 0, 1200, 800);
      // Ghost blocks once the editor is open. Both ways, as neither may depend on the order.
      if (isBlocked) block();
      host.__editor = host.pintura.openDefaultEditor({
        src: canvas.toDataURL('image/png'),
        util,
        willClose: () => closes,
      });
      if (isBlocked) block();
    },
    { util, isBlocked, closes },
  );
  await expect(page.locator(`.iris-util-nav-button[data-utility-id="${util}"]`)).toBeEnabled();
}

const editor = (page: Page): Locator => page.locator('.iris-editor');
/** The knob that turns whatever is selected. */
const selection = (page: Page): Locator => page.locator('.iris-annotate-rotate-handle');
const useTool = (page: Page, tool: string): Promise<void> =>
  page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).click();

/** Page position of a point given from the middle of the stage. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = await page.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  return [box.x + box.width / 2 + x, box.y + box.height / 2 + y];
}

async function drag(page: Page): Promise<void> {
  await page.mouse.move(...(await at(page, -80, -50)));
  await page.mouse.down();
  await page.mouse.move(...(await at(page, 80, 50)), { steps: 4 });
  await page.mouse.up();
}

for (const isBlocked of [true, false]) {
  test.describe(
    isBlocked ? 'on a page that stops Escape' : 'on a page that lets it through',
    () => {
      test.afterEach(async ({ page }) => {
        await expect(editor(page)).toBeVisible();
      });
      const heard = (page: Page): Promise<number> =>
        page.evaluate(() => (window as unknown as FixtureWindow).__escapes);

      test('deselects a redaction', async ({ page }) => {
        await open(page, 'redact', { isBlocked });
        await drag(page);
        await expect(selection(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(selection(page)).toBeHidden();
        expect(await heard(page)).toBe(0);
      });

      test('deselects a drawing', async ({ page }) => {
        await open(page, 'annotate', { isBlocked });
        await useTool(page, 'rect');
        await drag(page);
        await expect(selection(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(selection(page)).toBeHidden();
        expect(await heard(page)).toBe(0);
      });

      test('deselects a sticker, and closes the list of emoji', async ({ page }) => {
        await open(page, 'sticker', { isBlocked });
        await page.locator('.iris-sticker-tile').first().click();
        await expect(selection(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(selection(page)).toBeHidden();

        await page.getByRole('button', { name: 'More emoji' }).click();
        const picker = page.locator('.iris-sticker-emoji-picker');
        await expect(picker.locator('input')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(picker).toBeHidden();
        expect(await heard(page)).toBe(0);
      });

      test('finishes a text and keeps it', async ({ page }) => {
        await open(page, 'annotate', { isBlocked });
        await useTool(page, 'text');
        await page.mouse.click(...(await at(page, 0, 0)));
        const field = page.locator('.iris-annotate-text-editor');
        await expect(field).toBeFocused();
        await page.keyboard.type('Hello');
        await page.keyboard.press('Escape');
        await expect(field).toBeHidden();
        // Selected now, so the next one lets go of it.
        await expect(selection(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(selection(page)).toBeHidden();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
        expect(await heard(page)).toBe(0);
      });

      test('ends a path', async ({ page }) => {
        await open(page, 'annotate', { isBlocked });
        await useTool(page, 'path');
        await page.mouse.click(...(await at(page, -100, 0)));
        await page.mouse.click(...(await at(page, 0, 60)));
        // It has its handles once it is done.
        await expect(selection(page)).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(selection(page)).toBeVisible();
        expect(await heard(page)).toBe(0);
      });

      test('closes only what is on top', async ({ page }) => {
        await open(page, 'crop', { isBlocked });
        const settings = page.locator('.iris-settings');
        const list = page.getByRole('listbox');
        await page.getByRole('button', { name: 'Settings' }).click();
        await page.locator('.iris-settings-format').click();
        await expect(list).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(list).toHaveCount(0);
        await expect(settings).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(settings).toHaveCount(0);

        await page.keyboard.press('Shift+?');
        const shortcuts = page.locator('.iris-nested-overlay');
        await expect(shortcuts).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(shortcuts).toHaveCount(0);
        expect(await heard(page)).toBe(0);
      });

      test('never closes the editor when the page refuses', async ({ page }) => {
        await open(page, 'crop', { isBlocked });
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        // `afterEach` checks that it is still there.
      });
    },
  );
}

test('lets go first, and closes the editor with the next one', async ({ page }) => {
  await open(page, 'redact', { isBlocked: false, closes: true });
  await drag(page);
  await expect(selection(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(selection(page)).toBeHidden();
  await expect(editor(page)).toBeVisible();
  page.on('dialog', (dialog) => dialog.accept());
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);
});

test('leaves Escape to a word that is still being put together', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can be made to put a word together.');
  await open(page, 'annotate', { isBlocked: false, closes: true });
  let asked = false;
  page.on('dialog', (dialog) => {
    asked = true;
    return dialog.accept();
  });
  await useTool(page, 'text');
  await page.mouse.click(...(await at(page, 0, 0)));
  const field = page.locator('.iris-annotate-text-editor');
  await expect(field).toBeFocused();
  const keyboard = await page.context().newCDPSession(page);
  const compose = (text: string): Promise<unknown> =>
    keyboard.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
  await compose('にほ');
  await expect(field).toHaveValue('にほ');
  await page.keyboard.press('Escape');
  await expect(field).toBeVisible();
  await expect(editor(page)).toBeVisible();
  expect(asked).toBe(false);

  await keyboard.send('Input.insertText', { text: '日本' });
  await expect(field).toHaveValue('日本');
  await page.keyboard.press('Escape');
  await expect(field).toBeHidden();
  await expect(selection(page)).toBeVisible();
});

test('leaves no key listener behind when it closes', async ({ page }) => {
  await page.addInitScript(() => {
    const listeners: unknown[] = [];
    Object.assign(window, { __keyListeners: listeners });
    const { addEventListener, removeEventListener } = window;
    window.addEventListener = (type: string, listener: unknown, options: unknown) => {
      if (type === 'keydown') listeners.push(listener);
      Reflect.apply(addEventListener, window, [type, listener, options]);
    };
    window.removeEventListener = (type: string, listener: unknown, options: unknown) => {
      if (type === 'keydown') listeners.splice(listeners.indexOf(listener), 1);
      Reflect.apply(removeEventListener, window, [type, listener, options]);
    };
  });
  const count = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { __keyListeners: unknown[] }).__keyListeners.length);
  await open(page, 'redact', { isBlocked: false, closes: true });
  await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
  await expect(page.locator('.iris-annotate-panel')).toBeVisible();
  await page.locator('.iris-util-nav-button[data-utility-id="sticker"]').click();
  await page.getByRole('button', { name: 'More emoji' }).click();
  await expect(page.locator('.iris-sticker-emoji-picker input')).toBeFocused();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('.iris-settings-format').click();
  await expect(page.getByRole('listbox')).toBeVisible();
  expect(await count()).toBeGreaterThan(3);
  await page.evaluate(() => (window as unknown as FixtureWindow).__editor.destroy());
  await expect(editor(page)).toHaveCount(0);
  // A list that was open lets go at the next key.
  await page.keyboard.press('a');
  expect(await count()).toBe(0);
});

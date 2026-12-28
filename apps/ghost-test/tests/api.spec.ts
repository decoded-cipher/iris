import { expect, type Locator, type Page, test } from '@playwright/test';
import { tabKey } from './tab-key.js';

/** What a page can do with an editor from code, with the real tools and a real canvas. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1280, height: 800 },
});

interface Editor {
  readonly hasEdits: boolean;
  readonly canUndo: boolean;
  load(src: string): Promise<void>;
  export(options?: object): Promise<File>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  reset(): Promise<void>;
  on(event: string, listener: (payload: unknown) => void): void;
}
type FixtureWindow = {
  openEditor(options?: object): Editor;
  picture(width: number, height: number, color: string): string;
  look(file: File): Promise<{ type: string; size: number[]; dark: number }>;
  editor: Editor;
  events: Array<[string, unknown]>;
};

/** Open an editor in a box on the page, and note its events. Options come as code, for functions. */
async function open(page: Page, options = '{}'): Promise<Locator> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate((code) => {
    const w = window as unknown as FixtureWindow;
    document.body.innerHTML = '<div id="box" style="width: 1100px; height: 700px"></div>';
    w.picture = (width, height, color) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [width, height];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      return canvas.toDataURL('image/png');
    };
    w.look = async (file) => {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(bitmap, 0, 0);
      const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) {
        if ((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0) < 60) dark++;
      }
      return { type: file.type, size: [bitmap.width, bitmap.height], dark };
    };
    const container = document.getElementById('box');
    w.events = [];
    w.editor = w.openEditor({ container, ...new Function(`return (${code})`)() });
    for (const event of ['load', 'change', 'process', 'loaderror', 'saveerror']) {
      w.editor.on(event, (payload) => w.events.push([event, payload]));
    }
  }, options);
  const box = page.locator('#box');
  await expect(tab(box, 'crop')).toBeEnabled();
  return box;
}

const tab = (editor: Locator, tool: string): Locator =>
  editor.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
const events = (page: Page, name: string): Promise<unknown[]> =>
  page.evaluate(
    (wanted) =>
      (window as unknown as FixtureWindow).events
        .filter(([event]) => event === wanted)
        .map(([, payload]) => payload),
    name,
  );
const look = (
  page: Page,
  options?: object,
): Promise<{ type: string; size: number[]; dark: number }> =>
  page.evaluate(async (wanted) => {
    const w = window as unknown as FixtureWindow;
    return w.look(await w.editor.export(wanted));
  }, options);

/** Open a text box in the middle of the picture. */
async function startText(page: Page, editor: Locator): Promise<Locator> {
  await tab(editor, 'annotate').click();
  await editor.locator('.iris-annotate-tool[data-tool="text"]').click();
  const box = await editor.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  await page.mouse.click(box.x + box.width / 2 - 60, box.y + box.height / 2 - 20);
  const field = editor.locator('.iris-annotate-text-editor');
  await expect(field).toBeFocused();
  return field;
}

test('exports right after opening, in the format asked for', async ({ page }) => {
  await open(page);
  const early = await page.evaluate(async () => {
    const w = window as unknown as FixtureWindow;
    const place = document.createElement('div');
    place.style.cssText = 'width: 600px; height: 500px';
    document.body.append(place);
    const editor = w.openEditor({ container: place, src: w.picture(300, 200, '#0a0') });
    return w.look(await editor.export());
  });
  expect(early).toMatchObject({ type: 'image/png', size: [300, 200] });
  expect(await look(page, { format: 'image/jpeg', quality: 0.5 })).toMatchObject({
    type: 'image/jpeg',
    size: [1200, 800],
  });
  expect(await events(page, 'process')).toEqual([]);
});

test('an export has the text being written, and leaves the writer alone', async ({ page }) => {
  const editor = await open(page);
  const field = await startText(page, editor);
  await page.keyboard.type('HELLO');
  expect((await look(page)).dark).toBeGreaterThan(200);
  await expect(field).toBeFocused();
  await page.keyboard.type('!');
  await expect(field).toHaveValue('HELLO!');
});

test('undo and reset from code take a text being written with them', async ({ page }) => {
  const editor = await open(page);
  const field = await startText(page, editor);
  await page.keyboard.type('HELLO');
  await page.evaluate(() => (window as unknown as FixtureWindow).editor.undo());
  await expect(field).toBeHidden();
  expect((await look(page)).dark).toBe(0);
  await startText(page, editor);
  await page.keyboard.type('AGAIN');
  await page.evaluate(() => (window as unknown as FixtureWindow).editor.reset());
  await expect(field).toBeHidden();
  expect((await look(page)).dark).toBe(0);
  await editor.getByRole('button', { name: 'Undo' }).click();
  expect((await look(page)).dark).toBeGreaterThan(200);
});

test('looking at every tool is no change', async ({ page }) => {
  const editor = await open(page);
  for (const tool of [
    'finetune',
    'filter',
    'annotate',
    'sticker',
    'fill',
    'redact',
    'frame',
    'resize',
    'crop',
  ]) {
    await tab(editor, tool).click();
    await expect(tab(editor, tool)).toHaveAttribute('aria-selected', 'true');
  }
  expect(await events(page, 'change')).toEqual([]);
  await editor.getByRole('button', { name: 'Flip horizontal' }).click();
  await expect
    .poll(() => events(page, 'change'))
    .toEqual([{ hasEdits: true, canUndo: true, canRedo: false }]);
});

test('another picture replaces the first, edits, zoom and all', async ({ page }) => {
  const editor = await open(page);
  await startText(page, editor);
  await page.keyboard.type('OLD');
  await editor.getByRole('button', { name: 'Zoom in' }).click();
  await page.evaluate(() => {
    const w = window as unknown as FixtureWindow;
    return w.editor.load(w.picture(500, 900, '#c33'));
  });
  await expect(tab(editor, 'annotate')).toHaveAttribute('aria-selected', 'true');
  await expect(editor.locator('.iris-annotate-text-editor')).toBeHidden();
  await expect(editor.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect(await look(page)).toEqual({ type: 'image/png', size: [500, 900], dark: 0 });
  expect(await events(page, 'load')).toEqual([
    { width: 1200, height: 800 },
    { width: 500, height: 900 },
  ]);
  await startText(page, editor);
  await page.keyboard.type('NEW');
  expect((await look(page)).dark).toBeGreaterThan(50);
});

test('a picture that fails to open leaves the one there, and its edits', async ({ page }) => {
  const editor = await open(page);
  await editor.getByRole('button', { name: 'Flip horizontal' }).click();
  const outcome = await page.evaluate(() =>
    (window as unknown as FixtureWindow).editor.load('/missing.png').then(
      () => 'opened',
      () => 'failed',
    ),
  );
  expect(outcome).toBe('failed');
  expect(await events(page, 'loaderror')).toHaveLength(1);
  await expect(editor.getByRole('alert')).toContainText('couldn’t be opened');
  await expect(editor.getByRole('button', { name: 'Undo' })).toBeEnabled();
  expect((await look(page)).size).toEqual([1200, 800]);
});

for (const kind of ['a <dialog>', 'a dialog of its own'] as const) {
  test(`the page can ask before closing with ${kind}, by keyboard`, async ({
    page,
    browserName,
  }) => {
    await open(page);
    await page.evaluate((isNative) => {
      const w = window as unknown as FixtureWindow & { asked: number };
      w.asked = 0;
      const confirm = (question: string): Promise<boolean> => {
        w.asked++;
        const dialog = document.createElement(isNative ? 'dialog' : 'div');
        dialog.id = 'ask';
        dialog.style.cssText = 'position: fixed; inset: 40% 30%; z-index: 2147483647';
        dialog.innerHTML = `<p>${question}</p><button id="stay">Stay</button><button id="leave">Leave</button>`;
        document.body.append(dialog);
        if (dialog instanceof HTMLDialogElement) dialog.showModal();
        const [stay, leave] = [...dialog.querySelectorAll('button')];
        stay?.focus();
        return new Promise((resolve) => {
          const answer = (yes: boolean): void => {
            dialog.remove();
            resolve(yes);
          };
          stay?.addEventListener('click', () => answer(false));
          leave?.addEventListener('click', () => answer(true));
          if (isNative) dialog.addEventListener('close', () => answer(false));
          // Resolves before the same key press reaches the document, where the editor listens.
          else
            dialog.onkeydown = ({ key }) => {
              if (key === 'Escape') answer(false);
            };
        });
      };
      w.openEditor({ confirm });
    }, kind === 'a <dialog>');
    const full = page.locator('[data-iris-host="page"]');
    const asked = (): Promise<number> =>
      page.evaluate(() => (window as unknown as { asked: number }).asked);
    await expect(tab(full, 'crop')).toBeEnabled();
    await full.getByRole('button', { name: 'Flip horizontal' }).click();

    await page.keyboard.press('Escape');
    await expect(page.locator('#stay')).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(page.locator('#leave')).toBeFocused();
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Escape');
    await expect(page.locator('#ask')).toHaveCount(0);
    expect(await asked()).toBe(1);
    await expect(full.getByRole('button', { name: 'Undo' })).toBeEnabled();

    // The keys are the editor's again, a moment after the answer.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
    await page.keyboard.press('Control+z');
    await expect(full.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await page.keyboard.press('Control+Shift+z');
    await expect(full.getByRole('button', { name: 'Undo' })).toBeEnabled();
    await full.getByRole('button', { name: 'Close image editor' }).click();
    await page.locator('#leave').click();
    await expect(full).toHaveCount(0);
    expect(await asked()).toBe(2);
  });
}

test('uses the fonts and the storage of the page, for each editor its own', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (!request.url().includes('localhost')) requests.push(request.url());
  });
  await page.route(/bunny/, (route) => route.abort());
  const editor = await open(
    page,
    `{ storage: null, fonts: [
      { label: 'Wide', family: '"Courier New", monospace' },
      { label: 'Broken', family: 'a b, , "' },
      { label: 'Narrow', family: 'Georgia, serif' },
    ] }`,
  );
  const field = await startText(page, editor);
  await page.keyboard.type('iiii');
  await expect(field).toHaveCSS('font-family', /^"?Courier New"?, monospace/);
  await editor.getByRole('combobox', { name: 'Font', exact: true }).click();
  await expect(page.getByRole('option')).toHaveText(['Wide', 'Narrow']);
  await page.getByRole('option', { name: 'Narrow' }).click();
  await expect(field).toHaveCSS('font-family', /^Georgia, serif/);
  expect((await look(page)).dark).toBeGreaterThan(20);
  expect(requests).toEqual([]);

  await editor.getByRole('button', { name: 'Settings' }).click();
  await editor.getByRole('switch', { name: 'Remember my drawing colour and width' }).click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);

  // The next one has the usual fonts, and asks for them.
  await page.evaluate(() => {
    const place = document.createElement('div');
    place.id = 'second';
    place.style.cssText = 'width: 1000px; height: 600px';
    document.body.prepend(place);
    (window as unknown as FixtureWindow).openEditor({ container: place });
  });
  const second = page.locator('#second');
  await expect(tab(second, 'crop')).toBeEnabled();
  await expect(await startText(page, second)).toHaveCSS('font-family', /^-apple-system/);
  expect(requests).toHaveLength(1);
  await expect(field).toHaveCSS('font-family', /^Georgia, serif/);
});

test('undo takes a setting back that was not there before', async ({ page }) => {
  const editor = await open(page);
  await tab(editor, 'frame').click();
  await editor.getByRole('radio', { name: 'Mat' }).click();
  const size = editor.locator('.iris-number-button[data-setting="size"]');
  await expect(size).toHaveText('25%');
  await size.click();
  await editor.getByRole('slider', { name: 'Size' }).press('End');
  await page.keyboard.press('Escape');
  await expect(size).toHaveText('100%');
  await editor.getByRole('button', { name: 'Undo' }).click();
  await expect(size).toHaveText('25%');

  // Another frame starts with its own settings.
  await editor.getByRole('button', { name: 'Redo' }).click();
  await expect(size).toHaveText('100%');
  await editor.getByRole('radio', { name: 'Line' }).click();
  await expect(size).toHaveText('3%');
});

test('undo from code first takes in a number being typed', async ({ page }) => {
  const editor = await open(page);
  const step = (name: 'undo' | 'redo') =>
    page.evaluate((which) => (window as unknown as FixtureWindow).editor[which](), name);
  await tab(editor, 'resize').click();
  const [width, height] = [editor.getByLabel('Width'), editor.getByLabel('Height')];
  await width.fill('600');
  await width.press('Enter');
  await height.pressSequentially('100');

  await step('undo');
  await expect(width).toHaveValue('600');
  // Empty: it follows the width.
  await expect(height).toHaveValue('');
  await step('redo');
  await expect(height).toHaveValue('100');
  await step('undo');
  await step('undo');
  await expect(width).toHaveValue('');
  await step('redo');
  await expect(width).toHaveValue('600');
  await expect(height).toHaveValue('');
});

test('an open list closes when code changes the picture', async ({ page }) => {
  const editor = await open(page);
  await startText(page, editor);
  await page.keyboard.type('HELLO');
  await editor.getByRole('combobox', { name: 'Font', exact: true }).click();
  await expect(editor.getByRole('listbox')).toBeVisible();
  await page.evaluate(() => (window as unknown as FixtureWindow).editor.reset());
  await expect(editor.getByRole('listbox')).toHaveCount(0);
  // Nothing is left over the editor.
  await editor.getByRole('button', { name: 'Undo' }).click();
});

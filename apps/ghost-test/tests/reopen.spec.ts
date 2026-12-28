import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from '@playwright/test';

/** Edits kept as JSON make the same picture again, and can go on as if nothing happened. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1280, height: 900 },
});

interface Editor {
  readonly hasEdits: boolean;
  readonly canUndo: boolean;
  export(options: object): Promise<File>;
  getEdits(): Promise<object>;
  on(event: string, listener: () => void): void;
}
type FixtureWindow = {
  openEditor(options: object): Editor;
  editor: Editor;
  changes: number;
  /** Fonts that were there when the picture opened. */
  fonts: string[];
};

/**
 * A fresh page with an editor on a picture that is partly see-through. The font service
 * answers later than Save would wait, with a font every computer has.
 */
async function open(page: Page, edits: string | null = null, hasFontService = true): Promise<void> {
  await page.route(/fonts\.bunny\.net/, async (route) => {
    if (!hasFontService) return route.abort();
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fulfill({
      contentType: 'text/css',
      body: `@font-face { font-family: "Inter"; font-weight: 400;
        src: local("Courier New"), local("Liberation Mono"), local("DejaVu Sans Mono"); }`,
    });
  });
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate((json) => {
    const w = window as unknown as FixtureWindow;
    document.body.innerHTML = '<div id="box" style="width: 1200px; height: 850px"></div>';
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [900, 600];
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const colors = ctx.createLinearGradient(0, 0, 900, 600);
    for (const [at, color] of ['#c33', '#dd6', '#3a7', '#26c'].entries()) {
      colors.addColorStop(at / 3, color);
    }
    ctx.fillStyle = colors;
    ctx.fillRect(0, 0, 900, 600);
    ctx.clearRect(300, 200, 120, 90);
    w.changes = 0;
    w.editor = w.openEditor({
      container: document.getElementById('box'),
      src: canvas.toDataURL('image/png'),
      edits: json === null ? null : JSON.parse(json),
    });
    w.editor.on('change', () => w.changes++);
    w.editor.on('load', () => {
      const loaded = [...document.fonts].filter(({ status }) => status === 'loaded');
      w.fonts = loaded.map(({ family }) => family.replaceAll('"', ''));
    });
  }, edits);
}

const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
async function goTo(page: Page, tool: string): Promise<void> {
  await tab(page, tool).click();
  await expect(tab(page, tool)).toHaveAttribute('aria-selected', 'true');
}

/** Drag between two points, given as shares of the stage. */
async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  const box = await page.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  const at = ([x, y]: [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 6 });
  await page.mouse.up();
}

const getEdits = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const { editor } = window as unknown as FixtureWindow;
    return JSON.stringify(await editor.getEdits());
  });

/** The edited picture, as an address. */
const exported = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const { editor } = window as unknown as FixtureWindow;
    const file = await editor.export({ format: 'image/png' });
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  });

/** Sizes of two pictures, and the most any colour of any pixel differs between them. */
const compare = (page: Page, one: string, other: string): Promise<object> =>
  page.evaluate(
    async (addresses) => {
      const [a, b] = await Promise.all(
        addresses.map(async (address) => {
          const bitmap = await createImageBitmap(await (await fetch(address)).blob());
          const canvas = document.createElement('canvas');
          [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
          const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
          ctx.drawImage(bitmap, 0, 0);
          return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        }),
      );
      if (!a || !b) throw new Error('No picture');
      let most = a.data.length === b.data.length ? 0 : 255;
      for (const [i, value] of a.data.entries()) {
        most = Math.max(most, Math.abs(value - (b.data[i] ?? 0)));
      }
      return { sizes: [a.width === b.width, a.height === b.height], most };
    },
    [one, other],
  );
const SAME = { sizes: [true, true], most: 0 };

/** Leave something behind with every tool. */
async function useEveryTool(page: Page): Promise<void> {
  await expect(tab(page, 'crop')).toBeEnabled();
  await page.getByRole('button', { name: 'Rotate left' }).click();
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  const rotation = page.getByRole('slider', { name: 'Rotation' });
  for (let step = 0; step < 7; step++) await rotation.press('ArrowRight');
  const handle = await page.locator('.iris-handle[data-direction="br"]').boundingBox();
  if (!handle) throw new Error('no handle');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x - 70, handle.y - 90, { steps: 6 });
  await page.mouse.up();

  await goTo(page, 'filter');
  await page.locator('.iris-filter-thumb[data-preset-id="chrome"]').click();
  await goTo(page, 'finetune');
  await page.getByRole('slider', { name: 'Brightness' }).press('PageUp');
  await goTo(page, 'redact');
  await drag(page, [0.42, 0.6], [0.52, 0.7]);
  await goTo(page, 'fill');
  await page.locator('.iris-fill-swatch[data-color="#0074d9"]').click();
  await goTo(page, 'frame');
  await page.locator('.iris-frame-thumb[data-preset-id="polaroid"]').click();

  await goTo(page, 'annotate');
  for (const tool of ['rect', 'ellipse', 'arrow', 'freehand', 'highlight']) {
    await page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).click();
    await drag(page, [0.47, 0.3], [0.55, 0.5]);
  }
  await page.locator('.iris-annotate-tool[data-tool="text"]').click();
  await drag(page, [0.42, 0.35], [0.42, 0.35]);
  await expect(page.locator('.iris-annotate-text-editor')).toBeFocused();
  await page.keyboard.type('Hello');
  await page.getByRole('combobox', { name: 'Font', exact: true }).click();
  await page.getByRole('option', { name: 'Inter' }).click();
  await page.keyboard.press('Escape');
  await goTo(page, 'sticker');
  for (const set of ['Emoji', 'Markers', 'AI labels']) {
    await page.locator('.iris-sticker-set', { hasText: set }).click();
    await page.locator('.iris-sticker-strip button').first().click();
  }
  // One of the user's own, from a file that doesn't say what it is.
  const drawings = JSON.parse(await getEdits(page)).annotate.length;
  await page.locator('.iris-sticker-panel input[type="file"]').setInputFiles({
    name: 'logo',
    mimeType: '',
    buffer: readFileSync(join(import.meta.dirname, 'fixtures/feature.png')),
  });
  await expect
    .poll(async () => JSON.parse(await getEdits(page)).annotate.length)
    .toBe(drawings + 1);
  await goTo(page, 'resize');
  await page.getByLabel('Width').fill('300');
  await page.getByLabel('Height').fill('500');
  await page.getByLabel('Height').press('Enter');
}

test('every edit comes back from JSON, down to the pixel', async ({ page }) => {
  await open(page);
  await useEveryTool(page);
  const edits = await getEdits(page);
  const tools = ['flip', 'rotate', 'crop', 'filter', 'finetune', 'redact', 'fill', 'frame'];
  expect(JSON.parse(edits)).toMatchObject(
    Object.fromEntries([...tools, 'annotate', 'resize'].map((tool) => [tool, expect.anything()])),
  );
  const kinds = JSON.parse(edits).annotate.map(({ kind }: { kind: string }) => kind);
  expect(new Set(kinds)).toEqual(
    new Set(['rect', 'ellipse', 'arrow', 'freehand', 'highlight', 'text', 'emoji', 'sticker']),
  );
  const first = await exported(page);
  await goTo(page, 'crop');
  await page.getByRole('button', { name: 'Rotate left' }).click();
  const turned = await exported(page);

  await open(page, edits);
  // At once, before anything was on screen.
  expect(await compare(page, first, await exported(page))).toEqual(SAME);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).fonts)).toEqual(['Inter']);
  await page.getByRole('button', { name: 'Rotate left' }).click();
  expect(await compare(page, turned, await exported(page))).toEqual(SAME);
  // Undone, it is as it was opened, with nothing more to undo.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect(JSON.parse(await getEdits(page))).toEqual(JSON.parse(edits));
});

test('looking at every tool changes nothing in reopened edits', async ({ page }) => {
  await open(page);
  await useEveryTool(page);
  const edits = await getEdits(page);
  await open(page, edits);
  for (const tool of ['finetune', 'filter', 'annotate', 'sticker', 'fill', 'redact', 'frame']) {
    await goTo(page, tool);
  }
  await goTo(page, 'resize');
  await goTo(page, 'crop');
  expect(JSON.parse(await getEdits(page))).toEqual(JSON.parse(edits));
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).changes)).toBe(0);
});

test('the smallest drawings can be opened again too', async ({ page }) => {
  await open(page);
  await goTo(page, 'annotate');
  const drags: Array<[tool: string, x: number, y: number, length?: number]> = [
    ['rect', 0.2, 0.25, 0.01],
    ['ellipse', 0.5, 0.25, 0.01],
    ['line', 0.8, 0.25, 0.01],
    ['arrow', 0.2, 0.75, 0.01],
    // A single press leaves a dot.
    ['freehand', 0.45, 0.75],
    ['highlight', 0.6, 0.75],
    ['eraser', 0.2, 0.25],
    ['path', 0.8, 0.75, 0.02],
  ];
  for (const [tool, x, y, length = 0] of drags) {
    await page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).click();
    await drag(page, [x, y], [x + length, y + length]);
  }
  const edits = await getEdits(page);
  expect(JSON.parse(edits).annotate.map(({ kind }: { kind: string }) => kind)).toEqual([
    'ellipse',
    'arrow',
    'arrow',
    'freehand',
    'highlight',
    'path',
  ]);
  await open(page, edits);
  expect(JSON.parse(await getEdits(page))).toEqual(JSON.parse(edits));
});

test('texts open and save without the font service', async ({ page }) => {
  const text = {
    kind: 'text',
    x: 100,
    y: 100,
    text: 'Hello',
    fontSize: 90,
    color: '#000000',
    textAlign: 'left',
    fontFamily: 'inter',
    fontWeight: 'normal',
    fontStyle: 'normal',
  };
  const edits = { version: 1, picture: { width: 900, height: 600 }, annotate: [text] };
  await open(page, JSON.stringify(edits), false);
  const start = Date.now();
  const withText = await exported(page);
  for (const tool of ['annotate', 'resize', 'crop']) await goTo(page, tool);
  // Well before the longest wait for one font.
  expect(Date.now() - start).toBeLessThan(2500);
  await open(page, null, false);
  expect(await compare(page, withText, await exported(page))).not.toEqual(SAME);
});

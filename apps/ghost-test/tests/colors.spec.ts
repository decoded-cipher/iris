import { expect, type Page, test } from '@playwright/test';

/** Photos of phones have stronger colours than an ordinary canvas can hold. They must stay. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

interface Editor {
  export(options: object): Promise<File>;
  on(event: string, listener: (event: { message: string }) => void): void;
  destroy(): void;
}
type FixtureWindow = { openEditor(options: object): Editor; editor: Editor };

const FORMATS = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const NO_TONES = { brightness: 0, contrast: 0, saturation: 0, exposure: 0, temperature: 0 };
/** One for every step of a save, none of which changes the red in the middle of its half. */
const EDITS = {
  version: 1,
  picture: { width: 800, height: 600 },
  flip: { horizontal: false, vertical: true },
  crop: { x: 0, y: 0, width: 780, height: 580 },
  finetune: { ...NO_TONES, gamma: 5, clarity: 0, vignette: 0 },
  redact: [{ x: 500, y: 100, width: 200, height: 200, mode: 'blur', color: '#000000' }],
  fill: { color: '#ffffff' },
  frame: { presetId: 'polaroid', color: '#ffffff' },
  annotate: [
    { kind: 'highlight', points: [{ x: 500, y: 500 }], color: '#ffff00', strokeWidth: 20 },
  ],
  resize: { scaleX: 0.5, scaleY: 0.5, lockAspect: true },
};

/** Whether this browser has canvases with more colours. Firefox has none here. */
const hasWideColors = (page: Page): Promise<boolean> =>
  page.evaluate(
    () =>
      document
        .createElement('canvas')
        .getContext('2d', { colorSpace: 'display-p3' })
        ?.getContextAttributes?.().colorSpace === 'display-p3',
  );

/** The camera's details in a photo, with its make: "Phone". */
const DETAILS = [
  ...[0xff, 0xe1, 0, 40, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 42, 0, 8, 0, 0, 0],
  ...[1, 0, 0x0f, 0x01, 2, 0, 6, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0],
  ...[0x50, 0x68, 0x6f, 0x6e, 0x65, 0],
];

/** Opens a photo that is red on the left and grey on the right. */
async function open(page: Page, red: string, options: object = {}): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    async ([red, options, details]) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [800, 600];
      const colorSpace = red.startsWith('color') ? 'display-p3' : 'srgb';
      const ctx = canvas.getContext('2d', { colorSpace }) as CanvasRenderingContext2D;
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 800, 600);
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, 400, 600);
      const plain = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 1),
      );
      if (!plain) throw new Error('no photo');
      const parts = [plain.slice(0, 2), new Uint8Array(details), plain.slice(2)];
      const photo = new Blob(parts, { type: 'image/jpeg' });
      const host = window as unknown as FixtureWindow;
      host.editor = host.openEditor({ src: photo, ...options });
      await new Promise<void>((resolve, reject) => {
        host.editor.on('load', () => resolve());
        host.editor.on('loaderror', ({ message }) => reject(new Error(message)));
      });
    },
    [red, options, DETAILS] as const,
  );
}

const STRONG_RED = 'color(display-p3 1 0 0)';
const ORDINARY_RED = '#ff0000';

/** The colour in the middle of the left half of a saved file, among the strong ones. */
const savedRed = (page: Page, format: string, options: object = {}): Promise<number[] | string> =>
  page.evaluate(
    async ([format, options]) => {
      const { editor } = window as unknown as FixtureWindow;
      const file = await editor.export({ format, ...options });
      if (file.type !== format) return file.type;
      const picture = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [picture.width, picture.height];
      const ctx = canvas.getContext('2d', { colorSpace: 'display-p3' }) as CanvasRenderingContext2D;
      ctx.drawImage(picture, 0, 0);
      const [x, y] = [Math.round(picture.width / 4), Math.round(picture.height / 2)];
      return [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
    },
    [format, options] as const,
  );

const isStrong = (color: number[] | string): boolean =>
  typeof color !== 'string' && (color[0] ?? 0) > 250 && Math.max(...color.slice(1)) < 8;

test('a photo keeps its strong colours in every format', async ({ page, browserName }) => {
  await open(page, STRONG_RED);
  test.skip(!(await hasWideColors(page)), 'no canvas with more colours');
  for (const format of FORMATS) {
    const color = await savedRed(page, format);
    // Not every browser writes AVIF.
    if (format === 'image/avif' && typeof color === 'string') continue;
    // Safari has no WebP of its own, and the one made for it has only the ordinary colours.
    const expected = format !== 'image/webp' || browserName !== 'webkit';
    expect(isStrong(color), `${format}: ${color}`).toBe(expected);
  }
});

test('they stay when the photo keeps its details', async ({ page }) => {
  await open(page, STRONG_RED, { output: { stripMetadata: false } });
  test.skip(!(await hasWideColors(page)), 'no canvas with more colours');
  const text = await page.evaluate(async () => {
    const { editor } = window as unknown as FixtureWindow;
    const file = await editor.export({ format: 'image/jpeg' });
    return new TextDecoder('latin1').decode(await file.arrayBuffer());
  });
  expect(text).toContain('Phone');
  expect(text).toContain('ICC_PROFILE');
  const color = await savedRed(page, 'image/jpeg');
  expect(isStrong(color), String(color)).toBe(true);
});

test('they stay through every edit', async ({ page }) => {
  await open(page, STRONG_RED, { edits: EDITS });
  test.skip(!(await hasWideColors(page)), 'no canvas with more colours');
  const color = await savedRed(page, 'image/png');
  expect(isStrong(color), String(color)).toBe(true);
});

test('they stay where a canvas cannot be asked for its colours', async ({ page }) => {
  // Safari, for an offscreen canvas. The engine the tests run in can already do it.
  await page.addInitScript(() => {
    Reflect.deleteProperty(OffscreenCanvasRenderingContext2D.prototype, 'getContextAttributes');
  });
  const redact = [{ x: 100, y: 200, width: 200, height: 200, mode: 'blur', color: '#000000' }];
  await open(page, STRONG_RED, { edits: { version: 1, picture: EDITS.picture, redact } });
  test.skip(!(await hasWideColors(page)), 'no canvas with more colours');
  const color = await savedRed(page, 'image/jpeg');
  expect(isStrong(color), String(color)).toBe(true);
});

test('every tool shows them too', async ({ page }) => {
  await open(page, STRONG_RED);
  test.skip(!(await hasWideColors(page)), 'no canvas with more colours');
  const tools = page.locator('.iris-util-nav-button');
  for (const tool of await tools.all()) {
    await tool.click();
    await expect(tool).toHaveAttribute('aria-selected', 'true');
    const name = await tool.getAttribute('data-utility-id');
    // The strongest red anywhere on the canvases that show the picture.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            let best = 255;
            for (const canvas of document.querySelectorAll<HTMLCanvasElement>(
              '.iris-editor canvas',
            )) {
              const ctx = canvas.getContext('2d');
              if (!ctx || canvas.width < 300) continue;
              const middle = Math.round(canvas.height / 2);
              const strong = { colorSpace: 'display-p3' } as const;
              const { data } = ctx.getImageData(0, middle, canvas.width, 1, strong);
              for (let i = 0; i < data.length; i += 4) {
                const [r = 0, g = 0, b = 0, a = 0] = data.subarray(i, i + 4);
                if (r > 240 && a === 255) best = Math.min(best, Math.max(g, b));
              }
            }
            return best;
          }),
        { message: String(name) },
      )
      .toBeLessThan(8);
  }
});

test('an ordinary photo is saved as it always was', async ({ page }) => {
  await open(page, ORDINARY_RED);
  const same = await page.evaluate(async () => {
    const { editor } = window as unknown as FixtureWindow;
    const canvas = document.querySelector<HTMLCanvasElement>('.iris-stage-image');
    const settings = canvas?.getContext('2d')?.getContextAttributes?.();
    const file = await editor.export({ format: 'image/png' });
    const text = new TextDecoder('latin1').decode(await file.arrayBuffer());
    return { colorSpace: settings?.colorSpace ?? 'srgb', hasWideProfile: /Display P3/.test(text) };
  });
  expect(same).toEqual({ colorSpace: 'srgb', hasWideProfile: false });
});

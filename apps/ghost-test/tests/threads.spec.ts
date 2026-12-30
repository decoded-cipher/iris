import { expect, type Page, test } from '@playwright/test';

/** Slow work happens in the background where it can, and gives the same file where it can't. */

test.use({ baseURL: 'http://localhost:5175' });

interface Editor {
  readonly hasEdits: boolean;
  load(src: string): Promise<void>;
  export(options: object): Promise<File>;
  on(event: string, listener: () => void): void;
  destroy(): void;
}
type FixtureWindow = {
  openEditor(options: object): Editor;
  photo(seed: number): string;
  /** Open an editor on a photo, in place of the one before. */
  start(seed: number, finetune?: object): Promise<void>;
  editor?: Editor;
  problems: string[];
};

const TONES = { brightness: 10, contrast: 0, saturation: 20, exposure: 0, temperature: 15 };
const EDITS = { ...TONES, gamma: 0, clarity: 60, vignette: 30 };

async function prepare(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    const w = window as unknown as FixtureWindow;
    w.problems = [];
    window.addEventListener('unhandledrejection', ({ reason }) => w.problems.push(String(reason)));
    w.photo = (seed) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [2400, 1600];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = `hsl(${(i * 47 * seed) % 360} 60% ${20 + (i % 60)}% / ${i % 5 ? 1 : 0.4})`;
        ctx.fillRect((i * 7919) % 2400, (i * 104_729) % 1600, 90 + (i % 200), 70 + (i % 120));
      }
      return canvas.toDataURL('image/png');
    };
    w.start = async (seed, finetune) => {
      w.editor?.destroy();
      const picture = { width: 2400, height: 1600 };
      const editor = w.openEditor({
        src: w.photo(seed),
        edits: finetune ? { version: 1, picture, finetune } : null,
      });
      w.editor = editor;
      await new Promise<void>((resolve) => editor.on('load', resolve));
    };
  });
}

/** A fingerprint of the saved picture: Firefox never writes the same file twice. */
const hash = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const { editor } = window as unknown as FixtureWindow;
    const file = await editor?.export({ format: 'image/png' });
    if (!file) throw new Error('nothing saved');
    const picture = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.drawImage(picture, 0, 0);
    const { data } = ctx.getImageData(0, 0, picture.width, picture.height);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(digest)].join();
  });
const start = (page: Page, seed: number, finetune?: object): Promise<void> =>
  page.evaluate(([seed, finetune]) => (window as unknown as FixtureWindow).start(seed, finetune), [
    seed,
    finetune,
  ] as const);

/** Save a picture with clarity, which looks at the pixels around each one. */
async function save(page: Page, forbidden = false): Promise<{ hash: string; workers: number }> {
  let workers = 0;
  page.on('worker', () => workers++);
  await prepare(page);
  if (forbidden) {
    await page.evaluate(() => {
      const rule = document.createElement('meta');
      rule.httpEquiv = 'Content-Security-Policy';
      rule.content = "worker-src 'none'";
      document.head.append(rule);
    });
  }
  await start(page, 1, EDITS);
  return { hash: await hash(page), workers };
}

test('a picture saves the same with and without background threads', async ({
  browser,
  browserName,
}) => {
  const threaded = await save(await browser.newPage());
  expect(threaded.workers).toBeGreaterThan(0);

  const without = await browser.newPage();
  await without.addInitScript(() => Reflect.deleteProperty(window, 'Worker'));
  expect(await save(without)).toEqual({ hash: threaded.hash, workers: 0 });

  // Forbidden by the page's security rules. In Firefox the blocked ones are counted too.
  const blocked = await save(await browser.newPage(), true);
  expect(blocked.hash).toBe(threaded.hash);
  if (browserName !== 'firefox') expect(blocked.workers).toBe(0);
});

/** What the threads of a page answered. The page does their work without a word when they fail. */
async function answersOf(page: Page, format: string, finetune?: object): Promise<string[]> {
  await page.addInitScript(() => {
    const answers: string[] = [];
    Object.assign(window, { answers });
    window.Worker = class extends Worker {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args);
        this.addEventListener('error', () => answers.push('failed'));
        this.addEventListener('message', ({ data }) => {
          const { i420, alpha } = data;
          if (data instanceof Uint8ClampedArray) answers.push(`tone ${data.some((v) => v > 0)}`);
          else answers.push(`planes ${i420.length} ${alpha?.length > 0}`);
        });
      }
    };
  });
  await prepare(page);
  await start(page, 1, finetune);
  return page.evaluate(async (format) => {
    const { editor, answers } = window as unknown as FixtureWindow & { answers: string[] };
    await editor?.export({ format });
    return [...new Set(answers)];
  }, format);
}

test('the threads do the work themselves', async ({ page, browserName }) => {
  expect(await answersOf(page, 'image/png', EDITS)).toEqual(['tone true']);
  if (browserName !== 'webkit') return;
  // Only Safari has its WebP made here. One brightness a pixel and two colours for every four.
  const other = await page.context().newPage();
  expect(await answersOf(other, 'image/webp')).toEqual([`planes ${2400 * 1600 * 1.5} true`]);
});

test('work on a photo that is replaced or closed leaves no trace', async ({ page, browser }) => {
  const other = await browser.newPage();
  await prepare(other);
  await start(other, 2);
  const expected = await hash(other);

  await prepare(page);
  const openDrawing = async (): Promise<void> => {
    await start(page, 1, EDITS);
    // The stage of this screen shows the photo with its tones, so it has to wait for them.
    const working = page.waitForEvent('worker');
    await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
    await working;
  };
  await openDrawing();
  await page.evaluate(async () => {
    const { editor, photo } = window as unknown as FixtureWindow;
    await editor?.load(photo(2));
  });
  expect(await hash(page)).toBe(expected);
  await openDrawing();
  await start(page, 2);
  expect(await hash(page)).toBe(expected);

  const left = await page.evaluate(() => {
    const { editor, problems } = window as unknown as FixtureWindow;
    return { hasEdits: editor?.hasEdits, problems };
  });
  expect(left).toEqual({ hasEdits: false, problems: [] });
  await expect.poll(() => page.workers().length).toBe(0);
});

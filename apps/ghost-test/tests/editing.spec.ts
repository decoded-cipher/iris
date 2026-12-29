import { expect, type Page, test } from '@playwright/test';
import { tabKey } from './tab-key.js';

/** Edits made in one tool must survive, follow and stay editable while others are used. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

const IMAGE = { width: 1200, height: 800 };
type Point = readonly [number, number];
type FixtureWindow = { openEditor: (o?: object) => void; __lastProcess: File | null };

/** Opens a blue picture with a red patch from (500, 350) to (700, 450). */
async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#4a90d9';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(500, 350, 200, 100);
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL('image/png') });
  }, IMAGE);
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
}

async function goTo(page: Page, tool: string): Promise<void> {
  const tab = page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/** Page position of a pixel of the picture, which fills the stage up to its margin. */
async function at(page: Page, [x, y]: Point, image = IMAGE): Promise<[number, number]> {
  const box = await page.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  const margin = { x: Math.min(16, box.width * 0.0445), y: 12 }; // `stagePadding` in packages/ui
  const scale = Math.min(
    (box.width - margin.x * 2) / image.width,
    (box.height - margin.y * 2) / image.height,
  );
  return [
    box.x + box.width / 2 + (x - image.width / 2) * scale,
    box.y + box.height / 2 + (y - image.height / 2) * scale,
  ];
}

async function drag(page: Page, from: Point, to: Point): Promise<void> {
  await page.mouse.move(...(await at(page, from)));
  await page.mouse.down();
  await page.mouse.move(...(await at(page, to)), { steps: 5 });
  await page.mouse.up();
}

async function drawBox(page: Page, from: Point, to: Point): Promise<void> {
  await goTo(page, 'annotate');
  await page.locator('.iris-annotate-tool[data-tool="rect"]').click();
  await drag(page, from, to);
}

async function redactPatch(page: Page): Promise<void> {
  await goTo(page, 'redact');
  await drag(page, [470, 320], [730, 480]);
  await page.getByRole('button', { name: 'Solid fill' }).click();
}

interface Saved {
  readonly width: number;
  readonly height: number;
  readonly pixels: number[][];
  /** How many pixels are still the red of the patch. */
  readonly red: number;
}

async function save(page: Page, points: readonly Point[] = []): Promise<Saved> {
  await page.locator('.iris-button-export').click();
  await page.waitForFunction(() => (window as unknown as FixtureWindow).__lastProcess);
  return page.evaluate(async (points) => {
    const file = (window as unknown as FixtureWindow).__lastProcess as File;
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    let red = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]];
      if (r > 180 && g < 60 && b < 60) red++;
    }
    const pixels = points.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
    return { width, height, pixels, red };
  }, points);
}

const isBlue = ([r = 0, , b = 0]: number[] = []): boolean => b > r;

test('a drawing turns with the picture and can still be edited', async ({ page }) => {
  await open(page);
  await drawBox(page, [200, 100], [400, 250]);
  await goTo(page, 'crop');
  await page.getByRole('button', { name: 'Rotate left' }).click();
  await goTo(page, 'annotate');
  await expect(page.locator('.iris-annotate-handle').first()).toBeHidden();

  // Turned left, its centre (300, 175) is at (175, 900) and it is 150 by 200.
  const turned = { width: 800, height: 1200 };
  await page.locator('.iris-annotate-tool[data-tool="select"]').click();
  await page.mouse.click(...(await at(page, [100, 900], turned)));
  await expect(page.locator('.iris-annotate-handle').first()).toBeVisible();

  const { width, height, pixels } = await save(page, [
    [110, 900],
    [240, 900],
    [175, 810],
    [260, 900],
  ]);
  expect([width, height]).toEqual([800, 1200]);
  expect(pixels.map(isBlue)).toEqual([false, false, false, true]);
});

test('text stays text after using other tools', async ({ page }) => {
  await open(page);
  await goTo(page, 'annotate');
  await page.locator('.iris-annotate-tool[data-tool="text"]').click();
  await page.mouse.click(...(await at(page, [200, 200])));
  const editor = page.locator('.iris-annotate-text-editor');
  await expect(editor).toBeFocused();
  await page.keyboard.type('Hello there');
  await goTo(page, 'resize');
  await goTo(page, 'annotate');
  await page.locator('.iris-annotate-tool[data-tool="text"]').click();
  // One click picks it, another opens it.
  await page.mouse.click(...(await at(page, [240, 200])));
  await page.mouse.click(...(await at(page, [240, 200])));
  await expect(editor).toHaveValue('Hello there');
});

test('a redaction still hides after the picture is flipped and straightened', async ({ page }) => {
  await open(page);
  await redactPatch(page);
  await goTo(page, 'crop');
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  const dial = page.locator('.iris-dial').first();
  const box = await dial.boundingBox();
  if (!box) throw new Error('no dial');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 70, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  const { width, red } = await save(page);
  expect(width).toBeLessThan(IMAGE.width);
  expect(red).toBe(0);
});

test('a redaction that was cropped off still hides when the crop is widened again', async ({
  page,
}) => {
  await open(page);
  await redactPatch(page);
  await goTo(page, 'crop');
  await drag(page, [1200, 800], [420, 280]);
  await goTo(page, 'redact');
  await goTo(page, 'crop');
  await page.locator('.iris-history-undo').click();
  await goTo(page, 'filter');
  const { width, height, red } = await save(page);
  expect([width, height]).toEqual([1200, 800]);
  expect(red).toBe(0);
});

test('choosing another filter replaces the first one', async ({ page }) => {
  const pick = (index: number) => page.locator('.iris-filter-thumb').nth(index).click();
  await open(page);
  await goTo(page, 'filter');
  await pick(2);
  const alone = (await save(page, [[50, 50]])).pixels;
  await open(page);
  await goTo(page, 'filter');
  await pick(4);
  await goTo(page, 'finetune');
  await goTo(page, 'filter');
  await expect(page.locator('.iris-filter-thumb').nth(4)).toHaveAttribute('aria-checked', 'true');
  await pick(2);
  expect((await save(page, [[50, 50]])).pixels).toEqual(alone);
});

test('looking at every tool changes nothing, and nothing carries over', async ({ page }) => {
  await open(page);
  await goTo(page, 'frame');
  await page.locator('.iris-frame-thumb[data-preset-id="polaroid"]').click();
  await goTo(page, 'filter');
  await page.locator('.iris-filter-thumb').nth(3).click();
  const framed = await save(page);
  expect(framed.height).toBeGreaterThan(IMAGE.height);

  await open(page);
  for (const tool of [
    'filter',
    'finetune',
    'redact',
    'annotate',
    'frame',
    'fill',
    'sticker',
    'resize',
  ]) {
    await goTo(page, tool);
  }
  await expect(page.locator('.iris-history-undo')).toBeDisabled();
  await expect(page.locator('.iris-history-revert')).toBeDisabled();
  const { width, height, pixels } = await save(page, [[50, 50]]);
  expect([width, height]).toEqual([1200, 800]);
  expect(pixels).toEqual([[74, 144, 217, 255]]);
});

test('undo goes back one edit at a time across tools, and Save respects it', async ({ page }) => {
  await open(page);
  await drawBox(page, [200, 100], [400, 250]);
  await goTo(page, 'frame');
  await page.locator('.iris-frame-thumb[data-preset-id="solidSharp"]').click();
  await goTo(page, 'crop');
  const undo = page.locator('.iris-history-undo');
  await undo.click();
  await expect(page.locator('.iris-util-nav-button[data-utility-id="frame"]')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await undo.click();
  await expect(undo).toBeDisabled();
  const { pixels } = await save(page, [
    [3, 3],
    [200, 175],
  ]);
  expect(pixels.map(isBlue)).toEqual([true, true]);
});

test('a fill shows on every screen as it is saved, under the frame and untouched by the filter', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(500, 350, 200, 100);
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL('image/png') });
  }, IMAGE);
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
  await goTo(page, 'filter');
  await page.locator('.iris-filter-thumb[data-preset-id="mono"]').click();
  await goTo(page, 'frame');
  await page.locator('.iris-frame-thumb[data-preset-id="solidRound"]').click();
  await goTo(page, 'fill');
  await page.locator('.iris-fill-swatch[data-color="#0074d9"]').click();

  const blue = [0, 116, 217];
  for (const tool of ['fill', 'redact', 'finetune', 'filter', 'frame', 'annotate', 'crop']) {
    await goTo(page, tool);
    const [x, y] = await at(page, [300, 200]);
    const shot = await page.screenshot({ clip: { x, y, width: 2, height: 2 } });
    const shown = await page.evaluate(
      async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
        ctx.drawImage(image, 0, 0);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
      },
      `data:image/png;base64,${shot.toString('base64')}`,
    );
    for (const [i, value] of blue.entries()) {
      expect(Math.abs((shown[i] ?? -99) - value), `${tool} shows ${shown}`).toBeLessThan(12);
    }
  }
  const { pixels, red } = await save(page, [
    [300, 200],
    [0, 0],
  ]);
  expect(pixels[0]).toEqual([...blue, 255]);
  expect(pixels[1]).toEqual([255, 255, 255, 255]);
  expect(red).toBe(0);
});

/** A picture this big is filtered in several steps, so the user can act in between. */
async function openBigFiltered(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#4a90d9';
    ctx.fillRect(0, 0, 4000, 3000);
    const w = window as unknown as FixtureWindow & { __editor: unknown };
    w.__editor = w.openEditor({ src: canvas.toDataURL('image/png') });
  });
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
  await goTo(page, 'filter');
  await page.locator('.iris-filter-thumb[data-preset-id="mono"]').click();
}

/** Goes to Redact and, while its picture is still being made, does the rest. */
async function whileBaking(page: Page, then: (string | null)[]): Promise<void> {
  const early = await page.evaluate(async (then) => {
    document.querySelector<HTMLElement>('[data-utility-id="redact"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const baking = !document.querySelector('.iris-redact-stage');
    for (const selector of then) {
      if (selector) document.querySelector<HTMLElement>(selector)?.click();
      else (window as unknown as { __editor: { destroy(): void } }).__editor.destroy();
    }
    return baking;
  }, then);
  expect(early).toBe(true);
}

const isGrey = ([r = 0, g = 0, b = 0]: number[] = []): boolean =>
  Math.max(r, g, b) - Math.min(r, g, b) < 6;

test.describe('acting while a big picture is being worked on', () => {
  test('undo takes the filter off again', async ({ page }) => {
    await openBigFiltered(page);
    await whileBaking(page, ['.iris-history-undo']);
    await expect(page.locator('.iris-history-undo')).toBeDisabled();
    await expect(page.locator('[data-utility-id="filter"]')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('.iris-redact-stage')).toHaveCount(0);
    const { pixels } = await save(page, [[2000, 2900]]);
    expect(pixels.map(isGrey)).toEqual([false]);
  });

  test('the tool picked last is the one that opens', async ({ page }) => {
    await openBigFiltered(page);
    await whileBaking(page, ['[data-utility-id="frame"]', '[data-utility-id="resize"]']);
    await expect(page.locator('[data-utility-id="resize"]')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('.iris-redact-stage')).toHaveCount(0);
  });

  test('Save keeps the filter in every part of the picture', async ({ page }) => {
    await openBigFiltered(page);
    await whileBaking(page, ['.iris-button-export']);
    await page.waitForFunction(() => (window as unknown as FixtureWindow).__lastProcess);
    const file = await page.evaluate(async () => {
      const bitmap = await createImageBitmap(
        (window as unknown as FixtureWindow).__lastProcess as File,
      );
      const canvas = new OffscreenCanvas(1, bitmap.height);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.drawImage(bitmap, -2000, 0);
      const { data } = ctx.getImageData(0, 0, 1, bitmap.height);
      return { height: bitmap.height, tones: new Set(new Uint32Array(data.buffer)).size };
    });
    expect(file).toEqual({ height: 3000, tones: 1 });
    await expect(page.locator('.iris-editor')).toHaveCount(0);
  });

  test('closing leaves nothing behind', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openBigFiltered(page);
    await whileBaking(page, ['.iris-history-undo', '[data-utility-id="crop"]', null]);
    await page.waitForTimeout(600);
    await expect(page.locator('.iris-editor, [data-iris-host]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test('Tab works on the page again after closing with Settings open', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  const editor = await page.evaluateHandle(
    () => (window as unknown as FixtureWindow).openEditor() as unknown as { destroy(): void },
  );
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
  await page.getByRole('button', { name: 'Settings' }).click();
  await editor.evaluate((instance) => instance.destroy());
  await expect(page.locator('.iris-editor')).toHaveCount(0);
  await page.keyboard.press(tabKey(browserName));
  await expect(page.locator('#open')).toBeFocused();
});

test('a size being typed has one outline, around the whole box', async ({ page }) => {
  await open(page);
  await page.locator('.iris-util-nav-button[data-utility-id="resize"]').click();
  const input = page.locator('.iris-resize-input').first();
  await input.click();
  await expect(input).toBeFocused();
  const styleOf = (part: 'input' | 'box'): Promise<string[]> =>
    input.evaluate((field, of) => {
      const element = of === 'input' ? field : field.closest('.iris-resize-field');
      const { boxShadow, backgroundColor } = getComputedStyle(element as Element);
      return [boxShadow, backgroundColor];
    }, part);
  await expect.poll(() => styleOf('input')).toEqual(['none', 'rgba(0, 0, 0, 0)']);
  expect((await styleOf('box'))[0]).not.toBe('none');
});

test('clear areas turn white in a JPEG', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    canvas.getContext('2d')?.fillRect(0, 0, 150, 200);
    document.querySelector('.iris-editor')?.remove();
    (window as unknown as FixtureWindow).openEditor({ src: canvas.toDataURL('image/png') });
  });
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('.iris-settings-format').click();
  await page.getByRole('option', { name: 'JPEG' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.iris-settings')).toHaveCount(0);
  await expect(page.locator('.iris-editor')).toBeVisible();
  const { pixels } = await save(page, [
    [75, 100],
    [225, 100],
  ]);
  expect(pixels[0]?.[0]).toBeLessThan(10);
  expect(pixels[1]?.slice(0, 3).every((value) => value > 245)).toBe(true);
});

test('Escape closes only the panel on top', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.keyboard.press('Shift+?');
  await page.keyboard.press('Escape');
  await expect(page.locator('.iris-editor')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.iris-editor')).toBeVisible();
  await expect(page.locator('.iris-nested-overlay')).toHaveCount(0);
});

test('text fonts are fetched only once text is used', async ({ page }) => {
  const fonts: string[] = [];
  await page.route(/fonts\.bunny\.net/, (route) => {
    fonts.push(route.request().url());
    return route.abort();
  });
  await open(page);
  await drawBox(page, [200, 100], [400, 250]);
  expect(fonts).toEqual([]);
  await page.locator('.iris-annotate-tool[data-tool="text"]').click();
  await expect.poll(() => fonts.length).toBeGreaterThan(0);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  type Finger = { x: number; y: number };

  /** Two fingers on the page: each step says where they are. */
  async function twoFingers(page: Page, steps: [Finger, Finger][]): Promise<void> {
    const engine = page.context().browser()?.browserType().name();
    test.skip(engine !== 'chromium', 'only Chromium takes two fingers from a test');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: Finger[]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: fingers.map((finger, id) => ({ ...finger, id })),
      });
    const [first, ...rest] = steps;
    if (!first) return;
    await touch('touchStart', first.slice(0, 1));
    await touch('touchStart', first);
    for (const step of rest) await touch('touchMove', step);
    await touch('touchEnd', []);
  }

  /** The crop's frame, from the middles of two corners. */
  async function cropFrame(page: Page) {
    const middle = async (direction: string): Promise<Finger> => {
      const box = await page.locator(`.iris-handle[data-direction="${direction}"]`).boundingBox();
      if (!box) throw new Error('No corner');
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const [a, b] = [await middle('tl'), await middle('br')];
    return { ...a, width: b.x - a.x, height: b.y - a.y };
  }

  test('a pinch that began on a redaction goes on when a finger leaves the picture', async ({
    page,
  }) => {
    /** The zoom after one finger went up to `top` from the stage's, and came back. */
    const zoomAfter = async (top: number): Promise<string | null> => {
      await page.goto('/');
      await page.waitForFunction(() => 'openEditor' in window);
      await page.evaluate((picture) => {
        const area = { x: 300, y: 200, width: 600, height: 400, mode: 'solid', color: '#000000' };
        (window as unknown as FixtureWindow).openEditor({
          src: Object.assign(document.createElement('canvas'), picture).toDataURL('image/png'),
          edits: { version: 1, picture, redact: [area] },
        });
      }, IMAGE);
      await goTo(page, 'redact');
      const [x, y] = await at(page, [600, 400]);
      const stage = await page.locator('.iris-stage').boundingBox();
      const upTo = (height: number): [Finger, Finger] => [
        { x, y: height },
        { x, y: y + 60 },
      ];
      await twoFingers(page, [
        upTo(y),
        upTo(y - 30),
        upTo((stage?.y ?? 0) + top),
        upTo(y - 60),
        upTo(y - 60),
      ]);
      const readout = page.locator('.iris-zoom-readout');
      await expect(readout).not.toHaveText('30%');
      return readout.textContent();
    };
    const inside = await zoomAfter(10);
    expect(await zoomAfter(-30)).toBe(inside);
  });

  test('a pinch on the crop box makes the picture larger inside it', async ({ page }) => {
    await open(page);
    const [x, y] = await at(page, [600, 400]);
    const before = await cropFrame(page);
    const apart = (gap: number): [Finger, Finger] => [
      { x: x - gap, y },
      { x: x + gap, y },
    ];
    await twoFingers(page, [apart(40), apart(50), apart(60), apart(80)]);
    const undo = page.locator('.iris-history-undo');
    await expect(undo).toBeEnabled();
    expect(await cropFrame(page)).toEqual({
      x: expect.closeTo(before.x, 0),
      y: expect.closeTo(before.y, 0),
      width: expect.closeTo(before.width, 0),
      height: expect.closeTo(before.height, 0),
    });
    // One step, however many moves it took.
    await undo.click();
    await expect(undo).toBeDisabled();
    await page.locator('.iris-history-redo').click();
    const { width, height } = await save(page);
    expect(width).toBeGreaterThan(580);
    expect(width).toBeLessThan(620);
    expect(width / height).toBeCloseTo(1.5, 1);
  });

  test('two fingers moving together leave the size of the crop alone', async ({ page }) => {
    await open(page);
    const [x, y] = await at(page, [600, 300]);
    const steps = Array.from({ length: 9 }, (_, i): [Finger, Finger] => [
      { x: x - 40 + 6 * i, y },
      { x: x + 40 + 6 * i, y },
    ]);
    await twoFingers(page, steps);
    // Longer than it takes to record a step.
    await page.waitForTimeout(400);
    await expect(page.locator('.iris-history-undo')).toBeDisabled();

    // As wide as the picture, so already the largest of its shape.
    const box = await cropFrame(page);
    const corner = page.locator('.iris-handle[data-direction="b"]');
    const from = await corner.boundingBox();
    if (!from) throw new Error('No handle');
    const [cx, cy] = [from.x + from.width / 2, from.y + from.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - box.height * 0.4, { steps: 5 });
    await page.mouse.up();
    await twoFingers(page, steps);
    await page.waitForTimeout(400);
    const { width, height } = await save(page);
    expect(width).toBe(1200);
    expect(height).toBeGreaterThan(440);
    expect(height).toBeLessThan(520);
  });
});

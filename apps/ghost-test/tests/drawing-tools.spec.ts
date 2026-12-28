import { expect, type Page, test } from '@playwright/test';

/** Draws with the pointer in the real bundle and checks the saved picture. No Ghost needed. */

test.use({ baseURL: 'http://localhost:5175' });

const IMAGE = { width: 1200, height: 800 };

// Added to `window` by the axe-host page.
type FixtureWindow = {
  openEditor: (overrides?: { util?: string }) => void;
  __lastProcess: File | null;
};

async function openAnnotate(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => typeof (window as unknown as FixtureWindow).openEditor === 'function',
  );
  await page.evaluate(() => (window as unknown as FixtureWindow).openEditor());
  await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
  await expect(page.locator('.iris-annotate-panel')).toBeVisible();
}

async function useTool(page: Page, tool: string): Promise<void> {
  await page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).click();
}

/** Page position of an image pixel at the default zoom. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = await page.locator('.iris-annotate-stage').boundingBox();
  if (!box) throw new Error('no stage');
  const margin = { x: Math.min(16, box.width * 0.0445), y: 12 }; // `stagePadding` in packages/ui
  const scale = Math.min(
    (box.width - margin.x * 2) / IMAGE.width,
    (box.height - margin.y * 2) / IMAGE.height,
  );
  return [
    box.x + box.width / 2 + (x - IMAGE.width / 2) * scale,
    box.y + box.height / 2 + (y - IMAGE.height / 2) * scale,
  ];
}

async function clickEach(page: Page, points: [number, number][]): Promise<void> {
  for (const point of points) await page.mouse.click(...(await at(page, ...point)));
}

async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  await page.mouse.move(...(await at(page, ...from)));
  await page.mouse.down();
  await page.mouse.move(...(await at(page, ...to)), { steps: 4 });
  await page.mouse.up();
}

/** Save, then report which of the image points are drawn on (white rather than the blue picture). */
async function savedInk(page: Page, points: [number, number][]): Promise<boolean[]> {
  await page.locator('.iris-button-export').click();
  await page.waitForFunction(
    () => (window as unknown as FixtureWindow).__lastProcess instanceof File,
  );
  return page.evaluate(async (list) => {
    const file = (window as unknown as FixtureWindow).__lastProcess;
    if (!file) throw new Error('no saved file');
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0);
    return list.map(([x, y]) => {
      const [r = 0, , b = 0] = ctx.getImageData(x, y, 1, 1).data;
      return r > 200 && b > 200;
    });
  }, points);
}

test('saves a line, an arrow with both ends, and a path left open', async ({ page }) => {
  await openAnnotate(page);
  await useTool(page, 'line');
  await drag(page, [100, 100], [500, 100]);
  await useTool(page, 'arrow');
  await page.locator('button[data-side="start"]').click();
  await page.getByRole('option', { name: 'Circle solid' }).click();
  await drag(page, [100, 300], [500, 300]);
  await useTool(page, 'path');
  await clickEach(page, [
    [700, 100],
    [1000, 100],
    [1000, 400],
  ]);
  // The last two points sit beside the shaft, where only an arrow's ends reach.
  expect(
    await savedInk(page, [
      [300, 100],
      [850, 100],
      [1000, 250],
      [850, 250],
      [109, 306],
      [480, 305],
      [300, 306],
    ]),
  ).toEqual([true, true, true, false, true, true, false]);
});

test('undo steps back through a path, and drawing carries on from there', async ({ page }) => {
  await openAnnotate(page);
  await useTool(page, 'path');
  await clickEach(page, [
    [200, 200],
    [600, 200],
    [600, 600],
  ]);
  await page.keyboard.press('ControlOrMeta+z');
  await page.mouse.click(...(await at(page, 1000, 200)));
  await page.keyboard.press('Enter');
  await expect(page.locator('[aria-label="Selected shape"]')).toBeVisible();
  expect(
    await savedInk(page, [
      [400, 200],
      [800, 200],
      [600, 400],
    ]),
  ).toEqual([true, true, false]);
});

test('erases, undoes, duplicates and deletes', async ({ page }) => {
  await openAnnotate(page);
  await useTool(page, 'line');
  await drag(page, [100, 400], [1100, 400]);
  await useTool(page, 'eraser');
  await drag(page, [600, 200], [600, 600]);
  // Undo brings back the tool that was active then, so pick Select afterwards.
  await page.keyboard.press('ControlOrMeta+z');
  await useTool(page, 'select');
  await page.mouse.click(...(await at(page, 300, 400)));
  await page
    .locator('[aria-label="Selected shape"]')
    .getByRole('button', { name: 'Duplicate' })
    .click();
  await page.mouse.click(...(await at(page, 300, 400)));
  await page
    .locator('[aria-label="Selected shape"]')
    .getByRole('button', { name: 'Delete' })
    .click();
  expect(
    await savedInk(page, [
      [600, 400],
      [600, 424],
    ]),
  ).toEqual([false, true]);
});

test('flips lines and paths with the picture', async ({ page }) => {
  await openAnnotate(page);
  await useTool(page, 'path');
  await clickEach(page, [
    [100, 100],
    [400, 100],
    [400, 300],
  ]);
  await page.keyboard.press('Enter');
  await page.locator('.iris-util-nav-button[data-utility-id="crop"]').click();
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  expect(
    await savedInk(page, [
      [800, 200],
      [400, 200],
      [950, 100],
    ]),
  ).toEqual([true, false, true]);
});

for (const leave of ['Enter', 'tool'] as const) {
  test(`undoing a later shape doesn't reopen a path finished by ${leave}`, async ({ page }) => {
    await openAnnotate(page);
    await useTool(page, 'path');
    await clickEach(page, [
      [100, 100],
      [400, 100],
    ]);
    if (leave === 'Enter') await page.keyboard.press('Enter');
    await useTool(page, 'rect');
    await drag(page, [600, 500], [900, 700]);
    await page.keyboard.press('ControlOrMeta+z');
    await useTool(page, 'path');
    await clickEach(page, [[400, 700]]);
    expect(
      await savedInk(page, [
        [250, 100],
        [400, 400],
        [600, 600],
      ]),
    ).toEqual([true, false, false]);
  });
}

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('taps build a path, and the first one leaves a visible point', async ({ page }) => {
    await openAnnotate(page);
    await useTool(page, 'path');
    await page.touchscreen.tap(...(await at(page, 200, 200)));
    const inked = await page.locator('.iris-annotate-live').evaluate((element) => {
      const canvas = element as HTMLCanvasElement; // the class is only on the live canvas
      const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
      return data?.some((value) => value > 0);
    });
    expect(inked).toBe(true);
    await page.touchscreen.tap(...(await at(page, 800, 200)));
    expect(await savedInk(page, [[500, 200]])).toEqual([true]);
  });

  for (const tool of ['eraser', 'path', 'freehand', 'select']) {
    test(`a pinch zooms and leaves the drawing alone with ${tool}`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'only Chromium takes two fingers from a test');
      await openAnnotate(page);
      await useTool(page, 'line');
      await drag(page, [100, 400], [1100, 400]);
      await useTool(page, tool);
      const [x, y] = await at(page, 600, 400);
      const stage = page.locator('.iris-annotate-image');
      const before = await stage.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
      const cdp = await page.context().newCDPSession(page);
      const fingers = (gap: number) => [
        { x: x - gap, y, id: 0 },
        { x: x + gap, y, id: 1 },
      ];
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: fingers(20).slice(0, 1),
      });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(20) });
      for (const gap of [40, 60, 90]) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: fingers(gap),
        });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(100);
      expect(await stage.evaluate((el) => (el as HTMLCanvasElement).toDataURL())).not.toBe(before);
      expect(
        await savedInk(page, [
          [600, 400],
          [600, 440],
        ]),
      ).toEqual([true, false]);
    });
  }
});

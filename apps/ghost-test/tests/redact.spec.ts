import { expect, type Page, test } from '@playwright/test';

/** What a redaction hides must be gone from the saved file, not only from the preview. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

const TEXT = 'Card 4929 1234 5678 9001';

async function redactAndSave(
  page: Page,
  mode: string,
  transparent: boolean,
  turned = false,
): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    ([text, transparent]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 4000;
      canvas.height = 3000;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      if (!transparent) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 4000, 3000);
      }
      ctx.fillStyle = '#000';
      ctx.font = '110px Arial';
      ctx.fillText(text as string, 1300, 1520);
      (window as unknown as { openEditor: (o: object) => void }).openEditor({
        src: canvas.toDataURL('image/png'),
      });
    },
    [TEXT, transparent] as const,
  );
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
  await page.locator('.iris-util-nav-button[data-utility-id="redact"]').click();
  const stage = await page.locator('.iris-redact-image').boundingBox();
  if (!stage) throw new Error('no stage');
  const x = stage.x + stage.width / 2;
  const y = stage.y + stage.height / 2;
  await page.mouse.move(x - 150, y - 25);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 25, { steps: 6 });
  await page.mouse.up();
  await page.locator(`.iris-shape-toolbar-button[data-action="${mode}"]`).click();
  if (turned) await turnSelection(page);
  await page.locator('.iris-button-export').click();
  await page.waitForFunction(() => (window as unknown as { __lastProcess: File }).__lastProcess);
}

/** Half a turn with the knob, stopping a little short, so the area is tilted. */
async function turnSelection(page: Page): Promise<void> {
  const knob = await page.locator('.iris-annotate-rotate-handle').boundingBox();
  const area = await page.locator('.iris-redact-image').boundingBox();
  if (!knob || !area) throw new Error('nothing selected');
  const middle = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
  await page.mouse.down();
  await page.mouse.move(middle.x + 4, middle.y - 80, { steps: 8 });
  await page.mouse.up();
}

/** Mean difference between where the text was and the gaps between its letters; 255 is untouched. */
function textContrast(page: Page): Promise<number> {
  return page.evaluate(async (text) => {
    const draw = (paint: (ctx: CanvasRenderingContext2D) => void): Uint8ClampedArray => {
      const canvas = document.createElement('canvas');
      canvas.width = 4000;
      canvas.height = 3000;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 4000, 3000);
      paint(ctx);
      return ctx.getImageData(1300, 1440, 1240, 80).data;
    };
    const original = draw((ctx) => {
      ctx.fillStyle = '#000';
      ctx.font = '110px Arial';
      ctx.fillText(text, 1300, 1520);
    });
    const file = (window as unknown as { __lastProcess: File }).__lastProcess;
    const bitmap = await createImageBitmap(file);
    const saved = draw((ctx) => ctx.drawImage(bitmap, 0, 0));
    const sum = { ink: 0, gap: 0 };
    const count = { ink: 0, gap: 0 };
    for (let i = 0; i < original.length; i += 4) {
      const part = (original[i] as number) < 128 ? 'ink' : 'gap';
      sum[part] += saved[i] as number;
      count[part]++;
    }
    return Math.abs(sum.ink / count.ink - sum.gap / count.gap);
  }, TEXT);
}

for (const mode of ['pixelate', 'blur', 'solid']) {
  for (const transparent of [false, true]) {
    test(`${mode} hides text on ${transparent ? 'a transparent' : 'an opaque'} picture`, async ({
      page,
    }) => {
      await redactAndSave(page, mode, transparent);
      expect(await textContrast(page)).toBeLessThan(15);
      const name = await page.evaluate(
        () => (window as unknown as { __lastProcess: File }).__lastProcess.name,
      );
      expect(name).toMatch(/^image-[0-9a-f]{16}\.png$/);
    });
  }
}

for (const mode of ['pixelate', 'blur', 'solid']) {
  test(`${mode} hides text under a turned area`, async ({ page }) => {
    await redactAndSave(page, mode, false, true);
    expect(await textContrast(page)).toBeLessThan(15);
  });
}

import { expect, type Page, test } from '@playwright/test';

/** What a redaction hides must be gone from the saved file, not only from the preview. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

interface Editor {
  export(options: object): Promise<File>;
  on(event: string, listener: () => void): void;
  destroy(): void;
}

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

test('an area stays over what it hides when the picture is turned', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [900, 600];
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#0f0';
    ctx.fillRect(0, 0, 900, 600);
    ctx.fillStyle = '#f00';
    ctx.fillRect(500, 200, 180, 40);
    const w = window as unknown as { openEditor(options: object): Editor; editor: Editor };
    w.editor = w.openEditor({
      src: canvas.toDataURL('image/png'),
      edits: {
        version: 1,
        picture: { width: 900, height: 600 },
        redact: [{ x: 498, y: 198, width: 184, height: 44, mode: 'solid', color: '#0000ff' }],
      },
    });
    await new Promise<void>((resolve) => w.editor.on('load', resolve));
  });
  /** Pixels that show any of the red, and pixels of the area on top of it. */
  const count = () =>
    page.evaluate(async () => {
      const { editor } = window as unknown as { editor: Editor };
      const bitmap = await createImageBitmap(await editor.export({ format: 'image/png' }));
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(bitmap, 0, 0);
      const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      const pixels = { red: 0, area: 0 };
      for (let i = 0; i < data.length; i += 4) {
        if ((data[i] ?? 0) > 30) pixels.red++;
        if ((data[i + 2] ?? 0) > 128) pixels.area++;
      }
      return pixels;
    });
  const turnLeft = page.getByRole('button', { name: 'Rotate left' });
  const mirror = page.getByRole('button', { name: 'Flip horizontal' });
  const tilt = page.getByRole('slider', { name: 'Rotation' });
  const steps = [
    () => turnLeft.click(),
    () => mirror.click(),
    async () => {
      for (let i = 0; i < 3; i++) await tilt.press('PageUp');
    },
    () => turnLeft.click(),
    () => mirror.click(),
  ];
  for (const step of steps) {
    await step();
    const { red, area } = await count();
    expect(red).toBe(0);
    expect(area).toBeGreaterThan(8000);
  }
  expect(Math.abs(Number(await tilt.inputValue()))).toBeGreaterThan(1);
});

test('blur and pixelate hide even a tiny area', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  const color = '#000000';
  const areas = ['blur', 'pixelate'].flatMap((mode, i) => [
    { x: 10, y: 10 + i * 60, width: 4, height: 4, mode, color, rotation: 0 },
    { x: 40, y: 10 + i * 60, width: 16, height: 4, mode, color, rotation: 0 },
    { x: 80, y: 10 + i * 60, width: 16, height: 4, mode, color, rotation: 30 },
  ]);
  /** Per area, the difference between its darkest and its lightest pixel; 255 is untouched. */
  const contrasts = await page.evaluate(async (areas) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [200, 140];
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 200, 140);
    ctx.fillStyle = '#000';
    for (let y = 0; y < 140; y++) for (let x = y % 2; x < 200; x += 2) ctx.fillRect(x, y, 1, 1);
    const w = window as unknown as { openEditor(options: object): Editor };
    const editor = w.openEditor({
      src: canvas.toDataURL('image/png'),
      edits: { version: 1, picture: { width: 200, height: 140 }, redact: areas },
    });
    await new Promise<void>((resolve, reject) => {
      editor.on('load', resolve);
      editor.on('loaderror', () => reject(new Error('The picture did not open')));
    });
    const bitmap = await createImageBitmap(await editor.export({ format: 'image/png' }));
    ctx.drawImage(bitmap, 0, 0);
    return areas.map(({ x, y, width, height, rotation }) => {
      // Of a turned area, the few pixels in its middle.
      const inset = rotation ? { x: width / 2 - 2, y: 1 } : { x: 0, y: 0 };
      const { data } = ctx.getImageData(
        x + inset.x,
        y + inset.y,
        width - 2 * inset.x,
        height - 2 * inset.y,
      );
      const reds = Array.from(data).filter((_, i) => i % 4 === 0);
      return Math.max(...reds) - Math.min(...reds);
    });
  }, areas);
  expect(contrasts).toHaveLength(6);
  for (const contrast of contrasts) expect(contrast).toBeLessThan(15);
});

test('a photo keeps its details when asked to, but never once redacted', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  const found = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [300, 200];
    canvas.getContext('2d')?.fillRect(0, 0, 300, 200);
    const plain = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg'));
    if (!plain) throw new Error('no JPEG');

    const text = (value: string): number[] => [...value].map((c) => c.charCodeAt(0));
    const u16 = (v: number): number[] => [v >> 8, v & 255];
    const u32 = (v: number): number[] => [0, 0, ...u16(v)];
    /** One entry in a list of details. */
    const entry = (tag: number, type: number, count: number, value: number): number[] => [
      ...u16(tag),
      ...u16(type),
      ...u32(count),
      ...u32(value),
    ];
    /** The photo with the name of its camera, and a thumbnail if given the tags that find it. */
    const photo = (thumbnail?: { place: number; length: number }): File => {
      const details = [
        ...[0x4d, 0x4d, 0, 42, ...u32(8)],
        ...[...u16(1), ...entry(0x010f, 2, 10, 26), ...u32(thumbnail ? 36 : 0)],
        ...text('CAMERANAME'), // at 26
      ];
      if (thumbnail) {
        details.push(
          ...[...u16(2), ...entry(thumbnail.place, 4, 1, 66), ...entry(thumbnail.length, 4, 1, 10)],
          ...[...u32(0), ...text('THUMBPIXEL')], // at 66
        );
      }
      const payload = [...text('Exif'), 0, 0, ...details];
      const segment = new Uint8Array([0xff, 0xe1, ...u16(payload.length + 2), ...payload]);
      return new File([plain.slice(0, 2), segment, plain.slice(2)], 'photo.jpg', {
        type: 'image/jpeg',
      });
    };

    const w = window as unknown as { openEditor(options: object): Editor };
    /** The saved file's type, and what is left in it of the details. */
    const saved = async (src: File, redact: object[] = []): Promise<string[]> => {
      const editor = w.openEditor({
        src,
        edits: { version: 1, picture: { width: 300, height: 200 }, redact },
      });
      await new Promise<void>((resolve, reject) => {
        editor.on('load', resolve);
        editor.on('loaderror', () => reject(new Error('The picture did not open')));
      });
      const file = await editor.export({ stripMetadata: false });
      editor.destroy();
      const bytes = new TextDecoder('latin1').decode(await file.arrayBuffer());
      return [file.type, ...['CAMERANAME', 'THUMBPIXEL'].filter((part) => bytes.includes(part))];
    };
    const area = { x: 10, y: 10, width: 80, height: 40, mode: 'solid', color: '#000000' };
    return {
      photo: await saved(photo()),
      jpegThumbnail: await saved(photo({ place: 0x0201, length: 0x0202 })),
      otherThumbnail: await saved(photo({ place: 0x0111, length: 0x0117 })),
      redacted: await saved(photo(), [area]),
    };
  });
  expect(found).toEqual({
    photo: ['image/jpeg', 'CAMERANAME'],
    jpegThumbnail: ['image/jpeg', 'CAMERANAME'],
    otherThumbnail: ['image/jpeg'],
    redacted: ['image/jpeg'],
  });
});

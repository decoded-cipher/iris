import { expect, type Page, test } from '@playwright/test';

/** Drawings chosen, moved and turned together, and with the picture. No Ghost needed. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1280, height: 900 },
});

interface Shape {
  readonly kind: string;
  readonly x: number;
  readonly rotation?: number;
}
interface Editor {
  readonly canUndo: boolean;
  export(options?: object): Promise<File>;
  getEdits(): Promise<{ annotate: readonly Shape[] }>;
  on(event: string, listener: () => void): void;
}
type FixtureWindow = {
  openEditor(options: object): Editor;
  editor: Editor;
  changes: number;
  exported: ImageBitmap;
};

const LOOK = { strokeColor: '#ffffff', strokeWidth: 0, fillColor: '#ffffff' };
const DRAWINGS = [
  { kind: 'rect', x: 100, y: 100, width: 160, height: 60, ...LOOK },
  { kind: 'ellipse', x: 400, y: 80, width: 100, height: 100, ...LOOK },
  {
    kind: 'text',
    x: 560,
    y: 320,
    text: 'Left and\nlonger',
    fontSize: 60,
    color: '#ffffff',
    textAlign: 'left',
    fontFamily: 'system',
    fontWeight: 'bold',
    fontStyle: 'normal',
    rotation: 15,
  },
];

async function open(page: Page, annotate: readonly object[] = DRAWINGS): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(async (annotate) => {
    const w = window as unknown as FixtureWindow;
    document.body.innerHTML = '<div id="box" style="width: 1200px; height: 850px"></div>';
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [900, 600];
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#204080';
    ctx.fillRect(0, 0, 900, 600);
    w.changes = 0;
    w.editor = w.openEditor({
      container: document.getElementById('box'),
      src: canvas.toDataURL('image/png'),
      tool: 'annotate',
      edits: { version: 1, picture: { width: 900, height: 600 }, annotate },
    });
    w.editor.on('change', () => w.changes++);
    await new Promise<void>((resolve) => w.editor.on('load', resolve));
  }, annotate);
  await expect(page.locator('.iris-annotate-panel')).toBeVisible();
}

const drawings = (page: Page): Promise<readonly Shape[]> =>
  page.evaluate(
    async () => (await (window as unknown as FixtureWindow).editor.getEdits()).annotate,
  );
const state = (page: Page) =>
  page.evaluate(() => {
    const { changes, editor } = window as unknown as FixtureWindow;
    return { changes, canUndo: editor.canUndo };
  });

/** Page position of a picture pixel at the default zoom. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = await page.locator('.iris-annotate-stage').boundingBox();
  if (!box) throw new Error('no stage');
  const margin = { x: Math.min(16, box.width * 0.0445), y: 12 }; // `stagePadding` in packages/ui
  const scale = Math.min((box.width - margin.x * 2) / 900, (box.height - margin.y * 2) / 600);
  return [box.x + box.width / 2 + (x - 450) * scale, box.y + box.height / 2 + (y - 300) * scale];
}

async function dragFrom(page: Page, from: [number, number], by: [number, number]): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + by[0], from[1] + by[1], { steps: 5 });
  await page.mouse.up();
}

test('choosing is no change, and undo keeps what is chosen', async ({ page }) => {
  await open(page);
  const outline = page.locator('.iris-box-outline');
  await page.mouse.click(...(await at(page, 180, 130)));
  await page.keyboard.down('Shift');
  await page.mouse.click(...(await at(page, 450, 130)));
  await page.keyboard.up('Shift');
  const two = (await outline.boundingBox())?.width ?? 0;
  await page.keyboard.press('ControlOrMeta+a');
  expect((await outline.boundingBox())?.width).toBeGreaterThan(two);
  expect(await state(page)).toEqual({ changes: 0, canUndo: false });

  const before = await drawings(page);
  const knob = await page.locator('.iris-annotate-rotate-handle').boundingBox();
  if (!knob) throw new Error('no knob');
  await dragFrom(page, [knob.x + 8, knob.y + 8], [-120, -20]);
  expect(await state(page)).toEqual({ changes: 1, canUndo: true });
  const turned = await drawings(page);
  const [rect, , text] = turned;
  expect(rect?.rotation).toBeGreaterThan(5);
  expect((text?.rotation ?? 0) - 15).toBeCloseTo(rect?.rotation ?? 0);

  await page.keyboard.press('ControlOrMeta+z');
  expect(await drawings(page)).toEqual(before);
  await expect(outline).toBeVisible();
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).editor.canUndo)).toBe(true);
  await expect(outline).toBeHidden();
});

test('a frame takes what it touches, on the Sticker screen too', async ({ page }) => {
  await open(page);
  await page.locator('.iris-util-nav-button[data-utility-id="sticker"]').click();
  await expect(page.locator('.iris-util-nav-button[data-utility-id="sticker"]')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const from = await at(page, 60, 60);
  const to = await at(page, 420, 130);
  await dragFrom(page, from, [to[0] - from[0], to[1] - from[1]]);
  const before = await drawings(page);
  await page.keyboard.press('ArrowRight');
  const after = await drawings(page);
  const moved = after.map((shape, index) => shape.x - (before[index]?.x ?? 0));
  expect(moved).toEqual([1, 1, 0]);
});

/** How far the picture is from the first one put through `turn`, in coarse squares. */
async function differenceFrom(page: Page, turn: DOMMatrixInit | null): Promise<number> {
  return page.evaluate(async (matrix) => {
    const w = window as unknown as FixtureWindow;
    const now = await createImageBitmap(await w.editor.export({ format: 'image/png' }));
    if (!matrix) {
      w.exported = now;
      return 0;
    }
    const { width, height } = now;
    // Averaged here: browsers shrink a picture each in their own way.
    const small = (draw: (ctx: OffscreenCanvasRenderingContext2D) => void): Float64Array => {
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      draw(ctx);
      const squares = new Float64Array((width / 10) * (height / 10) * 4);
      ctx.getImageData(0, 0, width, height).data.forEach((value, index) => {
        const pixel = index >> 2;
        const [x, y] = [Math.floor((pixel % width) / 10), Math.floor(pixel / width / 10)];
        const square = (y * (width / 10) + x) * 4 + (index & 3);
        squares[square] = (squares[square] ?? 0) + value / 100;
      });
      return squares;
    };
    const expected = small((ctx) => {
      ctx.translate(now.width / 2, now.height / 2);
      ctx.transform(matrix.a ?? 1, matrix.b ?? 0, matrix.c ?? 0, matrix.d ?? 1, 0, 0);
      ctx.drawImage(w.exported, -w.exported.width / 2, -w.exported.height / 2);
    });
    const actual = small((ctx) => ctx.drawImage(now, 0, 0));
    return Math.max(...actual.map((value, index) => Math.abs(value - (expected[index] ?? 0))));
  }, turn);
}

test('drawings turn and mirror with the picture, as if painted on it', async ({ page }) => {
  await open(page);
  await differenceFrom(page, null);
  await page.locator('.iris-util-nav-button[data-utility-id="crop"]').click();
  await page.getByRole('button', { name: 'Rotate left' }).click();
  expect(await differenceFrom(page, { a: 0, b: -1, c: 1, d: 0 })).toBeLessThan(25);
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  expect(await differenceFrom(page, { a: 0, b: -1, c: -1, d: 0 })).toBeLessThan(25);
});

test('drawings scaled and turned together come back from JSON', async ({ page }) => {
  await open(page);
  await page.mouse.click(...(await at(page, 180, 130)));
  await page.keyboard.press('ControlOrMeta+a');
  const corner = await page.locator('.iris-annotate-handle[data-direction="br"]').boundingBox();
  if (!corner) throw new Error('no corner');
  await dragFrom(page, [corner.x + 8, corner.y + 8], [-140, -90]);
  const knob = await page.locator('.iris-annotate-rotate-handle').boundingBox();
  if (!knob) throw new Error('no knob');
  await dragFrom(page, [knob.x + 8, knob.y + 8], [-70, 20]);
  const changed = await drawings(page);
  expect(await state(page)).toEqual({ changes: 2, canUndo: true });

  await open(page, JSON.parse(JSON.stringify(changed)));
  expect(await drawings(page)).toEqual(changed);
});

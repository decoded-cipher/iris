import { expect, test } from '@playwright/test';

/**
 * What an editor left in the browser, and edits a page kept, open in every later version. They
 * are written out here because the build for Ghost shortens names, and must not shorten these.
 */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

interface Editor {
  on(event: string, listener: () => void): void;
  getEdits(): Promise<object>;
}
type FixtureWindow = { openEditor(options: object): Editor; editor: Editor };

const SCOPE = 'http://localhost:5175';
const DOT =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const STORED = {
  [`iris:prefs:v1:${SCOPE}`]: {
    outputMimeChoice: 'image/jpeg',
    outputQuality: 0.6,
    outputStripMetadata: false,
    rememberAnnotationStyle: true,
    lastLineColor: '#ff0000',
    lastLineWidth: 10,
  },
  [`iris:stickers:v1:${SCOPE}`]: [
    { id: 'custom-1', label: 'Red dot', src: DOT, width: 1, height: 1 },
  ],
};
const TONES = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  gamma: 0,
  clarity: 0,
  vignette: 0,
};
const LINE = [
  { x: 230, y: 230 },
  { x: 290, y: 260 },
];
const EDITS = {
  version: 1,
  picture: { width: 1200, height: 800 },
  flip: { horizontal: true, vertical: false },
  rotate: { quarterTurns: 1, freeAngle: 4 },
  crop: { x: 100, y: 120, width: 500, height: 400 },
  filter: { ...TONES, saturation: -40 },
  finetune: { ...TONES, brightness: 9 },
  redact: [
    { x: 140, y: 150, width: 100, height: 80, rotation: 0.4, mode: 'solid', color: '#123456' },
  ],
  fill: { color: '#ffeedd' },
  frame: { presetId: 'polaroid', color: '#ffffff' },
  annotate: [
    {
      kind: 'rect',
      x: 200,
      y: 200,
      width: 150,
      height: 90,
      strokeColor: '#000000',
      strokeWidth: 6,
      fillColor: '#abcdef80',
      cornerRadius: 0.2,
    },
    {
      kind: 'ellipse',
      x: 210,
      y: 210,
      width: 80,
      height: 60,
      strokeColor: '#ffffff',
      strokeWidth: 2,
      fillColor: '#ffffff',
    },
    {
      kind: 'arrow',
      x1: 220,
      y1: 220,
      x2: 300,
      y2: 300,
      color: '#ffffff',
      strokeWidth: 10,
      startCap: 'none',
      endCap: 'arrow',
    },
    { kind: 'freehand', points: LINE, color: '#ffffff', strokeWidth: 10 },
    { kind: 'highlight', points: LINE, color: '#ffeb3b', strokeWidth: 18 },
    {
      kind: 'text',
      x: 260,
      y: 230,
      text: 'Text',
      fontSize: 80,
      color: '#000000',
      textAlign: 'left',
      fontFamily: 'system',
      fontWeight: 'bold',
      fontStyle: 'italic',
      underline: true,
      strikethrough: true,
      backgroundColor: '#ffffff',
      lineHeight: 1.2,
      wrapWidth: 200,
      shadow: { x: 2, y: 3, blur: 4, color: '#00000080' },
      outline: { width: 1, color: '#ffffff' },
      flipX: true,
      rotation: 0.1,
    },
    { kind: 'emoji', x: 280, y: 240, emoji: '⭐', size: 160, rotation: 0.1, flipX: true },
    {
      kind: 'sticker',
      x: 250,
      y: 250,
      width: 40,
      height: 40,
      src: DOT,
      label: 'Red dot',
      rotation: 0.1,
      flipX: true,
    },
  ],
  resize: { scaleX: 0.5, scaleY: 0.5, lockAspect: true },
};

test('settings and stickers from earlier are still there', async ({ page }) => {
  await page.addInitScript((stored) => {
    for (const [key, value] of Object.entries(stored)) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  }, STORED);
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    const w = window as unknown as FixtureWindow;
    w.editor = w.openEditor({ tool: 'sticker' });
  });
  await page.locator('.iris-sticker-set', { hasText: 'Yours' }).click();
  await expect(page.getByRole('button', { name: 'Add Red dot' })).toBeVisible();

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('combobox', { name: 'Format' })).toHaveText('JPEG');
  await expect(page.getByRole('slider', { name: 'Quality' })).toHaveValue('60');
  await expect(
    page.getByRole('switch', { name: 'Remove location and camera details' }),
  ).not.toBeChecked();
  await page.keyboard.press('Escape');

  await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
  await page.locator('.iris-annotate-tool[data-tool="freehand"]').click();
  const stage = await page.locator('.iris-stage').boundingBox();
  if (!stage) throw new Error('no stage');
  const [x, y] = [stage.x + stage.width / 2, stage.y + stage.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 4 });
  await page.mouse.up();
  const drawn = await page.evaluate(() => (window as unknown as FixtureWindow).editor.getEdits());
  expect(drawn).toMatchObject({ annotate: [{ kind: 'freehand', color: '#ff0000' }] });
});

test('edits kept as JSON come back whole', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  const back = await page.evaluate(async (edits) => {
    const editor = (window as unknown as FixtureWindow).openEditor({ edits });
    await new Promise<void>((resolve) => editor.on('load', resolve));
    return editor.getEdits();
  }, EDITS);
  expect(back).toEqual(EDITS);
});

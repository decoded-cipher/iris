import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { tabKey } from './tab-key.js';

/** Editors inside a page of their own size, next to the page's other content. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1280, height: 800 },
});

interface Editor {
  destroy(): void;
  on(event: 'process', listener: () => void): void;
}
type FixtureWindow = {
  openEditor: (options?: object) => Editor;
  editors: Record<string, Editor>;
  saves: string[];
};

/** A long page: a field, an editor as wide as a phone, a wide one, and more page. */
async function open(page: Page): Promise<{ narrow: Locator; wide: Locator; field: Locator }> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    document.body.innerHTML = `
      <main style="max-width: none; padding: 20px">
        <h1>Page</h1>
        <label>Name <input id="field" /></label>
        <div style="display: flex; gap: 20px; margin-top: 20px">
          <div id="narrow" style="width: 375px; height: 620px"></div>
          <div id="wide" style="width: 800px; height: 620px"></div>
        </div>
        <button id="after">After</button>
        <p style="height: 1500px">More</p>
      </main>`;
    const w = window as unknown as FixtureWindow;
    w.editors = {};
    w.saves = [];
    for (const id of ['narrow', 'wide']) {
      const editor = w.openEditor({ container: document.getElementById(id) });
      editor.on('process', () => w.saves.push(id));
      w.editors[id] = editor;
    }
  });
  const narrow = page.locator('#narrow');
  const wide = page.locator('#wide');
  for (const editor of [narrow, wide]) await expect(tab(editor, 'crop')).toBeEnabled();
  return { narrow, wide, field: page.locator('#field') };
}

const tab = (editor: Locator, tool: string): Locator =>
  editor.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
const undo = (editor: Locator): Locator => editor.getByRole('button', { name: 'Undo' });

async function flip(editor: Locator): Promise<void> {
  await editor.getByRole('button', { name: 'Flip horizontal' }).click();
  await expect(undo(editor)).toBeEnabled();
}

/** Presses the middle of the picture. */
async function pressPicture(page: Page, editor: Locator): Promise<void> {
  const box = await editor.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function addRectangle(page: Page, editor: Locator): Promise<Locator> {
  await tab(editor, 'annotate').click();
  await editor.locator('.iris-annotate-panel [data-tool="rect"]').click();
  const box = await editor.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x - 50, y - 40);
  await page.mouse.down();
  await page.mouse.move(x + 50, y + 40, { steps: 4 });
  await page.mouse.up();
  const handles = editor.locator('.iris-annotate-handle');
  await expect(handles.first()).toBeVisible();
  return handles;
}

test('each editor is laid out for the space it has, and leaves the page alone', async ({
  page,
}) => {
  const { narrow, wide } = await open(page);
  for (const editor of [narrow, wide]) {
    const [box, inside] = [
      await editor.boundingBox(),
      await editor.locator('.iris-editor').boundingBox(),
    ];
    expect(inside).toEqual(box);
    await expect(editor.getByRole('button', { name: 'Close image editor' })).toHaveCount(0);
  }
  const rowOf = async (editor: Locator): Promise<boolean> => {
    const [rail, stage] = [
      await editor.locator('.iris-nav-tools').boundingBox(),
      await editor.locator('.iris-stage').boundingBox(),
    ];
    return (rail?.y ?? 0) > (stage?.y ?? 0) + (stage?.height ?? 0);
  };
  expect(await rowOf(narrow)).toBe(true);
  expect(await rowOf(wide)).toBe(false);
  await page.evaluate(() => {
    (document.getElementById('wide') as HTMLElement).style.width = '400px';
  });
  await expect.poll(() => rowOf(wide)).toBe(true);
  // Small both ways: still the narrow layout, with every button in reach.
  await page.evaluate(() => {
    const { style } = document.getElementById('wide') as HTMLElement;
    [style.width, style.height] = ['320px', '400px'];
  });
  await expect
    .poll(async () => (await wide.locator('.iris-editor').boundingBox())?.height)
    .toBeCloseTo(400, 1);
  expect(await rowOf(wide)).toBe(true);
  const [box, save] = [
    await wide.boundingBox(),
    await wide.locator('.iris-button-export').boundingBox(),
  ];
  expect((save?.x ?? 0) + (save?.width ?? 0)).toBeLessThanOrEqual((box?.x ?? 0) + 320);
  expect(await page.evaluate(() => [document.activeElement?.tagName, scrollY])).toEqual([
    'BODY',
    0,
  ]);
});

test('undo keys reach only the editor in use', async ({ page }) => {
  const { narrow, wide, field } = await open(page);
  await flip(narrow);
  await flip(wide);

  await field.click();
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');
  await expect(undo(narrow)).toBeEnabled();
  await expect(undo(wide)).toBeEnabled();

  await pressPicture(page, narrow);
  await page.keyboard.press('Control+z');
  await expect(undo(narrow)).toBeDisabled();
  await expect(undo(wide)).toBeEnabled();

  // The button in focus turned itself off, so the focus is on the page.
  await undo(wide).click();
  await expect(undo(wide)).toBeDisabled();
  await page.keyboard.press('Control+Shift+z');
  await expect(undo(wide)).toBeEnabled();
  await expect(undo(narrow)).toBeDisabled();
});

test('Delete and Escape reach only the editor in use', async ({ page }) => {
  const { narrow, wide, field } = await open(page);
  const narrowHandles = await addRectangle(page, narrow);
  const wideHandles = await addRectangle(page, wide);
  await field.fill('ab');
  await page.keyboard.press('Backspace');
  await page.locator('#after').focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Escape');
  await expect(narrowHandles.first()).toBeVisible();
  await expect(wideHandles.first()).toBeVisible();

  await tab(wide, 'annotate').focus();
  await page.keyboard.press('Delete');
  await expect(wideHandles.first()).toBeHidden();
  await expect(narrowHandles.first()).toBeVisible();
  await expect(field).toHaveValue('a');
});

test('Tab goes through an editor and out again', async ({ page, browserName }) => {
  const { wide } = await open(page);
  await wide.locator('.iris-button-export').focus();
  const isOutside = (): Promise<boolean> =>
    page.evaluate(() => document.activeElement?.id === 'after');
  for (let i = 0; i < 60 && !(await isOutside()); i++) {
    await page.keyboard.press(tabKey(browserName));
  }
  expect(await isOutside()).toBe(true);
});

test('pressing the page closes a pop-up and keeps the focus there', async ({ page }) => {
  const { narrow, wide, field } = await open(page);
  const popups = page.locator('.iris-nested-overlay');
  await wide.getByRole('button', { name: 'Settings' }).click();
  await expect(popups).toHaveCount(1);
  await field.click();
  await expect(popups).toHaveCount(0);
  await expect(field).toBeFocused();

  await wide.getByRole('button', { name: 'Settings' }).click();
  await narrow.getByRole('button', { name: 'Settings' }).click();
  await expect(popups).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(popups).toHaveCount(0);
  await expect(page.locator('.iris-editor')).toHaveCount(2);
});

test('a pop-up stays in the editor when its container changes size', async ({ page }) => {
  const { wide } = await open(page);
  await wide.getByRole('button', { name: 'Settings' }).click();
  const surface = wide.locator('.iris-nested-surface');
  const before = await surface.boundingBox();
  await page.evaluate(() => {
    (document.getElementById('wide') as HTMLElement).style.width = '780px';
  });
  await expect.poll(async () => (await surface.boundingBox())?.x).toBe((before?.x ?? 0) - 20);
});

test('saving keeps the editor open, and closing one leaves the other', async ({ page }) => {
  const { narrow, wide } = await open(page);
  const saves = (): Promise<string[]> =>
    page.evaluate(() => (window as unknown as FixtureWindow).saves);
  await flip(wide);
  await wide.locator('.iris-button-export').click();
  await expect.poll(saves).toEqual(['wide']);
  await expect(undo(wide)).toBeEnabled();
  await wide.locator('.iris-button-export').click();
  await expect.poll(saves).toEqual(['wide', 'wide']);

  await page.evaluate(() => (window as unknown as FixtureWindow).editors.narrow?.destroy());
  await expect(narrow.locator('*')).toHaveCount(0);
  await pressPicture(page, wide);
  await page.keyboard.press('Control+z');
  await expect(undo(wide)).toBeDisabled();
});

test('never scrolls the page', async ({ page }) => {
  const { wide } = await open(page);
  const scrollTo = (y: number): Promise<number> =>
    page.evaluate((top) => {
      window.scrollTo(0, top);
      return window.scrollY;
    }, y);
  const scrolled = (): Promise<number> => page.evaluate(() => window.scrollY);
  const box = await wide.boundingBox();
  if (!box) throw new Error('no editor');

  // Only its lower part on screen, then only its upper part.
  for (const [move, y] of [
    [0, 380],
    [700, 450],
  ] as const) {
    await page.evaluate((margin) => {
      (document.querySelector('main') as HTMLElement).style.marginTop = `${margin}px`;
    }, move);
    const top = await scrollTo(y);
    expect(top).toBe(y);
    // Clicks from a script, as Playwright's own scroll to what they press.
    const click = (selector: string): Promise<void> =>
      wide
        .locator(selector)
        .first()
        .evaluate((el) => (el as HTMLElement).click());
    for (const tool of ['annotate', 'sticker', 'resize', 'finetune', 'crop']) {
      await click(`.iris-util-nav-button[data-utility-id="${tool}"]`);
      await expect(tab(wide, tool)).toHaveAttribute('aria-selected', 'true');
      expect(await scrolled(), tool).toBe(top);
    }
    for (const button of [
      '.iris-button-settings',
      '.iris-crop-toolbar .iris-action[aria-haspopup]',
    ]) {
      // Focus goes back to it on closing.
      await wide
        .locator(button)
        .first()
        .evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
      await click(button);
      await expect(wide.locator('.iris-nested-surface')).toHaveCount(1);
      await expect
        .poll(() => page.evaluate(() => !!document.activeElement?.closest('.iris-nested-surface')))
        .toBe(true);
      expect(await scrolled(), button).toBe(top);
      await page.keyboard.press('Escape');
      await expect(wide.locator('.iris-nested-surface')).toHaveCount(0);
      expect(await scrolled(), button).toBe(top);
    }
    const stage = await wide.locator('.iris-stage').boundingBox();
    if (!stage) throw new Error('no stage');
    await page.mouse.click(stage.x + stage.width / 2, Math.min(700, Math.max(60, stage.y + 200)));
    expect(await scrolled(), 'picture').toBe(top);
  }
});

test('opening below the part on screen leaves the page where it is', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const place = document.createElement('div');
    place.id = 'below';
    place.style.cssText = 'height: 600px';
    document.body.append(place);
    (window as unknown as FixtureWindow).openEditor({ container: place, tool: 'sticker' });
  });
  await expect(tab(page.locator('#below'), 'crop')).toBeEnabled();
  expect(await page.evaluate(() => [window.scrollY, document.activeElement?.tagName])).toEqual([
    0,
    'BODY',
  ]);
});

test('Settings keeps Done in reach in the smallest box', async ({ page }) => {
  const { wide } = await open(page);
  await page.evaluate(() => {
    const { style } = document.getElementById('wide') as HTMLElement;
    [style.width, style.height] = ['320px', '400px'];
  });
  await wide.getByRole('button', { name: 'Settings' }).click();
  const done = wide.locator('.iris-settings-done');
  await expect
    .poll(async () => {
      const [box, button] = [await wide.boundingBox(), await done.boundingBox()];
      return !!box && !!button && button.y + button.height <= box.y + box.height;
    })
    .toBe(true);
});

test('a full-screen editor over the page takes every key', async ({ page }) => {
  const { wide } = await open(page);
  await flip(wide);
  await page.evaluate(() => {
    (window as unknown as FixtureWindow).openEditor();
  });
  const full = page.locator('[data-iris-host="page"]');
  await expect(tab(full, 'crop')).toBeEnabled();
  expect(await full.locator('.iris-editor').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 1280,
    height: 800,
  });
  await page.keyboard.press('Control+z');
  await expect(undo(wide)).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(full).toHaveCount(0);
  await expect(undo(wide)).toBeEnabled();
});

test('has no accessibility problems', async ({ page }) => {
  const { wide } = await open(page);
  await tab(wide, 'annotate').click();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.length])).toEqual([]);
});

test('the tools stand where the shape of the box leaves room for them', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="box" style="height: 672px"></div>';
    const container = document.getElementById('box');
    (window as unknown as FixtureWindow).openEditor({ container });
  });
  const box = page.locator('#box');
  await expect(tab(box, 'crop')).toBeEnabled();
  const look = (width: number) =>
    box.evaluate((element, w) => {
      element.style.width = `${w}px`;
      const at = (selector: string) => element.querySelector(selector)?.getBoundingClientRect();
      const [tools, stage] = [at('.iris-nav-tools'), at('.iris-stage')];
      const name = at('[data-utility-id="crop"] span');
      if (!tools || !stage || !name) throw new Error('no editor');
      return {
        place: tools.right <= stage.left ? 'side' : tools.top >= stage.bottom ? 'below' : 'over',
        hasNames: name.width > 10,
        hasTick: (at('.iris-button-export svg')?.width ?? 0) > 0,
      };
    }, width);
  expect(await look(590)).toEqual({ place: 'below', hasNames: false, hasTick: true });
  expect(await look(660)).toEqual({ place: 'below', hasNames: true, hasTick: false });
  expect(await look(690)).toEqual({ place: 'side', hasNames: true, hasTick: false });
});

/** An editor in a box that the page shows `scale` times as large, or that zooms in as it opens. */
async function openScaled(page: Page, scale: number, zoomsIn = false): Promise<Locator> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    async ([scale, zoomsIn]) => {
      document.body.innerHTML = `<div id="box" style="position: absolute; left: 0; top: 0;
        width: 800px; height: 620px; transform-origin: 0 0; transform: scale(${scale})"></div>`;
      const box = document.getElementById('box');
      const w = window as unknown as FixtureWindow;
      const zoom = zoomsIn && box?.animate({ transform: ['scale(0.2)', 'none'] }, 600);
      w.editors = { box: w.openEditor({ container: box }) };
      if (zoom) await zoom.finished;
    },
    [scale, zoomsIn] as const,
  );
  const editor = page.locator('#box');
  await expect(tab(editor, 'crop')).toBeEnabled();
  return editor;
}

/** Where the crop's frame and its canvas are, in the editor's own pixels. */
async function cropLayout(editor: Locator, scale: number): Promise<number[]> {
  await expect(editor.locator('.iris-handle[data-direction="br"]')).toBeVisible();
  return editor.evaluate((box, scale) => {
    const middle = (direction: string): number[] => {
      const handle = box.querySelector(`.iris-handle[data-direction="${direction}"]`);
      const { x, y, width, height } = (handle as Element).getBoundingClientRect();
      return [(x + width / 2) / scale, (y + height / 2) / scale];
    };
    const { width, height } = (
      box.querySelector('.iris-stage-image') as Element
    ).getBoundingClientRect();
    return [...middle('tl'), ...middle('br'), width / scale, height / scale];
  }, scale);
}

/** The same work in every size: what it leaves behind has to be the same too. */
async function work(page: Page, editor: Locator, scale: number): Promise<Record<string, number[]>> {
  const drag = async (from: [number, number], to: [number, number]): Promise<void> => {
    await page.mouse.move(from[0] * scale, from[1] * scale);
    await page.mouse.down();
    await page.mouse.move(to[0] * scale, to[1] * scale, { steps: 5 });
    // The last move is taken up with the next frame.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    await page.mouse.up();
  };
  const own = async (part: Locator): Promise<number[]> => {
    const box = await part.boundingBox();
    if (!box) throw new Error('not there');
    return [box.x / scale, box.y / scale, box.width / scale, box.height / scale];
  };
  const layout = await cropLayout(editor, scale);
  await editor.getByRole('button', { name: 'Crop shape' }).click();
  const popUp = await own(editor.locator('.iris-nested-surface'));
  await page.keyboard.press('Escape');
  const [, , x = 0, y = 0] = layout;
  await drag([x, y], [x - 150, y - 100]);
  const [dialX = 0, dialY = 0, dialWidth = 0, dialHeight = 0] = await own(
    editor.locator('.iris-dial:visible'),
  );
  const onDial = { x: dialX + dialWidth / 2, y: dialY + dialHeight / 2 };
  await drag([onDial.x, onDial.y], [onDial.x - 40, onDial.y]);
  const dial = [Number(await editor.getByRole('slider', { name: 'Rotation' }).inputValue())];
  await tab(editor, 'redact').click();
  await drag([300, 200], [450, 280]);
  await page.mouse.move(400 * scale, 260 * scale);
  await page.mouse.wheel(0, -300);
  await drag([350, 330], [420, 400]);
  const edits = await page.evaluate(async () => {
    const { box } = (window as unknown as { editors: Record<string, EditsEditor> }).editors;
    const { crop, redact = [] } = (await box?.getEdits()) ?? {};
    return [crop, ...redact].flatMap((area) =>
      area ? [area.x, area.y, area.width, area.height] : [],
    );
  });
  return { layout, popUp, dial, edits };
}

interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
interface EditsEditor {
  getEdits(): Promise<{ crop?: Area; redact?: Area[] }>;
}

test('works the same in an element that the page scales', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 960 });
  const usual = await work(page, await openScaled(page, 1), 1);
  expect(usual.edits).toHaveLength(12);
  expect(usual.dial).not.toEqual([0]);
  for (const scale of [0.5, 1.5]) {
    const scaled = await work(page, await openScaled(page, scale), scale);
    for (const [part, numbers] of Object.entries(usual)) {
      expect(scaled[part], `${part} at ${scale}`).toHaveLength(numbers.length);
      // Two pixels of the picture: one on the page is more than one of them.
      for (const [i, number] of numbers.entries()) {
        expect(Math.abs((scaled[part]?.[i] ?? 0) - number), `${part} at ${scale}`).toBeLessThan(3);
      }
    }
  }
});

test('has the right size in a pop-up that zooms in as it opens', async ({ page }) => {
  const usual = await cropLayout(await openScaled(page, 1), 1);
  const zoomed = await cropLayout(await openScaled(page, 1, true), 1);
  for (const [i, number] of usual.entries()) {
    expect(Math.abs((zoomed[i] ?? 0) - number)).toBeLessThan(1);
  }
});

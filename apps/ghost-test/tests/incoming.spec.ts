import { expect, type Page, test } from '@playwright/test';

/** Pictures the user drops on the editor or pastes. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1100, height: 760 },
});

interface Editor {
  readonly hasEdits: boolean;
  getEdits(): Promise<{
    picture: { width: number; height: number };
    annotate?: Array<{ kind: string; label: string; x: number; y: number; width: number }>;
  }>;
  load(src: File): Promise<void>;
  on(event: string, listener: (payload: { file?: File; width: number }) => void): void;
}
type FixtureWindow = {
  openEditor(options?: object): Editor;
  editor: Editor;
  loads: string[];
  dropped?: File | undefined;
  questions: string[];
  answer: boolean;
  bring(how: 'drop' | 'paste', target: Element, name?: string, at?: [number, number]): boolean;
};

async function open(page: Page, options: object): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate((given) => {
    const w = window as unknown as FixtureWindow;
    w.loads = [];
    w.questions = [];
    w.answer = true;
    w.bring = (how, target, name = 'red.png', [clientX, clientY] = [0, 0]) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [300, 200];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = 'red';
      ctx.fillRect(0, 0, 300, 200);
      const isPicture = name.endsWith('.png');
      const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1] ?? ''), (c) =>
        c.charCodeAt(0),
      );
      const file = new File([isPicture ? bytes : 'text'], name, {
        type: isPicture ? 'image/png' : 'text/plain',
      });
      const data = new DataTransfer();
      data.items.add(file);
      const shared = { bubbles: true, cancelable: true };
      const event =
        how === 'drop'
          ? new DragEvent('drop', { ...shared, dataTransfer: data, clientX, clientY })
          : new ClipboardEvent('paste', shared);
      // Firefox leaves the files out when they are given to the event.
      if (how === 'paste') Object.defineProperty(event, 'clipboardData', { value: data });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    w.editor = w.openEditor({
      confirm(question: string) {
        w.questions.push(question);
        return w.answer;
      },
      ...given,
    });
    w.editor.on('load', ({ file, width }) => {
      w.loads.push(`${width} ${file?.name ?? ''}`.trim());
      w.dropped = file ?? w.dropped;
    });
  }, options);
  await expect(page.locator('.iris-util-nav-button').first()).toBeEnabled();
  await expect.poll(() => loads(page)).toEqual(['1200']);
}

const loads = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as FixtureWindow).loads);
const questions = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as FixtureWindow).questions);

const bring = (
  page: Page,
  how: 'drop' | 'paste',
  selector: string,
  name?: string,
  at?: [number, number],
): Promise<boolean> =>
  page.evaluate(
    ([how, selector, name, at]) => {
      const target = document.querySelector(selector);
      if (!target) throw new Error(`no ${selector}`);
      return (window as unknown as FixtureWindow).bring(how, target, name, at);
    },
    [how, selector, name, at] as const,
  );

test('a dropped picture takes the place of the open one, after a question', async ({ page }) => {
  await open(page, { drop: true });
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  await page.evaluate(() => {
    (window as unknown as FixtureWindow).answer = false;
  });
  expect(await bring(page, 'drop', '.iris-stage')).toBe(true);
  expect(await questions(page)).toEqual(['Open the new picture without saving your changes?']);
  await page.waitForTimeout(200);
  expect(await loads(page)).toEqual(['1200']);

  await page.evaluate(() => {
    (window as unknown as FixtureWindow).answer = true;
  });
  await bring(page, 'drop', '.iris-stage');
  await expect.poll(() => loads(page)).toEqual(['1200', '300 red.png']);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).editor.hasEdits)).toBe(
    false,
  );

  // The page opens it again itself, which is not the user bringing it.
  await page.evaluate(() => {
    const { editor, dropped } = window as unknown as FixtureWindow;
    return editor.load(dropped as File);
  });
  expect(await loads(page)).toEqual(['1200', '300 red.png', '300']);

  // Nothing would be lost now, so there is nothing to ask.
  await bring(page, 'drop', '.iris-stage');
  await expect.poll(() => loads(page)).toHaveLength(4);
  expect(await questions(page)).toHaveLength(2);

  await bring(page, 'drop', '.iris-stage', 'notes.txt');
  await expect(page.locator('.iris-notice')).toContainText('It isn’t a picture');
  expect(await loads(page)).toHaveLength(4);
});

test('in Annotate and Sticker it becomes a sticker where it was dropped', async ({ page }) => {
  await open(page, { drop: true, paste: true });
  for (const [index, tool] of (['annotate', 'sticker'] as const).entries()) {
    const tab = page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const box = await page.locator('.iris-stage').boundingBox();
    if (!box) throw new Error('no stage');
    const at: [number, number] = [box.x + box.width / 2, box.y + box.height / 2 + 60 * index];
    await bring(page, 'drop', '.iris-stage', `${tool}.png`, at);
    const shapes = async () =>
      page.evaluate(
        async () =>
          (await (window as unknown as FixtureWindow).editor.getEdits()).annotate?.map(
            ({ kind, label, x, y, width }) => ({ kind, label, x: x + width / 2, y }),
          ) ?? [],
      );
    await expect.poll(async () => (await shapes()).length).toBe(index + 1);
    const placed = (await shapes())[index];
    expect(placed).toMatchObject({ kind: 'sticker', label: tool });
    expect(Math.abs((placed?.x ?? 0) - 600)).toBeLessThan(2);
    // Selected, so that it can be moved right away.
    await expect(page.getByRole('button', { name: 'Duplicate' })).toBeVisible();
  }
  // Pasted, there is no place for it but the middle.
  await bring(page, 'paste', '.iris-stage', 'third.png');
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { annotate } = await (window as unknown as FixtureWindow).editor.getEdits();
        return annotate?.length;
      }),
    )
    .toBe(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await bring(page, 'drop', '.iris-stage', 'notes.txt');
  await expect(page.locator('.iris-notice')).toContainText('not an image');
  expect(await loads(page)).toEqual(['1200']);
  expect(await questions(page)).toEqual([]);
});

test('nothing is taken while the picture is being saved', async ({ page }) => {
  await open(page, { drop: true, paste: true });
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  const isTaken = await page.evaluate(() => {
    const w = window as unknown as FixtureWindow;
    const stage = document.querySelector('.iris-stage') as Element;
    (document.querySelector('.iris-button-export') as HTMLElement).click();
    return [w.bring('drop', stage), w.bring('paste', stage)];
  });
  // Not left to the browser either, which would open it in place of the page.
  expect(isTaken).toEqual([true, true]);
  await expect(page.locator('.iris-editor')).toHaveCount(0);
  expect(await questions(page)).toEqual([]);
  expect(await loads(page)).toEqual(['1200']);
});

test('a paste in a field, or without the option, is left to the page', async ({ page }) => {
  await open(page, { paste: true });
  await page.locator('.iris-util-nav-button[data-utility-id="resize"]').click();
  await page.locator('.iris-resize-input').first().click();
  expect(await bring(page, 'paste', '.iris-resize-input')).toBe(false);
  expect(await bring(page, 'drop', '.iris-stage')).toBe(false);
  expect(await bring(page, 'paste', '.iris-stage', 'notes.txt')).toBe(false);
  expect(await bring(page, 'paste', '.iris-stage')).toBe(true);
  await expect.poll(() => loads(page)).toEqual(['1200', '300 red.png']);

  await open(page, {});
  expect(await bring(page, 'paste', '.iris-stage')).toBe(false);
  expect(await bring(page, 'drop', '.iris-stage')).toBe(false);
  expect(await loads(page)).toEqual(['1200']);
});

test('the element takes them by its attributes, and has the new picture', async ({ page }) => {
  await open(page, { drop: true });
  const src = await page.evaluate(async () => {
    const w = window as unknown as FixtureWindow;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [400, 200];
    document.body.innerHTML = `<iris-editor src="${canvas.toDataURL()}" drop style="height: 700px"></iris-editor>`;
    const element = document.querySelector('iris-editor') as HTMLElement & { src: unknown };
    const next = (): Promise<unknown> =>
      new Promise((resolve) => element.addEventListener('iris-load', resolve, { once: true }));
    await next();
    const loaded = next();
    w.bring('drop', element.querySelector('.iris-stage') as Element);
    await loaded;
    const { src } = element;
    // Giving it back must not open it again.
    let again = false;
    void next().then(() => {
      again = true;
    });
    element.src = src;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { name: (src as File).name, again };
  });
  expect(src).toEqual({ name: 'red.png', again: false });
});

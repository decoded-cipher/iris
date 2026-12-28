import { expect, type Locator, type Page, test } from '@playwright/test';

/** `<iris-editor>` in a page without a build step, from the same two files that Ghost loads. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
  viewport: { width: 1100, height: 800 },
});

type PageWindow = { log: Array<[name: string, detail: unknown]>; photo(color: string): string };

/** A page with the element in it, and a list of the events that reach it. */
async function open(page: Page, attributes = ''): Promise<Locator> {
  await page.goto('/');
  await page.waitForFunction(() => 'iris' in window);
  await page.evaluate((attributes) => {
    const w = window as unknown as PageWindow;
    w.photo = (color) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = color === 'red' ? [300, 200] : [400, 200];
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 400, 200);
      return canvas.toDataURL('image/png');
    };
    w.log = [];
    document.body.innerHTML = `<div id="a"></div><div id="b"></div>
      <iris-editor src="${w.photo('red')}" style="height: 700px" ${attributes}></iris-editor>`;
    const element = document.querySelector('iris-editor');
    for (const name of ['load', 'change', 'process', 'loaderror', 'saveerror']) {
      element?.addEventListener(`iris-${name}`, (event) => {
        w.log.push([name, (event as CustomEvent).detail]);
      });
    }
  }, attributes);
  const editor = page.locator('iris-editor');
  await expect(editor.locator('.iris-util-nav-button').first()).toBeEnabled();
  return editor;
}

const names = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as PageWindow).log.map(([name]) => name));

test('it opens by its attributes, and says what happens in it', async ({ page }) => {
  const editor = await open(page, 'tools="filter crop" theme="light"');
  expect((await editor.boundingBox())?.height).toBe(700);
  const tools = editor.locator('.iris-util-nav-button');
  await expect(tools).toHaveCount(2);
  await expect(tools.first()).toHaveAttribute('data-utility-id', 'filter');
  await expect(editor.locator('.iris-editor')).toHaveAttribute('data-theme', 'light');
  await editor.locator('.iris-filter-thumb[data-preset-id="chrome"]').click();
  await editor.locator('.iris-button-export').click();
  await expect.poll(() => names(page)).toEqual(['load', 'change', 'process']);
  const saved = await page.evaluate(() => {
    const [, detail] = (window as unknown as PageWindow).log.at(-1) ?? [];
    const { dest, edits } = detail as { dest: File; edits: { filter?: object } };
    return { type: dest.type, isFile: dest instanceof File, hasFilter: Boolean(edits.filter) };
  });
  expect(saved).toEqual({ type: 'image/png', isFile: true, hasFilter: true });
});

test('edits survive a move on the page, and a new picture starts afresh', async ({ page }) => {
  const editor = await open(page);
  await editor.getByRole('button', { name: 'Flip horizontal' }).click();
  const state = () =>
    page.evaluate(() => {
      const element = document.querySelector('iris-editor') as
        | (Element & { editor?: { hasEdits: boolean } })
        | null;
      const editor = element?.editor;
      return {
        hasEdits: editor?.hasEdits,
        editors: document.querySelectorAll('.iris-editor').length,
      };
    });
  await page.evaluate(() => {
    document.getElementById('b')?.append(document.querySelector('iris-editor') as Element);
  });
  expect(await state()).toEqual({ hasEdits: true, editors: 1 });
  await expect(editor.getByRole('button', { name: 'Undo' })).toBeEnabled();

  await page.evaluate(() => {
    const element = document.querySelector('iris-editor') as Element;
    element.setAttribute('src', (window as unknown as PageWindow).photo('blue'));
  });
  await expect.poll(() => names(page)).toEqual(['load', 'change', 'load']);
  expect(await state()).toEqual({ hasEdits: false, editors: 1 });

  await page.evaluate(() => document.querySelector('iris-editor')?.remove());
  await expect(page.locator('.iris-editor')).toHaveCount(0);
});

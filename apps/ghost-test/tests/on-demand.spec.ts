import { expect, type Locator, type Page, test } from '@playwright/test';

/** What a page that installs the packages downloads, and when. */

test.use({ baseURL: 'http://localhost:5176', viewport: { width: 1280, height: 800 } });

interface Editor {
  on(event: string, listener: (event: any) => void): void;
  off(event: string, listener: (event: any) => void): void;
}
type HostWindow = { openEditor: (options?: object) => Editor; editor: Editor };

/** Opens the editor, and gives the list of parts downloaded so far. */
async function open(page: Page, options: object = {}): Promise<() => string[]> {
  const names: string[] = [];
  page.on('request', (request) => {
    const name = /\/([a-z-]+)-[^/]{8}\.js$/.exec(request.url())?.[1];
    if (name && PARTS.includes(name)) names.push(name);
  });
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate((given) => {
    const host = window as unknown as HostWindow;
    host.editor = host.openEditor(given);
  }, options);
  await expect(tab(page, 'crop')).toBeEnabled();
  return () => names;
}

const TOOLS = [
  'annotate',
  'crop',
  'emoji-picker',
  'fill',
  'filter',
  'finetune',
  'frame',
  'redact',
  'resize',
  'sticker',
];
const PARTS = [...TOOLS, 'saving'];
const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);
const more = (page: Page): Locator => page.getByRole('button', { name: 'More emoji' });
const picker = (page: Page): Locator => page.getByRole('group', { name: 'Emoji picker' });

test('a tool is only downloaded once it opens, and the emoji list when asked for', async ({
  page,
}) => {
  const loaded = await open(page);
  expect(loaded()).toEqual(['crop']);
  await tab(page, 'sticker').click();
  await expect(more(page)).toBeVisible();
  expect(loaded()).toEqual(['crop', 'sticker']);
  await more(page).click();
  await expect(picker(page)).toBeVisible();
  expect(loaded()).toEqual(['crop', 'sticker', 'emoji-picker']);
  await tab(page, 'crop').click();
  await tab(page, 'sticker').click();
  await more(page).click();
  await expect(picker(page)).toBeVisible();
  expect(loaded()).toHaveLength(3);
});

test('every tool opens from its own download', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const loaded = await open(page);
  for (const tool of TOOLS.filter((name) => name !== 'emoji-picker')) {
    await tab(page, tool).click();
    await expect(tab(page, tool)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.iris-util-main > *')).not.toHaveCount(0);
  }
  expect(
    loaded()
      .filter((name) => name !== 'saving')
      .sort(),
  ).toEqual(TOOLS.filter((name) => name !== 'emoji-picker'));
  expect(errors).toEqual([]);
});

test('a tool that can’t be downloaded leaves the old one open, and can be tried again', async ({
  page,
}) => {
  await open(page);
  await page.route('**/annotate-*.js', (route) => route.abort());
  await tab(page, 'annotate').click();
  await expect(page.getByRole('alert')).toContainText('The tool couldn’t be loaded');
  await expect(tab(page, 'crop')).toHaveAttribute('aria-selected', 'true');
  await page.unroute('**/annotate-*.js');
  await tab(page, 'annotate').click();
  await expect(tab(page, 'annotate')).toHaveAttribute('aria-selected', 'true');
});

test('the emoji list can be tried again too', async ({ page }) => {
  await open(page, { tool: 'sticker' });
  await page.route('**/emoji-picker-*.js', (route) => route.abort());
  await more(page).click();
  const notice = page.locator('.iris-sticker-notice');
  await expect(notice).toContainText('The emoji list couldn’t be loaded');
  await page.unroute('**/emoji-picker-*.js');
  await more(page).click();
  await expect(picker(page)).toBeVisible();
  await expect(notice).toBeHidden();
});

test('a slow tool stops nothing, and gives way to the next one picked', async ({ page }) => {
  await open(page);
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/redact-*.js', async (route) => {
    await released;
    await route.continue();
  });
  await tab(page, 'redact').click();
  await expect(tab(page, 'redact')).toHaveAttribute('aria-busy', 'true');
  await page.getByRole('button', { name: 'Rotate left' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await tab(page, 'filter').click();
  await expect(tab(page, 'filter')).toHaveAttribute('aria-selected', 'true');
  const arrived = page.waitForResponse('**/redact-*.js');
  release();
  await (await arrived).finished();
  await page.waitForTimeout(100);
  await expect(tab(page, 'filter')).toHaveAttribute('aria-selected', 'true');
});

/** Presses Save, and gives what the page hears of it. */
const save = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const { editor } = window as unknown as HostWindow;
        const onSaved = ({ dest }: { dest: File }): void => done(`${dest.type} ${dest.size > 0}`);
        const onError = ({ message }: { message: string }): void => done(message);
        const done = (answer: string): void => {
          editor.off('process', onSaved);
          editor.off('saveerror', onError);
          resolve(answer);
        };
        editor.on('process', onSaved);
        editor.on('saveerror', onError);
        [...document.querySelectorAll<HTMLElement>('.iris-editor button')]
          .find(({ textContent }) => textContent === 'Done')
          ?.click();
      }),
  );

test('the code for saving is downloaded at the first edit', async ({ page }) => {
  const loaded = await open(page);
  expect(loaded()).toEqual(['crop']);
  await page.getByRole('button', { name: 'Rotate left' }).click();
  await expect.poll(loaded).toEqual(['crop', 'saving']);
  expect(await save(page)).toBe('image/png true');
  expect(loaded()).toEqual(['crop', 'saving']);
});

test('a picture nobody edited can be saved too', async ({ page }) => {
  const loaded = await open(page);
  expect(await save(page)).toBe('image/png true');
  expect(loaded()).toEqual(['crop', 'saving']);
});

test('without the code for saving the edits stay, and saving can be tried again', async ({
  page,
}) => {
  await open(page);
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.route('**/saving-*.js', (route) => route.abort());
  await page.getByRole('button', { name: 'Rotate left' }).click();
  const answer = await save(page);
  expect(answer).toContain('couldn’t be loaded');
  await expect(page.getByRole('alert')).toContainText('The picture wasn’t saved');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.unroute('**/saving-*.js');
  expect(await save(page)).toBe('image/png true');
  expect(errors).toEqual([]);
});

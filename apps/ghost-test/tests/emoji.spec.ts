import { expect, type Locator, type Page, test } from '@playwright/test';

/** Ghost's two files are without the emoji list. It is downloaded when somebody asks for it. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

const BESIDE = 'http://localhost:5174/emoji.txt';
const ONLINE = 'https://cdn.jsdelivr.net/npm/iris-editor-ghost@*/dist/emoji.txt';

type FixtureWindow = { openEditor(options: object): unknown };

/** Opens the Sticker tool, and gives the addresses of the lists asked for so far. */
async function open(page: Page): Promise<string[]> {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('.txt')) asked.push(request.url());
  });
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => (window as unknown as FixtureWindow).openEditor({ tool: 'sticker' }));
  await expect(more(page)).toBeVisible();
  return asked;
}

const more = (page: Page): Locator => page.getByRole('button', { name: 'More emoji' });
const picker = (page: Page): Locator => page.getByRole('group', { name: 'Emoji picker' });
const notice = (page: Page): Locator => page.locator('.iris-sticker-notice');

test('the list is downloaded from beside the editor, once', async ({ page }) => {
  const asked = await open(page);
  expect(asked).toEqual([]);
  await more(page).click();
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole('button', { name: 'grinning face', exact: true })).toHaveText(
    '😀',
  );
  await page.getByRole('searchbox', { name: 'Search emoji' }).fill('woman astronaut');
  await picker(page).getByRole('button', { name: 'woman astronaut', exact: true }).click();
  await expect(picker(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  // A new screen makes a new picker.
  await page.locator('.iris-util-nav-button[data-utility-id="crop"]').click();
  await page.locator('.iris-util-nav-button[data-utility-id="sticker"]').click();
  await more(page).click();
  await expect(picker(page)).toBeVisible();
  expect(asked).toEqual([BESIDE]);
});

for (const [name, answer] of [
  ['isn’t there', { status: 404, body: 'Not found' }],
  ['is a web page', { status: 200, contentType: 'text/html', body: '<!doctype html>' }],
] as const) {
  test(`it comes from npm when it ${name}`, async ({ page, request }) => {
    const list = await (await request.get(BESIDE)).body();
    const headers = { 'access-control-allow-origin': '*' };
    await page.route(BESIDE, (route) => route.fulfill({ ...answer, headers }));
    let referrer: string | undefined = 'not asked';
    await page.route(ONLINE, async (route) => {
      referrer = (await route.request().allHeaders()).referer;
      await route.fulfill({ body: list, contentType: 'text/plain; charset=utf-8', headers });
    });
    const asked = await open(page);
    await more(page).click();
    await expect(picker(page)).toBeVisible();
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatch(/@\d+\.\d+\.\d+\/dist\/emoji\.txt$/);
    expect(referrer).toBeUndefined();
  });
}

test('without a connection the first emoji still work, and the list can be tried again', async ({
  page,
}) => {
  await open(page);
  await page.route(BESIDE, (route) => route.abort());
  await page.route(ONLINE, (route) => route.abort());
  await more(page).click();
  await expect(notice(page)).toContainText('The emoji list couldn’t be loaded');
  await page.locator('.iris-editor button[data-char="⭐"]').click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.unroute(BESIDE);
  await more(page).click();
  await expect(picker(page)).toBeVisible();
  await expect(notice(page)).toBeHidden();
});

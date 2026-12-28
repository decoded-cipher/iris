import { expect, type Locator, type Page, test } from '@playwright/test';

/** Every list of choices has the same look, wherever it is. */

test.use({ baseURL: 'http://localhost:5175', viewport: { width: 1280, height: 800 } });

type FixtureWindow = { openEditor: (options?: object) => unknown };

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    (window as unknown as FixtureWindow).openEditor();
  });
  await expect(tab(page, 'crop')).toBeEnabled();
}

const tab = (page: Page, tool: string): Locator =>
  page.locator(`.iris-util-nav-button[data-utility-id="${tool}"]`);

/** Everything about an open list that should be the same in all of them. */
async function look(page: Page, button: Locator, box: string, row: string): Promise<object> {
  await button.click();
  // The button's own bar may still be sliding in.
  await expect(page.locator('[data-entering]')).toHaveCount(0);
  await page.waitForTimeout(250);
  const found = await page.evaluate(
    ([boxSelector, rowSelector]) => {
      const list = document.querySelector(boxSelector as string) as HTMLElement;
      const first = list.querySelector(rowSelector as string) as HTMLElement;
      const listStyle = getComputedStyle(list);
      const rowStyle = getComputedStyle(first);
      const trigger = [...document.querySelectorAll('[aria-expanded="true"]')].pop() as HTMLElement;
      const [a, b] = [list.getBoundingClientRect(), trigger.getBoundingClientRect()];
      return {
        corners: listStyle.borderRadius,
        border: listStyle.border,
        background: listStyle.backgroundColor,
        gap: Math.round(Math.max(a.top - b.bottom, b.top - a.bottom)),
        rowHeight: first.offsetHeight,
        rowEnd: rowStyle.paddingRight,
        text: `${rowStyle.fontWeight} ${rowStyle.fontSize}`,
      };
    },
    [box, row],
  );
  await page.keyboard.press('Escape');
  return found;
}

test('all lists share one look', async ({ page }) => {
  await open(page);
  const shape = await look(
    page,
    page.getByRole('button', { name: 'Crop shape' }),
    '.iris-shape-popover .iris-nested-surface',
    '.iris-preset-button',
  );
  const looks = [shape];
  const add = async (name: string) =>
    looks.push(
      await look(
        page,
        page.getByRole('combobox', { name, exact: true }),
        '.iris-dropdown-list',
        '.iris-dropdown-item',
      ),
    );
  await tab(page, 'annotate').click();
  await add('Line width');
  await page.getByRole('button', { name: 'Arrow', exact: true }).click();
  await add('Line end');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await add('Font');
  await add('Font style');
  await add('Font size');
  await page.locator('.iris-button-settings').click();
  await add('Format');
  for (const other of looks.slice(1)) expect(other).toEqual(shape);
});

test('a list opened while the tool bars slide in ends up in the same place', async ({ page }) => {
  await open(page);
  const gapOf = async (button: Locator, box: string): Promise<number> => {
    // Unlike a click, this doesn't wait until the button stands still.
    await button.dispatchEvent('click');
    await page.waitForTimeout(600);
    const list = await page.locator(box).boundingBox();
    const anchor = await button.boundingBox();
    await page.keyboard.press('Escape');
    if (!list || !anchor) return Number.NaN;
    const below = list.y - anchor.y - anchor.height;
    return Math.round(Math.max(below, anchor.y - list.y - list.height));
  };
  const shape = page.getByRole('button', { name: 'Crop shape' });
  await tab(page, 'annotate').click();
  const width = page.getByRole('combobox', { name: 'Line width', exact: true });
  expect(await gapOf(width, '.iris-dropdown-list')).toBe(13);
  await tab(page, 'crop').click();
  expect(await gapOf(shape, '.iris-shape-popover .iris-nested-surface')).toBe(13);
});

test('a long list uses the height there is', async ({ page }) => {
  await open(page);
  await tab(page, 'annotate').click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.getByRole('combobox', { name: 'Font size' }).click();
  const list = page.locator('.iris-dropdown-list');
  expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);

  await page.setViewportSize({ width: 1280, height: 520 });
  await expect
    .poll(() => list.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeGreaterThan(0);
  expect((await list.boundingBox())?.y).toBeGreaterThanOrEqual(8);
});

test('only the arrow keys put a ring on a row', async ({ page }) => {
  await open(page);
  await tab(page, 'annotate').click();
  await page.getByRole('combobox', { name: 'Line width' }).click();
  const row = page.locator('.iris-dropdown-item.is-active');
  const ring = () => row.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(await ring()).toBe('none');
  await page.keyboard.press('ArrowDown');
  expect(await ring()).toBe('solid');
});

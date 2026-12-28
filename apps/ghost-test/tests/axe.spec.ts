import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * axe-core accessibility gate. Runs against the modal chrome and every
 * plugin panel via the standalone axe-host page (no Ghost needed) and
 * fails CI on any violation. Chromium-only — axe checks DOM/ARIA, not
 * engine rendering. Scoped to `.iris-editor` and WCAG 2.1 AA only.
 */

const AXE_BUILDER_OPTIONS = {
  wcagTags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] as const,
};

// Without motion, so contrast is measured on the settled page and not mid-fade.
test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

async function openEditor(page: Page, theme = 'dark'): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => typeof (window as unknown as { openEditor?: unknown }).openEditor === 'function',
  );
  await page.evaluate(
    (theme) => (window as unknown as { openEditor: (o: object) => void }).openEditor({ theme }),
    theme,
  );
  await expect(page.locator('.iris-editor')).toBeVisible();
  // Wait until nav buttons are enabled (image loaded).
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).not.toBeDisabled();
}

/** The button is only there for the keyboard, and opens the exact position as well. */
async function insertWithKeys(page: Page): Promise<void> {
  await page.locator('.iris-annotate-insert').focus();
  await page.keyboard.press('Enter');
}

async function runAxe(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .include('.iris-editor')
    .withTags([...AXE_BUILDER_OPTIONS.wcagTags])
    .analyze();
  if (results.violations.length > 0) {
    const summary = results.violations
      .map(
        (v) => `  - [${v.id}] ${v.help} (${v.nodes.length} node${v.nodes.length === 1 ? '' : 's'})`,
      )
      .join('\n');
    throw new Error(
      `axe-core found ${results.violations.length} violation(s) on ${label}:\n${summary}`,
    );
  }
}

const PLUGIN_TABS = [
  'crop',
  'filter',
  'finetune',
  'redact',
  'annotate',
  'frame',
  'fill',
  'sticker',
  'resize',
] as const;

test.describe('axe-core: every editor surface', () => {
  test('annotate panel with an arrow selected', async ({ page }) => {
    await openEditor(page);
    await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
    await page.locator('.iris-annotate-tool[data-tool="arrow"]').click();
    await insertWithKeys(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('[aria-label="Selected shape"]')).toBeVisible();
    await runAxe(page, 'annotate panel with an arrow selected');
  });

  test('colour and position popovers', async ({ page }) => {
    await openEditor(page);
    await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
    await page.locator('.iris-annotate-tool[data-tool="rect"]').click();
    await page.getByRole('button', { name: /^Fill color/ }).click();
    await expect(page.locator('.iris-color-popover')).toBeVisible();
    await runAxe(page, 'colour popover');
    await page.keyboard.press('Escape');
    await insertWithKeys(page);
    await expect(page.locator('.iris-position-popover')).toBeVisible();
    await runAxe(page, 'position popover');
  });

  test('crop shape popover', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Crop shape' }).click();
    await expect(page.locator('.iris-shape-popover-body')).toBeVisible();
    await runAxe(page, 'crop shape popover');
    await page.getByRole('button', { name: 'More' }).click();
    await runAxe(page, 'crop shape popover, More');
  });

  test('settings with the format list open', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('combobox', { name: 'Format' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await runAxe(page, 'settings with the format list open');
  });

  test('a text being written and a hidden area selected', async ({ page }) => {
    await openEditor(page);
    const middle = async (): Promise<[number, number]> => {
      const box = await page.locator('.iris-stage').boundingBox();
      if (!box) throw new Error('no stage');
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
    await page.locator('.iris-annotate-tool[data-tool="text"]').click();
    await page.mouse.click(...(await middle()));
    await expect(page.locator('.iris-annotate-text-editor')).toBeFocused();
    await runAxe(page, 'annotate panel with a text being written');
    await page.locator('.iris-util-nav-button[data-utility-id="redact"]').click();
    await page.mouse.click(...(await middle()));
    await expect(page.getByRole('button', { name: 'Solid fill' })).toBeVisible();
    await runAxe(page, 'redact panel with an area selected');
  });

  test('initial editor mount', async ({ page }) => {
    await openEditor(page);
    await runAxe(page, 'initial mount (crop tab active)');
  });

  for (const tab of PLUGIN_TABS) {
    for (const theme of ['dark', 'light']) {
      test(`${tab} panel, ${theme}`, async ({ page }) => {
        await openEditor(page, theme);
        await page.locator(`.iris-util-nav-button[data-utility-id="${tab}"]`).click();
        // Some panels render async content (e.g. filter thumbnails).
        await page.waitForTimeout(100);
        await runAxe(page, `${tab} panel`);
      });
    }
  }
});

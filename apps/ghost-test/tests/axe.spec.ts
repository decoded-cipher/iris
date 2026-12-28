import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * axe-core accessibility gate. Runs against the modal chrome and every
 * plugin panel via the standalone axe-host page (no Ghost needed) and
 * fails CI on any violation. Chromium-only — axe checks DOM/ARIA, not
 * engine rendering. Scoped to `.pintura-editor` and WCAG 2.1 AA only.
 */

const AXE_BUILDER_OPTIONS = {
  wcagTags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] as const,
};

// Without motion, so contrast is measured on the settled page and not mid-fade.
test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

async function openEditor(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => typeof (window as unknown as { openEditor?: unknown }).openEditor === 'function',
  );
  await page.evaluate(() => (window as unknown as { openEditor: () => void }).openEditor());
  await expect(page.locator('.pintura-editor')).toBeVisible();
  // Wait until nav buttons are enabled (image loaded).
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).not.toBeDisabled();
}

async function runAxe(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .include('.pintura-editor')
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
    await page.locator('.iris-annotate-insert').click();
    await expect(page.locator('.iris-shape-toolbar')).toBeVisible();
    await runAxe(page, 'annotate panel with an arrow selected');
  });

  test('colour and position popovers', async ({ page }) => {
    await openEditor(page);
    await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').click();
    await page.locator('.iris-annotate-tool[data-tool="rect"]').click();
    await page.locator('.iris-color-button').click();
    await expect(page.locator('.iris-color-popover')).toBeVisible();
    await runAxe(page, 'colour popover');
    await page.keyboard.press('Escape');
    await page.locator('.iris-annotate-insert').click();
    await page.getByRole('button', { name: 'Position and size' }).click();
    await expect(page.locator('.iris-position-popover')).toBeVisible();
    await runAxe(page, 'position popover');
  });

  test('crop shape popover', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Crop shape' }).click();
    await expect(page.locator('.iris-shape-popover-body')).toBeVisible();
    await runAxe(page, 'crop shape popover');
  });

  test('settings with the format list open', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('combobox', { name: 'Format' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await runAxe(page, 'settings with the format list open');
  });

  test('initial editor mount', async ({ page }) => {
    await openEditor(page);
    await runAxe(page, 'initial mount (crop tab active)');
  });

  for (const tab of PLUGIN_TABS) {
    test(`${tab} panel`, async ({ page }) => {
      await openEditor(page);
      await page.locator(`.iris-util-nav-button[data-utility-id="${tab}"]`).click();
      // Some panels render async content (e.g. filter thumbnails).
      await page.waitForTimeout(100);
      await runAxe(page, `${tab} panel`);
    });
  }
});

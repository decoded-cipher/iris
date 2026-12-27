import { expect, type Page, test } from '@playwright/test';

/**
 * Keyboard-only end-to-end: open → crop and tilt → finetune → redact →
 * annotate → frame → save, using only Tab / arrow keys / typed values. Runs against the
 * axe-host page (no Ghost needed). Chromium-only — keyboard semantics
 * are identical across engines.
 */

test.use({ baseURL: 'http://localhost:5175' });

async function openEditorViaKeyboard(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => typeof (window as unknown as { openEditor?: unknown }).openEditor === 'function',
  );
  await page.locator('#open').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pintura-editor')).toBeVisible();
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).not.toBeDisabled();
}

test('keyboard-only: open → crop → finetune → redact → annotate → frame → save', async ({
  page,
}) => {
  await openEditorViaKeyboard(page);

  // Focus lands on the editor host or a descendant (dialog root).
  await expect(page.locator('.pintura-editor:focus, .pintura-editor :focus')).toHaveCount(1);

  // ----- Crop: type a 600x400 rect in the shape popover. -----
  // Focusing controls directly mirrors a screen-reader user's
  // form-field quick-key path and avoids counting Tabs.
  await page.getByRole('button', { name: 'Crop shape' }).focus();
  await page.keyboard.press('Enter');
  const width = page.locator('.iris-crop-dims-input[aria-label="Width (pixels)"]');
  const height = page.locator('.iris-crop-dims-input[aria-label="Height (pixels)"]');
  await width.focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('600');
  await page.keyboard.press('Tab'); // Commit on blur
  await height.focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('400');
  await page.keyboard.press('Tab');
  await expect(width).toHaveValue('600');
  await expect(height).toHaveValue('400');
  await page.keyboard.press('Escape');
  await expect(page.locator('.iris-shape-popover-body')).toHaveCount(0);
  await expect(page.locator('.pintura-editor')).toBeVisible();

  // Turn, then tilt with the dial's arrow keys.
  await page.getByRole('button', { name: 'Rotate left' }).focus();
  await page.keyboard.press('Enter');
  const rotation = page.getByRole('slider', { name: 'Rotation' });
  await rotation.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(rotation).toHaveAttribute('aria-valuetext', '0.3°');

  // ----- Switch to Finetune via the tablist's keyboard nav. -----
  // Roving-tabindex with automatic activation: the arrows move and
  // activate the next tab.
  await page.locator('.iris-util-nav-button[data-utility-id="crop"]').focus();
  await page.keyboard.press('ArrowDown'); // filter
  await expect(page.locator(':focus')).toHaveAttribute('data-utility-id', 'filter');
  await page.keyboard.press('ArrowDown'); // finetune
  await expect(page.locator(':focus')).toHaveAttribute('data-utility-id', 'finetune');
  await expect(page.locator('.iris-finetune-panel')).toBeVisible();
  await page.getByRole('radio', { name: 'Saturation' }).focus();
  await page.keyboard.press('Enter');
  const saturation = page.getByRole('slider', { name: 'Saturation' });
  await saturation.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect(saturation).toHaveValue('5');

  // ----- Switch to Redact and place a region via Insert. -----
  await page.locator('.iris-util-nav-button[data-utility-id="finetune"]').focus();
  await page.keyboard.press('ArrowDown'); // redact
  await expect(page.locator(':focus')).toHaveAttribute('data-utility-id', 'redact');
  await expect(page.locator('.iris-redact-panel')).toBeVisible();

  await page.locator('.iris-redact-insert').focus();
  await page.keyboard.press('Enter');
  const redactCoordsRow = page.locator('.iris-redact-coords');
  // Inserting moves focus to the first coordinate field.
  await expect(redactCoordsRow.locator('input').first()).toBeFocused();
  const widthInput = redactCoordsRow.locator('.iris-redact-coords-input[data-field="width"]');
  await widthInput.focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('250');
  await page.keyboard.press('Tab');
  await expect(widthInput).toHaveValue('250');
  await page.keyboard.press('Escape');

  // ----- Switch to Annotate. -----
  await page.locator('.iris-util-nav-button[data-utility-id="redact"]').focus();
  await page.keyboard.press('ArrowDown'); // annotate
  await expect(page.locator(':focus')).toHaveAttribute('data-utility-id', 'annotate');
  await expect(page.locator('.iris-annotate-panel')).toBeVisible();

  // Set a colour via the hex input (keyboard-accessible alternative).
  await page.locator('.iris-annotate-tool[data-tool="rect"]').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Colour/ }).focus();
  await page.keyboard.press('Enter');
  await page.locator('.iris-annotate-hex').focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('#ff3300');
  await page.keyboard.press('Tab');
  await expect(page.locator('.iris-annotate-hex')).toHaveValue('#ff3300');
  await page.keyboard.press('Escape');
  await expect(page.locator('.iris-color-popover')).toHaveCount(0);

  // Keyboard-driven annotation placement: select tool → Insert →
  // type into a coordinate input → verify value persists.
  for (const tool of ['rect', 'ellipse', 'arrow'] as const) {
    await page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).focus();
    await page.keyboard.press('Enter');
    const insertButton = page.locator('.iris-annotate-insert');
    await expect(insertButton).toBeEnabled();
    await insertButton.focus();
    await page.keyboard.press('Enter');
    const coordsRow = page.locator('.iris-annotate-coords');
    await expect(coordsRow).toBeVisible();
    const inputs = coordsRow.locator('.iris-annotate-coords-input');
    await expect(inputs.first()).toBeFocused();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('120');
    await page.keyboard.press('Tab');
    await expect(inputs.first()).toHaveValue('120');
    await page.keyboard.press('Escape');
  }

  // Text path: Insert opens the inline editor (a transparent <textarea>);
  // typing fills its value. Plain Enter inserts a newline (text annotations are
  // multi-line); Ctrl/Cmd+Enter commits and closes the editor.
  await page.locator('.iris-annotate-tool[data-tool="text"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('.iris-annotate-insert').focus();
  await page.keyboard.press('Enter');
  const textEditor = page.locator('.iris-annotate-text-editor');
  await expect(textEditor).toBeFocused();
  await page.keyboard.type('Hello');
  await expect(textEditor).toHaveValue('Hello');
  // Plain Enter adds a newline and keeps the editor open.
  await page.keyboard.press('Enter');
  await page.keyboard.type('world');
  await expect(textEditor).toHaveValue('Hello\nworld');
  await expect(textEditor).toBeVisible();
  // Ctrl+Enter commits and closes.
  await page.keyboard.press('Control+Enter');
  await expect(textEditor).toBeHidden();

  // ----- Switch to Frame and pick a preset. -----
  await page.locator('.iris-util-nav-button[data-utility-id="annotate"]').focus();
  await page.keyboard.press('ArrowDown'); // frame
  await expect(page.locator(':focus')).toHaveAttribute('data-utility-id', 'frame');
  await expect(page.locator('.iris-frame-panel')).toBeVisible();
  // Strip is a radiogroup; focus a thumb and press Enter to pick it.
  const polaroidThumb = page.locator('.iris-frame-thumb[data-preset-id="polaroid"]');
  await polaroidThumb.focus();
  await page.keyboard.press('Enter');
  await expect(polaroidThumb).toHaveAttribute('aria-checked', 'true');

  // ----- Save: focus the export button, press Enter. -----
  await page.locator('.iris-button-export').focus();
  await page.keyboard.press('Enter');

  // Editor closes after a successful save (contract §4.2).
  await expect(page.locator('.pintura-editor')).toHaveCount(0);
});

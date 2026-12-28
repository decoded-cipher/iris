import { expect, test } from '@playwright/test';

/** `<IrisEditor>` in a React page in strict mode, which opens everything twice. */

test.use({ baseURL: 'http://localhost:5176', viewport: { width: 1100, height: 760 } });

test('it follows the page, and the page can call it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/react.html');
  const log = page.locator('output');
  const editor = page.locator('.iris-editor');
  const undo = editor.getByRole('button', { name: 'Undo' });
  const revert = editor.getByRole('button', { name: 'Revert all changes' });
  await expect(log).toHaveText('load');
  await expect(editor).toHaveCount(1);

  await editor.getByRole('button', { name: 'Flip horizontal' }).click();
  await editor.locator('.iris-button-export').click();
  // The page hands the edits back. That mustn't start the picture again.
  await expect(log).toHaveText('load edited image/png');
  await expect(undo).toBeEnabled();
  await expect(revert).toBeEnabled();
  await page.getByRole('button', { name: 'Undo from code' }).click();
  await expect(log).toHaveText('load edited image/png clean');

  await page.getByRole('button', { name: 'Next picture' }).click();
  await expect(log).toHaveText('load edited image/png clean load');
  await expect(revert).toBeDisabled();
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(editor).toHaveCount(0);
  expect(errors).toEqual([]);
});

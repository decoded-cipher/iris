import { expect, type Page, test } from '@playwright/test';
import { ENGLISH } from 'iris-editor/english';

/**
 * Opens everything in a made-up language, where each text stands between ⟦ and ⟧ and is longer
 * than in English, as most languages are. Any text outside the marks can't be translated.
 */

test.use({ baseURL: 'http://localhost:5175' });

type FixtureWindow = {
  openEditor: (options?: object) => { load(src: string): Promise<void> };
  editor: { load(src: string): Promise<void> };
  fixedText: Set<string>;
};

const MADE_UP = Object.fromEntries(
  Object.entries(ENGLISH).map(([group, words]) => [
    group,
    Object.fromEntries(
      Object.entries(words).map(([key, word]) => [
        key,
        `⟦${word}${'·'.repeat(Math.ceil(word.length * 0.4))}⟧`,
      ]),
    ),
  ]),
);

/** The same in every language: numbers, colour codes, single keys, and the names of formats. */
const SAME = /^(\P{L}*|#[\da-f]{6,8}|[A-Z]|WebP|AVIF|JPEG|PNG|Stamp)$/u;

/** Note every text and label that is ever in the editor, however short a time. */
async function watch(page: Page, same: { source: string; flags: string }): Promise<void> {
  await page.evaluate(({ source, flags }) => {
    const known = window as unknown as FixtureWindow;
    known.fixedText = new Set();
    const isSame = new RegExp(source, flags);
    const labels = [
      'aria-label',
      'aria-description',
      'aria-roledescription',
      'aria-valuetext',
      'title',
      'placeholder',
      'alt',
    ];
    const note = (text: string | null, where: Element | null): void => {
      let rest = text ?? '';
      while (/⟦[^⟦⟧]*⟧/.test(rest)) rest = rest.replace(/⟦[^⟦⟧]*⟧/g, ' ');
      const isFont = where instanceof HTMLElement && where.style.fontFamily !== '';
      const isEmojiName = where?.matches('.iris-sticker-emoji-cell');
      if (isSame.test(rest.trim()) || isFont || isEmojiName) return;
      known.fixedText.add(`${where?.className || where?.tagName}: ${text?.trim()}`);
    };
    const look = (node: Node): void => {
      if (node instanceof Text) note(node.data, node.parentElement);
      if (!(node instanceof Element)) return;
      for (const name of labels) if (node.hasAttribute(name)) note(node.getAttribute(name), node);
      for (const child of node.childNodes) look(child);
    };
    const editor = document.querySelector('.iris-editor') as Element;
    look(editor);
    new MutationObserver((changes) => {
      for (const { target, type, addedNodes, attributeName } of changes) {
        if (type === 'childList') for (const node of addedNodes) look(node);
        else if (type === 'characterData') look(target);
        else note((target as Element).getAttribute(attributeName ?? ''), target as Element);
      }
    }).observe(editor, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: labels,
    });
  }, same);
}

async function open(page: Page, text: object): Promise<void> {
  await page.evaluate((words) => {
    const stamp = {
      id: 'stamp',
      label: 'Stamp',
      icon: '<svg></svg>',
      state: { on: false },
      open(tool: { panel: HTMLElement; set(state: object): void; commit(): void }) {
        tool.panel.innerHTML = '<button type="button">+</button>';
        tool.panel.firstElementChild?.addEventListener('click', () => {
          tool.set({ on: true });
          tool.commit();
        });
      },
      paint: () => {
        throw new Error('⟦broken⟧');
      },
    };
    const known = window as unknown as FixtureWindow;
    known.editor = known.openEditor({ text: words, customTools: [stamp] });
  }, text);
  await watch(page, { source: SAME.source, flags: SAME.flags });
  await expect(page.locator('.iris-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
}

/** Open the lists and pop-ups of the tool that is open, one after the other. */
async function openPopUps(page: Page): Promise<void> {
  const buttons = page.locator(
    ':is(.iris-util-main, .iris-util-toolbar, .iris-stage) [aria-haspopup]:visible',
  );
  for (let index = 0; index < (await buttons.count()); index++) {
    // Not a click: some are only there for the keyboard.
    await buttons.nth(index).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.iris-nested-overlay')).toBeVisible();
    await page.keyboard.press('Escape');
  }
}

async function onPicture(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = await page.locator('.iris-stage').boundingBox();
  if (!box) throw new Error('no stage');
  return [box.x + box.width * x, box.y + box.height * y];
}

const tab = async (page: Page, id: string): Promise<void> => {
  await page.locator(`.iris-util-nav-button[data-utility-id="${id}"]`).click();
  await expect(page.locator(`.iris-root[data-tab="${id}"]`)).toBeVisible();
};

async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  await page.mouse.move(...(await onPicture(page, ...from)));
  await page.mouse.down();
  await page.mouse.move(...(await onPicture(page, ...to)), { steps: 4 });
  await page.mouse.up();
}

const PARTS: Record<string, (page: Page) => Promise<void>> = {
  async crop(page) {
    await openPopUps(page);
    await page.locator('.iris-crop-toolbar .iris-action').last().click();
    await page.locator('.iris-shape-popover button').last().click();
  },

  async 'drawing shapes'(page) {
    await tab(page, 'annotate');
    for (const [index, tool] of ['freehand', 'line', 'arrow', 'rect', 'ellipse'].entries()) {
      await page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).click();
      await openPopUps(page);
      await drag(page, [0.35 + index * 0.05, 0.35], [0.4 + index * 0.05, 0.6]);
      await openPopUps(page);
    }
    for (const tool of ['highlight', 'eraser', 'select']) {
      await page.locator(`.iris-annotate-tool[data-tool="${tool}"]`).click();
      await openPopUps(page);
    }
  },

  async 'a path, a text and the keys'(page) {
    await tab(page, 'annotate');
    await page.locator('.iris-annotate-tool[data-tool="path"]').click();
    for (const x of [0.4, 0.5, 0.55]) await page.mouse.click(...(await onPicture(page, x, 0.3)));
    await page.keyboard.press('Enter');
    await page.locator('.iris-annotate-tool[data-tool="text"]').click();
    await openPopUps(page);
    await page.mouse.click(...(await onPicture(page, 0.6, 0.4)));
    await expect(page.locator('.iris-annotate-text-editor')).toBeFocused();
    await page.keyboard.press('Escape');
    await openPopUps(page);
    await page.keyboard.press('ControlOrMeta+d');
    await page.keyboard.press('Delete');
    await page.locator('.iris-annotate-tool[data-tool="rect"]').click();
    await page.locator('.iris-annotate-insert').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.iris-position-popover')).toBeVisible();
  },

  async stickers(page) {
    await tab(page, 'sticker');
    await page.locator('.iris-sticker-tile').first().click();
    await openPopUps(page);
    for (const set of ['markers', 'eu']) {
      await page.locator(`.iris-sticker-set[data-set="${set}"]`).click();
      await openPopUps(page);
      await page.locator('.iris-sticker-tile').first().click();
    }
    await upload(page);
    await page.locator('.iris-sticker-set[data-set="emoji"]').click();
    await page.locator('.iris-sticker-choose-emoji').click();
    await expect(page.locator('.iris-sticker-emoji-cell').first()).toBeVisible();
    await page.locator('.iris-sticker-emoji-search-input').fill('qqqq');
    await expect(page.locator('.iris-sticker-emoji-empty')).toBeVisible();
  },

  async 'the other tools'(page) {
    await tab(page, 'fill');
    await openPopUps(page);
    await tab(page, 'redact');
    await drag(page, [0.45, 0.45], [0.55, 0.55]);
    await openPopUps(page);
    await tab(page, 'frame');
    for (const frame of await page.locator('.iris-frame-thumb').all()) {
      await frame.click();
      await openPopUps(page);
    }
    await tab(page, 'filter');
    await page.locator('.iris-filter-thumb').nth(2).click();
    await tab(page, 'finetune');
    await openPopUps(page);
    await tab(page, 'resize');
    await page.locator('.iris-resize-panel input').first().fill('300');
    await page.keyboard.press('Enter');
  },

  async 'the bar, Settings and problems'(page) {
    await tab(page, 'stamp');
    await page.locator('.iris-util-main button').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.locator('.iris-button-settings').click();
    await page.locator('.iris-settings-format').click();
    await page.locator('.iris-dropdown-item[data-value="image/jpeg"]').click();
    await page.locator('.iris-settings input[type="checkbox"]').first().click({ force: true });
    await page.keyboard.press('Escape');
    await page.keyboard.press('?');
    await page.keyboard.press('Escape');
    await page.locator('.iris-history-undo').click();
    await page.locator('.iris-history-redo').click();
    await page.locator('.iris-history-revert').click();
    await page.evaluate(() =>
      (window as unknown as FixtureWindow).editor.load('missing.png').catch(() => {}),
    );
    await expect(page.getByRole('alert')).toContainText('couldn’t be opened');
  },
};

/** One sticker that works, one that doesn't, and then away with the first. */
async function upload(page: Page): Promise<void> {
  const input = page.locator('.iris-sticker-panel input[type="file"]');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h9v9z"/></svg>';
  const file = (name: string, content: string) => ({
    name,
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(content),
  });
  await input.setInputFiles(file('⟦mine⟧.svg', svg));
  await page.locator('.iris-sticker-set[data-set="custom"]').click();
  await input.setInputFiles(file('⟦broken⟧.svg', 'no picture'));
  await page.waitForTimeout(100);
  await page.locator('.iris-sticker-remove').click();
}

for (const [name, visit] of Object.entries(PARTS)) {
  test(`every text can be translated: ${name}`, async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => 'openEditor' in window);
    await open(page, MADE_UP);
    await visit(page);
    expect(await page.evaluate(() => [...(window as unknown as FixtureWindow).fixedText])).toEqual(
      [],
    );
  });
}

import type { Kit } from '../kit.js';
import { EDITOR_TEXT } from '../text.js';

export interface ShellDom {
  readonly editor: HTMLElement;
  readonly modal: HTMLElement;
  readonly root: HTMLElement;
  readonly main: HTMLElement;
  readonly stage: HTMLElement;
  readonly navTools: HTMLElement;
  /** Left end of the top bar, after Close if there is one. */
  readonly barStart: HTMLElement;
  readonly barCenter: HTMLElement;
  /** Row above the image for the open tool's actions. Hidden while empty. */
  readonly utilToolbar: HTMLElement;
  readonly utilMain: HTMLElement;
  readonly closeButton: HTMLButtonElement;
  readonly settingsButton: HTMLButtonElement;
  readonly exportButton: HTMLButtonElement;
  readonly exportLabel: HTMLElement;
  /** Visually-hidden polite live region for one-shot announcements. */
  readonly liveRegion: HTMLElement;
  readonly titleId: string;
}

export interface BuildShellDomOptions {
  kit: Kit;
  /** Part of a page, not a window over it. */
  isEmbedded?: boolean;
}

// Monotonic id prefix so multiple editor instances on one page get distinct namespaces for aria-controls/labelledby.
let nextEditorId = 0;

/**
 * Build the DOM skeleton for an editor session.
 *
 * The util-main `aria-labelledby` is updated on tab switch by `setActiveUtilityButton`
 * to complete the tablist/tab/tabpanel triple.
 */
export function buildShellDom(options: BuildShellDomOptions): ShellDom {
  const { kit } = options;
  const text = kit.text(EDITOR_TEXT);
  const editorId = `iris-editor-${++nextEditorId}`;
  const titleId = `${editorId}-title`;

  const editor = document.createElement('div');
  editor.className = 'iris-editor';
  editor.id = editorId;
  editor.setAttribute('role', options.isEmbedded ? 'region' : 'dialog');
  if (!options.isEmbedded) editor.setAttribute('aria-modal', 'true');
  editor.setAttribute('aria-labelledby', titleId);
  // tabindex=-1 so the focus trap lands initial focus on the dialog root, not the close button.
  editor.tabIndex = -1;

  const title = document.createElement('h2');
  title.id = titleId;
  title.className = 'iris-visually-hidden';
  title.textContent = text.title;

  const modal = document.createElement('div');
  modal.className = 'iris-modal';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.title = text.close;
  closeButton.setAttribute('aria-label', text.closeEditor);
  closeButton.className = 'iris-bar-button iris-button-close';
  closeButton.innerHTML = kit.icon('close');

  const settingsButton = document.createElement('button');
  settingsButton.type = 'button';
  settingsButton.title = text.settings;
  settingsButton.setAttribute('aria-label', text.settings);
  settingsButton.setAttribute('aria-haspopup', 'dialog');
  settingsButton.setAttribute('aria-expanded', 'false');
  settingsButton.className = 'iris-bar-button iris-button-settings';
  settingsButton.innerHTML = kit.icon('settings');

  const root = document.createElement('div');
  root.className = 'iris-root';
  root.setAttribute('data-env', 'landscape has-navigation');

  const main = document.createElement('div');
  main.className = 'iris-main';

  const stage = document.createElement('div');
  stage.className = 'iris-stage';
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-label', text.picture);
  // Takes focus when the picture is pressed, so the arrow keys act on it.
  stage.tabIndex = -1;

  const utilMain = document.createElement('div');
  utilMain.id = `${editorId}-panel`;
  utilMain.className = 'iris-util-main';
  utilMain.setAttribute('role', 'tabpanel');
  utilMain.setAttribute('tabindex', '0');

  const navTools = document.createElement('div');
  navTools.className = 'iris-nav-tools';
  navTools.hidden = kit.hides('toolList');

  const topBar = document.createElement('div');
  topBar.className = 'iris-top-bar';
  topBar.hidden = kit.hides('topBar');
  const barStart = document.createElement('div');
  barStart.className = 'iris-bar-start';
  const barCenter = document.createElement('div');
  barCenter.className = 'iris-bar-center';
  const barEnd = document.createElement('div');
  barEnd.className = 'iris-bar-end';

  const utilToolbar = document.createElement('div');
  utilToolbar.className = 'iris-util-toolbar';

  const exportButton = document.createElement('button');
  exportButton.type = 'button';
  exportButton.className = 'iris-button-export';
  exportButton.setAttribute('aria-label', text.save);
  const exportLabel = document.createElement('span');
  exportLabel.className = 'iris-export-label';
  exportLabel.textContent = text.save;
  // Phones show the tick instead (see mobile.css).
  exportButton.innerHTML = kit.icon('check');
  exportButton.appendChild(exportLabel);

  if (!options.isEmbedded) {
    // Shared with Revert.
    barStart.classList.add('iris-bar-group');
    barStart.appendChild(closeButton);
  }
  barEnd.append(settingsButton, exportButton);
  topBar.append(barStart, barCenter, barEnd);

  // aria-atomic so screen readers read the whole message, not just diffed tokens.
  const liveRegion = document.createElement('div');
  liveRegion.className = 'iris-visually-hidden';
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');

  // In the order they are seen in, which is the order Tab goes by. The rest is up to the styles.
  const { layout, animations } = kit.choices;
  main.append(utilToolbar, ...(layout.controls === 'top' ? [utilMain, stage] : [stage, utilMain]));
  root.append(...(layout.bar === 'bottom' ? [navTools, main, topBar] : [topBar, navTools, main]));
  if (layout.direction !== 'auto') root.dataset.direction = layout.direction;
  root.dataset.bar = layout.bar;
  root.dataset.toolColumn = layout.toolColumn;
  root.dataset.toolRow = layout.toolRow;
  root.dataset.controls = layout.controls;
  if (animations !== 'auto') editor.dataset.animations = animations;

  modal.appendChild(title);
  modal.appendChild(root);
  modal.appendChild(liveRegion);

  editor.appendChild(modal);

  return {
    editor,
    modal,
    root,
    main,
    stage,
    navTools,
    barStart,
    barCenter,
    utilToolbar,
    utilMain,
    closeButton,
    settingsButton,
    exportButton,
    exportLabel,
    liveRegion,
    titleId,
  };
}

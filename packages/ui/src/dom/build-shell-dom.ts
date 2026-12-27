import { icon } from '../icons.js';

export interface ShellDom {
  readonly editor: HTMLElement;
  readonly modal: HTMLElement;
  readonly root: HTMLElement;
  readonly main: HTMLElement;
  readonly stage: HTMLElement;
  readonly navTools: HTMLElement;
  /** Left end of the top bar, after Close. */
  readonly barStart: HTMLElement;
  readonly barCenter: HTMLElement;
  /** Row above the image for the open tool's actions. Hidden while empty. */
  readonly utilToolbar: HTMLElement;
  readonly utilMain: HTMLElement;
  readonly closeButton: HTMLButtonElement;
  readonly settingsButton: HTMLButtonElement;
  readonly exportButton: HTMLButtonElement;
  /** Visually-hidden polite live region for one-shot announcements. */
  readonly liveRegion: HTMLElement;
  readonly titleId: string;
}

export interface BuildShellDomOptions {
  exportLabel: string;
}

// Monotonic id prefix so multiple editor instances on one page get distinct namespaces for aria-controls/labelledby.
let nextEditorId = 0;

/**
 * Build the DOM skeleton for an editor session.
 *
 * The editor's own structure is namespaced `iris-*`. Two class tokens are
 * the exception — `pintura-editor` on the host and `PinturaModal` on the modal
 * wrapper. Ghost's runtime looks those up by name (the host class scopes Ghost's
 * theme-variable overrides; the modal class is what Ghost's close-button click
 * handler selects on), so they exist purely for Ghost compatibility — not as
 * branding, and implying no affiliation with or endorsement by the editor Ghost
 * named them after. See `docs/ghost-contract.md`. The integration breaks if
 * those two tokens change.
 *
 * The util-main `aria-labelledby` is updated on tab switch by `setActiveUtilityButton`
 * to complete the tablist/tab/tabpanel triple.
 */
export function buildShellDom(options: BuildShellDomOptions): ShellDom {
  const editorId = `iris-editor-${++nextEditorId}`;
  const titleId = `${editorId}-title`;

  const editor = document.createElement('div');
  // `pintura-editor`: Ghost-compatibility hook only (theme-variable scope), not
  // branding and no affiliation/endorsement implied. See the file docblock.
  editor.className = 'pintura-editor iris-editor';
  editor.id = editorId;
  editor.setAttribute('role', 'dialog');
  editor.setAttribute('aria-modal', 'true');
  editor.setAttribute('aria-labelledby', titleId);
  // tabindex=-1 so the focus trap lands initial focus on the dialog root, not the close button.
  editor.tabIndex = -1;

  const title = document.createElement('h2');
  title.id = titleId;
  title.className = 'iris-visually-hidden';
  title.textContent = 'Image editor';

  // `PinturaModal`: Ghost-compatibility hook only — Ghost's body-level click
  // handler selects on `.PinturaModal button[title="Close"]` to detect explicit
  // closes. Not branding, no affiliation/endorsement implied. See the file
  // docblock and docs/ghost-contract.md (Dismissal).
  const modal = document.createElement('div');
  modal.className = 'PinturaModal iris-modal';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.title = 'Close';
  closeButton.setAttribute('aria-label', 'Close image editor');
  closeButton.className = 'iris-bar-button iris-button-close';
  closeButton.innerHTML = icon('close');

  const settingsButton = document.createElement('button');
  settingsButton.type = 'button';
  settingsButton.title = 'Settings';
  settingsButton.setAttribute('aria-label', 'Settings');
  settingsButton.setAttribute('aria-haspopup', 'dialog');
  settingsButton.setAttribute('aria-expanded', 'false');
  settingsButton.className = 'iris-bar-button iris-button-settings';
  settingsButton.innerHTML = icon('settings');

  const root = document.createElement('div');
  root.className = 'iris-root';
  root.setAttribute('data-env', 'landscape has-navigation');

  const main = document.createElement('div');
  main.className = 'iris-main';

  const stage = document.createElement('div');
  stage.className = 'iris-stage';
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-label', 'Image preview');
  // Takes focus when the picture is pressed, so the arrow keys act on it.
  stage.tabIndex = -1;

  const utilMain = document.createElement('div');
  utilMain.id = `${editorId}-panel`;
  utilMain.className = 'iris-util-main';
  utilMain.setAttribute('role', 'tabpanel');
  utilMain.setAttribute('tabindex', '0');

  const navTools = document.createElement('div');
  navTools.className = 'iris-nav-tools';

  const topBar = document.createElement('div');
  topBar.className = 'iris-top-bar';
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
  exportButton.setAttribute('aria-label', options.exportLabel);
  // Phones show the short label (see mobile.css).
  for (const [className, label] of [
    ['iris-export-label', options.exportLabel],
    ['iris-export-label-short', 'Save'],
  ] as const) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = label;
    exportButton.appendChild(span);
  }

  barStart.appendChild(closeButton);
  barEnd.append(settingsButton, exportButton);
  topBar.append(barStart, barCenter, barEnd);

  // aria-atomic so screen readers read the whole message, not just diffed tokens.
  const liveRegion = document.createElement('div');
  liveRegion.className = 'iris-visually-hidden';
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');

  main.appendChild(utilToolbar);
  main.appendChild(stage);
  main.appendChild(utilMain);

  root.append(topBar, navTools, main);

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
    liveRegion,
    titleId,
  };
}

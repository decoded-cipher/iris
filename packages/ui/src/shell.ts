import type { UtilityId } from 'iris-editor-core';
import { buildShellDom, type ShellDom } from './dom/build-shell-dom.js';
import { registerEditor } from './dom/key-owner.js';
import { keepAboveKeyboard } from './dom/keyboard-space.js';
import { attachStripScroll } from './dom/strip-scroll.js';
import type { Kit } from './kit.js';
import { EDITOR_TEXT } from './text.js';

const NOTICE_MS = 12_000;

export interface ShellOptions {
  host: HTMLElement;
  kit: Kit;
  /** The host is a place on the page, instead of the whole screen. */
  isEmbedded?: boolean;
  onExportClick: () => void;
  onCloseClick: () => void;
  onSettingsClick: () => void;
}

export interface ShellHandle {
  readonly editor: HTMLElement;
  readonly root: HTMLElement;
  readonly exportButton: HTMLButtonElement;
  readonly settingsButton: HTMLButtonElement;
  readonly closeButton: HTMLButtonElement;
  readonly stage: HTMLElement;
  readonly utilMain: HTMLElement;
  readonly utilToolbar: HTMLElement;
  readonly navTools: HTMLElement;
  readonly barStart: HTMLElement;
  readonly barCenter: HTMLElement;
  /** Record the open tab on the root, for per-tab styling. */
  setTab(id: UtilityId): void;
  /** Play the short entrance of the panels a tool just put on screen. */
  showEntrance(): void;
  /** Polite live-region announcer; identical messages re-announce via a trailing-space flip (NVDA/JAWS suppress duplicate text). */
  announce(message: string): void;
  /** Show a problem on screen until it is dismissed or a while has passed. */
  warn(message: string): void;
  /** While a picture is being saved only Close responds. */
  setSaving(saving: boolean): void;
  destroy(): void;
}

export function mountShell(options: ShellOptions): ShellHandle {
  const { kit } = options;
  const words = kit.text(EDITOR_TEXT);
  const dom: ShellDom = buildShellDom(options);

  const onExport = () => options.onExportClick();
  const onClose = () => options.onCloseClick();
  const onSettings = () => options.onSettingsClick();
  dom.exportButton.addEventListener('click', onExport);
  dom.closeButton.addEventListener('click', onClose);
  dom.settingsButton.addEventListener('click', onSettings);

  options.host.appendChild(dom.editor);
  options.host.dataset.irisHost = options.isEmbedded ? 'embedded' : 'page';
  const unregister = registerEditor(dom.editor, !options.isEmbedded);
  const detachStripScroll = attachStripScroll(dom.editor);
  // On a page, the browser itself scrolls to the field in use.
  const stopKeyboardWatch = options.isEmbedded ? undefined : keepAboveKeyboard(dom.editor);

  // NVDA/JAWS suppress identical-text updates in live regions; flip a trailing space to force re-announce.
  let announceFlip = false;
  function announce(message: string): void {
    announceFlip = !announceFlip;
    dom.liveRegion.textContent = announceFlip ? `${message} ` : message;
  }

  // Only on a real tool change: undo rebuilds the same panel and must not replay it.
  let entranceTimer: ReturnType<typeof setTimeout> | undefined;
  function showEntrance(): void {
    clearTimeout(entranceTimer);
    dom.root.dataset.entering = '';
    entranceTimer = setTimeout(() => {
      delete dom.root.dataset.entering;
    }, 600);
  }

  let notice: HTMLElement | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function dismissNotice(): void {
    clearTimeout(noticeTimer);
    notice?.remove();
    notice = undefined;
  }
  function warn(message: string): void {
    dismissNotice();
    notice = document.createElement('div');
    notice.className = 'iris-notice';
    notice.setAttribute('role', 'alert');
    const text = document.createElement('span');
    text.textContent = message;
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'iris-bar-button';
    dismiss.setAttribute('aria-label', words.dismiss);
    dismiss.innerHTML = kit.icon('close', { width: 16, height: 16 });
    dismiss.addEventListener('click', dismissNotice);
    notice.append(text, dismiss);
    dom.modal.appendChild(notice);
    noticeTimer = setTimeout(dismissNotice, NOTICE_MS);
  }

  const labels = [...dom.exportButton.children].map((label) => ({
    label,
    text: label.textContent ?? '',
  }));
  function setSaving(saving: boolean): void {
    if (saving) dismissNotice();
    for (const { label, text } of labels) label.textContent = saving ? words.saving : text;
    // Stays focusable, so keyboard users are not thrown out of the editor.
    dom.exportButton.setAttribute('aria-disabled', String(saving));
    const others = [...dom.barStart.children].filter((child) => child !== dom.closeButton);
    for (const element of [dom.barCenter, dom.navTools, dom.main, dom.settingsButton, ...others]) {
      element.toggleAttribute('inert', saving);
    }
  }

  return {
    editor: dom.editor,
    root: dom.root,
    exportButton: dom.exportButton,
    settingsButton: dom.settingsButton,
    closeButton: dom.closeButton,
    stage: dom.stage,
    utilMain: dom.utilMain,
    utilToolbar: dom.utilToolbar,
    navTools: dom.navTools,
    barStart: dom.barStart,
    barCenter: dom.barCenter,
    setTab(id) {
      dom.root.dataset.tab = id;
    },
    showEntrance,
    announce,
    warn,
    setSaving,
    destroy() {
      unregister();
      detachStripScroll();
      stopKeyboardWatch?.();
      clearTimeout(entranceTimer);
      clearTimeout(noticeTimer);
      dom.exportButton.removeEventListener('click', onExport);
      dom.closeButton.removeEventListener('click', onClose);
      dom.settingsButton.removeEventListener('click', onSettings);
      dom.editor.remove();
    },
  };
}

/**
 * Focus trap + initial-focus + restore-on-release for the editor dialog.
 *
 * The Tab keydown path doesn't trap screen readers' virtual cursors — `aria-modal=true`
 * is what makes content outside the dialog inert for assistive tech. On release, focus
 * returns to the element that was active before the trap installed (usually the trigger).
 */
import { focusableIn, wrapTab } from './focusable.js';
import { ownsKey } from './key-owner.js';

export interface InstallFocusTrapOptions {
  readonly host: HTMLElement;
  /** Element to focus on mount. Defaults to the first focusable descendant of `host`. */
  readonly initialFocus?: HTMLElement;
}

export interface FocusTrapHandle {
  /** Tear down listeners and restore focus to the trigger element. */
  release(): void;
}

/** Install the focus trap and seed initial focus. */
export function installFocusTrap(options: InstallFocusTrapOptions): FocusTrapHandle {
  const { host } = options;
  const trigger =
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null;

  // rAF so the DOM is laid out before focus — initial tabIndex may have been set in this same tick.
  const seedTarget = options.initialFocus ?? focusableIn(host)[0];
  if (seedTarget) {
    requestAnimationFrame(() => seedTarget.focus());
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (ownsKey(host, event)) wrapTab(event, host);
  };
  document.addEventListener('keydown', onKeyDown, true);

  return {
    release: () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (trigger?.isConnected) {
        try {
          trigger.focus();
        } catch {
          // ignore
        }
      }
    },
  };
}

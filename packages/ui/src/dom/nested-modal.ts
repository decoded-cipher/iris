/**
 * Nested overlay (modal or anchored popover) such as the Settings panel
 * and the keyboard cheatsheet. Lives inside the editor host so whatever the page
 * allows for the editor covers it too. Keeps Tab inside.
 */

import { fillIn, type Kit } from '../kit.js';
import { wrapTab } from './focusable.js';
import { ownsKey } from './key-owner.js';
import { onResize } from './on-resize.js';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlays.js';
import { POP_GAP, placeArrow } from './pop-arrow.js';
import { settledRect } from './settled-rect.js';
import { CONTROL_TEXT } from './text.js';

export interface NestedModalOptions {
  readonly kit: Kit;
  readonly host: HTMLElement;
  /** When supplied, the overlay positions as a popover next to this element instead of centred. */
  readonly anchor?: HTMLElement;
  /** Which side of the anchor to try first. Default `below`. */
  readonly placement?: 'above' | 'below';
  readonly title: string;
  readonly body: HTMLElement;
  /** CSS class added to the overlay container. */
  readonly variant?: string;
  /** Default true; the popover variant typically sets false (Esc / click-outside dismiss). */
  readonly showCloseButton?: boolean;
  readonly onClose: () => void;
}

export interface NestedModalHandle {
  readonly element: HTMLElement;
  close(): void;
}

/** Open a nested modal or anchored popover. Caller owns the body content. */
export function openNestedModal(options: NestedModalOptions): NestedModalHandle {
  const previouslyFocused =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const overlay = document.createElement('div');
  overlay.className = 'iris-nested-overlay';
  // The canvas shortcuts (Delete, arrows, Esc) stay off while it's open.
  overlay.dataset.irisOwnKeys = '';
  if (options.variant) overlay.classList.add(options.variant);

  const surface = document.createElement('div');
  surface.className = 'iris-nested-surface';
  surface.setAttribute('role', 'dialog');
  surface.setAttribute('aria-modal', 'true');
  surface.tabIndex = -1;

  const titleId = `iris-nested-title-${Math.random().toString(36).slice(2, 8)}`;
  surface.setAttribute('aria-labelledby', titleId);

  const header = document.createElement('div');
  header.className = 'iris-nested-header';

  const heading = document.createElement('h3');
  heading.id = titleId;
  heading.className = 'iris-nested-title';
  heading.textContent = options.title;
  header.appendChild(heading);

  let closeButton: HTMLButtonElement | undefined;
  if (options.showCloseButton !== false) {
    closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'iris-nested-close';
    const { close } = options.kit.text(CONTROL_TEXT);
    closeButton.setAttribute('aria-label', fillIn(close, { name: options.title }));
    closeButton.textContent = '×';
    closeButton.addEventListener('click', () => requestClose());
    header.appendChild(closeButton);
  }

  surface.appendChild(header);

  const bodyWrap = document.createElement('div');
  bodyWrap.className = 'iris-nested-body';
  bodyWrap.appendChild(options.body);
  surface.appendChild(bodyWrap);

  overlay.appendChild(surface);
  options.host.appendChild(overlay);

  let stopResizeWatch: (() => void) | undefined;
  if (options.anchor) {
    overlay.classList.add('iris-nested-overlay--popover');
    const { anchor, placement = 'below' } = options;
    stopResizeWatch = onResize(
      () => positionAnchored(overlay, surface, settledRect(anchor, options.host), placement),
      options.host,
      surface,
    );
  } else {
    overlay.classList.add('iris-nested-overlay--modal');
  }

  requestAnimationFrame(() => {
    if (!surface.contains(document.activeElement)) surface.focus({ preventScroll: true });
  });

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!isTopOverlay(overlay) || !ownsKey(overlay, event)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      requestClose();
      return;
    }
    if (event.key !== 'Tab') return;
    wrapTab(event, surface);
    // The editor's own trap would move the focus again.
    event.stopImmediatePropagation();
  };

  document.addEventListener('keydown', onKeyDown, true);
  // The page keeps the focus the press gives it.
  pushOverlay(overlay, () => leave(false));

  const onClickOutside = (event: MouseEvent): void => {
    const target = event.target as Node | null;
    if (!target) return;
    if (surface.contains(target)) return;
    leave(true);
  };
  function leave(restoreFocus: boolean): void {
    // Removing a focused field skips its `change`, which would drop a typed value.
    const active = document.activeElement;
    if (active instanceof HTMLElement && surface.contains(active)) active.blur();
    requestClose(restoreFocus);
  }
  // Listen on overlay (dimming layer) not document, so other editor clicks pass through normally.
  overlay.addEventListener('mousedown', onClickOutside);

  let closing = false;
  function requestClose(restoreFocus = true): void {
    if (closing) return;
    closing = true;
    removeOverlay(overlay);
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.removeEventListener('mousedown', onClickOutside);
    stopResizeWatch?.();
    overlay.remove();
    if (restoreFocus && previouslyFocused?.isConnected) {
      try {
        previouslyFocused.focus({ preventScroll: true });
      } catch {
        /* trigger may have been removed; ignore */
      }
    }
    options.onClose();
  }

  return {
    element: overlay,
    close: () => requestClose(),
  };
}

function positionAnchored(
  overlay: HTMLElement,
  surface: HTMLElement,
  anchorRect: DOMRect,
  placement: 'above' | 'below',
): void {
  const hostRect = overlay.parentElement?.getBoundingClientRect() ?? {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  };
  // On the preferred side when it fits, otherwise the other; centred and kept inside the editor.
  // Layout size: the opening animation scales the surface.
  const { offsetWidth: width, offsetHeight: height } = surface;
  const below = anchorRect.bottom - hostRect.top + POP_GAP;
  const above = anchorRect.top - hostRect.top - height - POP_GAP;
  const fitsBelow = below + height + 8 <= hostRect.bottom - hostRect.top;
  const top = placement === 'above' ? (above >= 8 ? above : below) : fitsBelow ? below : above;
  surface.dataset.side = top === above ? 'above' : 'below';
  const center = anchorRect.left + anchorRect.width / 2 - hostRect.left;
  const maxLeft = hostRect.right - hostRect.left - width - 8;
  const left = Math.min(center - width / 2, maxLeft);
  surface.style.position = 'absolute';
  surface.style.top = `${Math.max(8, top)}px`;
  surface.style.left = `${Math.max(8, left)}px`;
  placeArrow(surface, center);
}

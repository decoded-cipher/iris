/**
 * Nested overlay (modal or anchored popover) such as the Settings panel
 * and the keyboard cheatsheet. Lives inside the editor host so whatever the page
 * allows for the editor covers it too. Keeps Tab inside.
 */

import { wrapTab } from './focusable.js';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlays.js';
import { placeArrow } from './pop-arrow.js';

export interface NestedModalOptions {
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

/** Between a pop-up and its button; the arrow fills it. */
const GAP = 10;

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
    closeButton.setAttribute('aria-label', `Close ${options.title}`);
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

  if (options.anchor) {
    overlay.classList.add('iris-nested-overlay--popover');
    const { anchor, placement = 'below' } = options;
    const reposition = (): void => positionAnchored(overlay, surface, anchor, placement);
    reposition();
    window.addEventListener('resize', reposition);
    // The on-screen keyboard changes only this one.
    window.visualViewport?.addEventListener('resize', reposition);
    overlay.dataset.resizeListenerAttached = '1';
    overlay.addEventListener('iris-nested-cleanup', () => {
      window.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('resize', reposition);
    });
  } else {
    overlay.classList.add('iris-nested-overlay--modal');
  }

  requestAnimationFrame(() => {
    if (!surface.contains(document.activeElement)) surface.focus();
  });

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!isTopOverlay(overlay)) return;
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
  pushOverlay(overlay);

  const onClickOutside = (event: MouseEvent): void => {
    const target = event.target as Node | null;
    if (!target) return;
    if (surface.contains(target)) return;
    // Removing a focused field skips its `change`, which would drop a typed value.
    const active = document.activeElement;
    if (active instanceof HTMLElement && surface.contains(active)) active.blur();
    requestClose();
  };
  // Listen on overlay (dimming layer) not document, so other editor clicks pass through normally.
  overlay.addEventListener('mousedown', onClickOutside);

  let closing = false;
  function requestClose(): void {
    if (closing) return;
    closing = true;
    removeOverlay(overlay);
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.removeEventListener('mousedown', onClickOutside);
    overlay.dispatchEvent(new Event('iris-nested-cleanup'));
    overlay.remove();
    if (previouslyFocused?.isConnected) {
      try {
        previouslyFocused.focus();
      } catch {
        /* trigger may have been removed; ignore */
      }
    }
    options.onClose();
  }

  return {
    element: overlay,
    close: requestClose,
  };
}

function positionAnchored(
  overlay: HTMLElement,
  surface: HTMLElement,
  anchor: HTMLElement,
  placement: 'above' | 'below',
): void {
  const anchorRect = anchor.getBoundingClientRect();
  const hostRect = overlay.parentElement?.getBoundingClientRect() ?? {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  };
  // On the preferred side when it fits, otherwise the other; centred and kept inside the editor.
  // Layout size: the opening animation scales the surface.
  const { offsetWidth: width, offsetHeight: height } = surface;
  const below = anchorRect.bottom - hostRect.top + GAP;
  const above = anchorRect.top - hostRect.top - height - GAP;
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

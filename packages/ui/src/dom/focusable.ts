const SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
  '[contenteditable="true"]',
].join(', ');

/** What Tab stops at inside `host`, in order. */
export function focusableIn(host: HTMLElement): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(SELECTOR)).filter(
    (element) =>
      element.tabIndex >= 0 && !element.closest('[inert]') && (element.checkVisibility?.() ?? true),
  );
}

/** Keep Tab inside `host`: from the last control to the first, and back with Shift. */
export function wrapTab(event: KeyboardEvent, host: HTMLElement): void {
  if (event.key !== 'Tab') return;
  const focusable = focusableIn(host);
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  const leaving = active === (event.shiftKey ? first : last);
  // The dialog itself holds focus at first; going back from it must not leave either.
  if (!leaving && active !== host && host.contains(active)) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

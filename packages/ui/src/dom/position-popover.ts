import { type NestedModalHandle, openNestedModal } from './nested-modal.js';

export interface PositionPopover {
  /** `focusField` puts the keyboard straight into the first number. */
  open(anchor: HTMLElement, focusField?: boolean): void;
  close(): void;
}

/** "Position and size": exact numbers for whatever is selected. */
export function buildPositionPopover(fields: HTMLElement): PositionPopover {
  let handle: NestedModalHandle | undefined;
  return {
    open(anchor, focusField = false) {
      if (handle) return;
      handle = openNestedModal({
        host: anchor.closest<HTMLElement>('.iris-editor') ?? document.body,
        anchor,
        placement: 'above',
        title: 'Position and size',
        body: fields,
        variant: 'iris-position-popover',
        onClose: () => {
          handle = undefined;
        },
      });
      if (!focusField) return;
      const first = fields.querySelector('input');
      first?.focus({ preventScroll: true });
      first?.select();
    },
    close: () => handle?.close(),
  };
}

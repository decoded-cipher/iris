/** A button that opens a list, in the look of the page. */

export interface Choice {
  readonly button: HTMLButtonElement;
  set(value: string): void;
}

const GAP = 4;

export function buildChoice(
  label: string,
  items: Readonly<Record<string, string>>,
  onChoose: (value: string) => void,
): Choice {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'live-choice';
  button.setAttribute('aria-haspopup', 'listbox');
  const list = document.createElement('div');
  list.className = 'live-list';
  list.popover = 'auto';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  button.popoverTargetElement = list;

  const rows = Object.entries(items).map(([value, name]) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.value = value;
    row.textContent = name;
    row.setAttribute('role', 'option');
    row.addEventListener('click', () => {
      list.hidePopover();
      button.focus();
      onChoose(value);
    });
    return row;
  });
  list.append(...rows);

  list.addEventListener('toggle', (event) => {
    const isOpen = event.newState === 'open';
    button.setAttribute('aria-expanded', String(isOpen));
    if (!isOpen) return;
    // Large screens zoom the page, and a rectangle is measured after that.
    const zoom = button.currentCSSZoom ?? 1;
    const place = button.getBoundingClientRect();
    const isBelow = place.bottom + list.getBoundingClientRect().height + GAP < innerHeight;
    list.style.left = `${place.left / zoom}px`;
    list.style.minWidth = `${place.width / zoom}px`;
    list.style.top = isBelow ? `${place.bottom / zoom + GAP}px` : 'auto';
    list.style.bottom = isBelow ? 'auto' : `${(innerHeight - place.top) / zoom + GAP}px`;
    rows.find((row) => row.getAttribute('aria-selected') === 'true')?.focus();
  });
  list.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const now = rows.indexOf(document.activeElement as HTMLButtonElement);
    rows[(now + step + rows.length) % rows.length]?.focus();
  });
  button.after(list);

  return {
    button,
    set(value) {
      button.textContent = items[value] ?? '';
      button.setAttribute('aria-label', `${label}: ${button.textContent}`);
      for (const row of rows) row.setAttribute('aria-selected', String(row.value === value));
      // It opens from the button wherever that has been put.
      if (list.parentElement !== button.parentElement) button.after(list);
    },
  };
}

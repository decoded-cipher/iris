/** A card that opens and closes. A link to its id opens it, as the id is on what is inside. */
export function fold(card: {
  readonly id: string;
  readonly summary: string;
  readonly text: string;
  readonly isOpen?: boolean;
  readonly className?: string;
}): string {
  const { id, summary, text, isOpen = false, className = '' } = card;
  return `<details class="${`fold ${className}`.trim()}"${isOpen ? ' open' : ''}>
    <summary>
      ${summary}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </summary>
    <div id="${id}">${text}</div>
  </details>`;
}

/** Fill a button with an icon and a word beside it. */
export function setIconText(button: HTMLElement, icon: string, text: string): void {
  button.innerHTML = icon;
  const label = document.createElement('span');
  label.textContent = text;
  button.append(label);
}

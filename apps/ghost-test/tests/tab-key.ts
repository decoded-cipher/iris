/** Safari's Tab passes over buttons, unless a setting of its own is on or Option is held. */
export const tabKey = (browserName: string): string =>
  browserName === 'webkit' ? 'Alt+Tab' : 'Tab';

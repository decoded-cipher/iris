import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForKeys, ownsKey, pauseKeys, registerEditor } from './key-owner.js';

function add(markup: string): HTMLElement {
  document.body.insertAdjacentHTML('beforeend', markup);
  return document.body.lastElementChild as HTMLElement;
}

describe('listenForKeys', () => {
  it('hears a key that the page stops on `window`, until it is told to stop', () => {
    const stopThere = (event: Event): void => event.stopPropagation();
    const press = (): void => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    };
    const heard = vi.fn();
    window.addEventListener('keydown', stopThere, true);
    const stop = listenForKeys(heard);
    press();
    expect(heard).toHaveBeenCalledOnce();
    stop();
    press();
    expect(heard).toHaveBeenCalledOnce();
    window.removeEventListener('keydown', stopThere, true);
  });

  it('leaves the keys to a word that is still being put together', () => {
    const heard = vi.fn();
    const stop = listenForKeys(heard);
    const press = (more: KeyboardEventInit): void => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', ...more }));
    };
    press({ isComposing: true });
    press({ keyCode: 229 });
    expect(heard).not.toHaveBeenCalled();
    press({});
    expect(heard).toHaveBeenCalledOnce();
    stop();
  });
});

describe('ownsKey', () => {
  let first: HTMLElement;
  let second: HTMLElement;
  let field: HTMLElement;
  let stops: Array<() => void>;

  /** The editors a key pressed at `target` reaches. */
  function ownersOf(target: HTMLElement): string[] {
    let owners: string[] = [];
    const read = (event: KeyboardEvent): void => {
      owners = [first, second].filter((editor) => ownsKey(editor, event)).map(({ id }) => id);
    };
    document.addEventListener('keydown', read, true);
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true }));
    document.removeEventListener('keydown', read, true);
    return owners;
  }
  const press = (target: Element | null): void => {
    target?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  };

  beforeEach(() => {
    first = add('<div id="first"><button></button></div>');
    second = add('<div id="second"><button></button></div>');
    field = add('<input />');
    stops = [registerEditor(first, false), registerEditor(second, false)];
  });
  it('leaves every key to the page while it asks something', () => {
    const over = add('<div id="over"></div>');
    stops.push(registerEditor(over, true));
    const resume = pauseKeys(over);
    expect(ownsKey(over, new KeyboardEvent('keydown'))).toBe(false);
    press(first);
    expect(ownersOf(document.body)).toEqual([]);
    resume();
    expect(ownsKey(over, new KeyboardEvent('keydown'))).toBe(true);
  });

  afterEach(() => {
    for (const stop of stops) stop();
    document.body.replaceChildren();
  });

  it('gives a key to the editor it was pressed in', () => {
    expect(ownersOf(first.querySelector('button') as HTMLElement)).toEqual(['first']);
    expect(ownersOf(second.querySelector('button') as HTMLElement)).toEqual(['second']);
    expect(ownersOf(field)).toEqual([]);
  });

  it('gives a key pressed on the page to the editor in use, if any', () => {
    expect(ownersOf(document.body)).toEqual([]);
    press(second.querySelector('button'));
    expect(ownersOf(document.body)).toEqual(['second']);
    press(field);
    expect(ownersOf(document.body)).toEqual([]);
    first.querySelector('button')?.focus();
    expect(ownersOf(document.body)).toEqual(['first']);
    field.focus();
    expect(ownersOf(document.body)).toEqual([]);
  });

  it('gives every key to a full-screen editor while it is open', () => {
    stops.push(registerEditor(add('<div id="page"></div>'), true));
    expect(ownersOf(first.querySelector('button') as HTMLElement)).toEqual([]);
    stops.pop()?.();
    expect(ownersOf(first.querySelector('button') as HTMLElement)).toEqual(['first']);
  });
});

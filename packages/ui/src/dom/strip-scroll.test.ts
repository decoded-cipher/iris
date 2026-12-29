/* @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachStripScroll } from './strip-scroll.js';

/** jsdom lays nothing out, so the strip gets its sizes and its limits here. */
function addStrip(): { strip: HTMLElement; button: HTMLButtonElement; onClick: () => void } {
  const strip = document.createElement('div');
  strip.className = 'iris-strip';
  strip.style.overflow = 'auto hidden';
  let position = 0;
  Object.defineProperties(strip, {
    scrollWidth: { value: 500 },
    clientWidth: { value: 300 },
    scrollLeft: {
      get: () => position,
      set: (next: number) => {
        position = Math.max(0, Math.min(200, next));
      },
    },
    setPointerCapture: { value: () => {}, configurable: true },
  });
  const button = document.createElement('button');
  const onClick = vi.fn();
  button.addEventListener('click', onClick);
  strip.append(button);
  document.body.append(strip);
  return { strip, button, onClick };
}

function point(target: Element, type: string, clientX: number, pointerType = 'mouse'): void {
  const event = new MouseEvent(type, { bubbles: true, clientX, buttons: 1 });
  target.dispatchEvent(Object.assign(event, { pointerType, pointerId: 1 }));
}
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('attachStripScroll', () => {
  let detach: () => void;
  beforeEach(() => {
    detach = attachStripScroll(document.body);
  });
  afterEach(() => {
    detach();
    document.body.replaceChildren();
  });

  it('drops the click some browsers send to the button after a drag, and only that one', async () => {
    const { strip, button, onClick } = addStrip();
    point(button, 'pointerdown', 100);
    point(button, 'pointermove', 90);
    point(button, 'pointermove', 40);
    point(button, 'pointerup', 40);
    button.click();
    expect(strip.scrollLeft).toBe(50);
    expect(onClick).not.toHaveBeenCalled();
    button.click();
    expect(onClick).toHaveBeenCalledOnce();

    // No click comes when the press is let go elsewhere.
    point(button, 'pointerdown', 100);
    point(button, 'pointermove', 90);
    point(button, 'pointerup', 90);
    await later();
    button.click();
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('gives when dragged past its end, follows at once on the way back, and closes up', async () => {
    const { strip, button } = addStrip();
    const gap = (): number => Number.parseFloat(strip.style.paddingRight) || 0;
    point(button, 'pointerdown', 600);
    point(button, 'pointermove', 590);
    point(button, 'pointermove', 100);
    expect(strip.scrollLeft).toBe(200);
    const widest = gap();
    expect(widest).toBeGreaterThan(20);
    point(button, 'pointermove', 130);
    expect(gap()).toBeLessThan(widest);
    expect(gap()).toBeGreaterThan(0);
    point(button, 'pointerup', 130);
    await vi.waitFor(() => expect(gap()).toBe(0));
    expect(strip.scrollLeft).toBe(200);
  });

  it('glides to where the wheel sends it, and keeps the page still at its end', async () => {
    const { strip, button } = addStrip();
    const turn = (deltaY: number): WheelEvent => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY });
      button.dispatchEvent(event);
      return event;
    };
    turn(20);
    expect(strip.scrollLeft).toBe(0);
    await vi.waitFor(() => expect(strip.scrollLeft).toBe(50));
    turn(500);
    await vi.waitFor(() => expect(strip.scrollLeft).toBe(200));
    expect(turn(20).defaultPrevented).toBe(true);
  });

  it('lets go of a strip that was taken away after the press', () => {
    const { strip, button } = addStrip();
    const capture = vi.fn();
    Object.defineProperty(strip, 'setPointerCapture', { value: capture });
    point(button, 'pointerdown', 100);
    strip.remove();
    point(document.body, 'pointermove', 40);
    expect(capture).not.toHaveBeenCalled();
    expect(strip.scrollLeft).toBe(0);
  });

  it('leaves fingers to the browser', () => {
    const { strip, button } = addStrip();
    point(button, 'pointerdown', 100, 'touch');
    point(button, 'pointermove', 40, 'touch');
    expect(strip.scrollLeft).toBe(0);
  });
});

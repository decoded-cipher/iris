import { shownScale } from './layout-box.js';
import { reducedMotion, scrollAxis } from './reveal.js';
import { type Stretch, stretchFor, stretchOf } from './strip-ends.js';

const STRIPS = '.iris-strip, .iris-util-nav';

/** How far a press moves before it is a drag instead of a click. */
const DRAG_START_PX = 5;
/** Let go this long after the last move and the strip stays where it is. */
const REST_MS = 60;
/** How long a glide takes to die down. */
const GLIDE_MS = 325;
const WHEEL_LINE_PX = 16;
/** The strips are short, so a small turn of the wheel goes a long way, and comes to rest softly. */
const WHEEL_REACH = 2.5;
const WHEEL_EASE_MS = 78;
/** Pulled further than this past its end, a strip follows at once on the way back. */
const PULL_LIMIT_PX = 150;

interface Drag {
  readonly strip: HTMLElement;
  readonly isSideways: boolean;
  readonly focused: Element | null;
  isMoving: boolean;
  /** One of the strip's pixels, on the page. */
  readonly scale: number;
  /** Where the pointer was last, when, and how fast it went, in the strip's pixels per millisecond. */
  at: number;
  time: number;
  speed: number;
  /** Kept apart from the strip's own position, which the browser may round. Can be past an end. */
  position: number;
  /** How far the strip can scroll. */
  readonly room: number;
  stretch: Stretch | undefined;
}

interface Roll {
  readonly strip: HTMLElement;
  readonly isSideways: boolean;
  position: number;
  goal: number;
}

/**
 * Let a mouse scroll the strips inside `editor` the way a finger can: by dragging them, also
 * from a button, with a glide at the end and some give past it. The wheel moves them softly,
 * the sideways ones too.
 */
export function attachStripScroll(editor: HTMLElement): () => void {
  let drag: Drag | undefined;
  let glideFrame = 0;
  let rollFrame = 0;
  let roll: Roll | undefined;
  let springFrame = 0;
  let endSpring: (() => void) | undefined;
  let skipsClick = false;

  const stripAt = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>(STRIPS) : null;

  const positionOf = ({ strip, isSideways }: Pick<Drag, 'strip' | 'isSideways'>): number =>
    isSideways ? strip.scrollLeft : strip.scrollTop;

  function place({ strip, isSideways }: Pick<Drag, 'strip' | 'isSideways'>, at: number): void {
    if (isSideways) strip.scrollLeft = at;
    else strip.scrollTop = at;
  }

  const roomOf = (strip: HTMLElement, isSideways: boolean): number =>
    isSideways ? strip.scrollWidth - strip.clientWidth : strip.scrollHeight - strip.clientHeight;

  /** Pixels past the start when negative, past the end when positive. */
  const past = ({ position, room }: Drag): number =>
    position < 0 ? position : Math.max(0, position - room);

  function pullBy(pulled: Drag, distance: number): void {
    const { strip, isSideways, room } = pulled;
    pulled.position = Math.max(
      -PULL_LIMIT_PX,
      Math.min(room + PULL_LIMIT_PX, pulled.position + distance),
    );
    const over = past(pulled);
    place(pulled, pulled.position - over);
    if (over === 0 && !pulled.stretch) return;
    pulled.stretch ??= stretchOf(strip, isSideways);
    pulled.stretch.show(stretchFor(over));
  }

  /** Let a strip that was pulled past its end go back. */
  function spring(stretch: Stretch, from: number): void {
    endSpring = () => {
      cancelAnimationFrame(springFrame);
      stretch.show(0);
      endSpring = undefined;
    };
    if (reducedMotion(editor)) {
      endSpring();
      return;
    }
    let amount = from;
    let last: number | undefined;
    const step = (now: number): void => {
      amount *= Math.exp(-(now - (last ?? now)) / WHEEL_EASE_MS);
      last = now;
      if (Math.abs(amount) < 0.5) {
        endSpring?.();
        return;
      }
      stretch.show(amount);
      springFrame = requestAnimationFrame(step);
    };
    springFrame = requestAnimationFrame(step);
  }

  const stopGlide = (): void => cancelAnimationFrame(glideFrame);

  function stopRoll(): void {
    cancelAnimationFrame(rollFrame);
    roll = undefined;
  }

  function stopAll(): void {
    stopGlide();
    stopRoll();
    endSpring?.();
  }

  function rollBy(strip: HTMLElement, isSideways: boolean, distance: number): void {
    const room = roomOf(strip, isSideways);
    if (roll?.strip !== strip) {
      stopRoll();
      const position = positionOf({ strip, isSideways });
      roll = { strip, isSideways, position, goal: position };
      rollFrame = requestAnimationFrame(startRoll);
    }
    roll.goal = Math.max(0, Math.min(room, roll.goal + distance));
    if (!reducedMotion(editor)) return;
    place(roll, roll.goal);
    stopRoll();
  }

  function startRoll(last: number): void {
    const step = (now: number): void => {
      if (!roll) return;
      const left = (roll.goal - roll.position) * Math.exp(-(now - last) / WHEEL_EASE_MS);
      last = now;
      roll.position = Math.abs(left) < 0.5 ? roll.goal : roll.goal - left;
      place(roll, roll.position);
      if (roll.position === roll.goal) stopRoll();
      else rollFrame = requestAnimationFrame(step);
    };
    rollFrame = requestAnimationFrame(step);
  }

  function glide(thrown: Drag): void {
    let last: number | undefined;
    const step = (now: number): void => {
      const passed = now - (last ?? now);
      last = now;
      thrown.position = Math.max(0, Math.min(thrown.room, thrown.position + thrown.speed * passed));
      place(thrown, thrown.position);
      thrown.speed *= Math.exp(-passed / GLIDE_MS);
      if (Math.abs(thrown.speed) > 0.02) glideFrame = requestAnimationFrame(step);
    };
    glideFrame = requestAnimationFrame(step);
  }

  const onPointerDown = (event: PointerEvent): void => {
    stopAll();
    skipsClick = false;
    drag = undefined;
    // Fingers and pens scroll by themselves.
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const strip = stripAt(event.target);
    if (!strip) return;
    const isSideways = scrollAxis(strip) === 'x';
    const room = roomOf(strip, isSideways);
    if (room < 1) return;
    drag = {
      strip,
      isSideways,
      focused: document.activeElement,
      isMoving: false,
      scale: shownScale(strip)[isSideways ? 'x' : 'y'],
      at: isSideways ? event.clientX : event.clientY,
      time: event.timeStamp,
      speed: 0,
      position: 0,
      room,
      stretch: undefined,
    };
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!drag || event.pointerType !== 'mouse') return;
    // Let go outside the editor before it became a drag, or the strip is gone since the press.
    if ((event.buttons & 1) === 0 || !drag.strip.isConnected) {
      drag = undefined;
      return;
    }
    const at = drag.isSideways ? event.clientX : event.clientY;
    if (!drag.isMoving) {
      if (Math.abs(at - drag.at) < DRAG_START_PX) return;
      start(drag, event);
    }
    const moved = (drag.at - at) / drag.scale;
    const passed = Math.max(1, event.timeStamp - drag.time);
    drag.speed = drag.speed * 0.4 + (moved / passed) * 0.6;
    drag.at = at;
    drag.time = event.timeStamp;
    pullBy(drag, moved);
  };

  function start(started: Drag, event: PointerEvent): void {
    started.isMoving = true;
    // From here on, so the strip doesn't jump. It may have scrolled since the press.
    started.at = started.isSideways ? event.clientX : event.clientY;
    started.position = positionOf(started);
    started.time = event.timeStamp;
    started.strip.dataset.dragging = '';
    started.strip.setPointerCapture(event.pointerId);
    // The press moved the focus. Scrolling shouldn't: a text may be being written.
    if (started.focused instanceof HTMLElement) started.focused.focus({ preventScroll: true });
  }

  const onPointerEnd = (event: PointerEvent): void => {
    const ended = drag;
    drag = undefined;
    if (!ended?.isMoving) return;
    delete ended.strip.dataset.dragging;
    skipsClick = true;
    // A press let go elsewhere is followed by no click at all.
    setTimeout(() => {
      skipsClick = false;
    });
    const over = past(ended);
    if (over !== 0 && ended.stretch) {
      spring(ended.stretch, stretchFor(over));
      return;
    }
    const isThrown = event.type === 'pointerup' && event.timeStamp - ended.time < REST_MS;
    if (isThrown && !reducedMotion(editor)) glide(ended);
  };

  /** Safari would drag the color of a color field away. */
  const onDragStart = (event: DragEvent): void => {
    if (drag) event.preventDefault();
  };

  const onClick = (event: MouseEvent): void => {
    if (!skipsClick) return;
    skipsClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const onWheel = (event: WheelEvent): void => {
    stopGlide();
    // With Ctrl it is a pinch.
    if (event.ctrlKey) return;
    const strip = stripAt(event.target);
    if (!strip) return;
    const isSideways = scrollAxis(strip) === 'x';
    const isAcross = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if ((isAcross && !isSideways) || roomOf(strip, isSideways) < 1) return;
    // Also at the strip's end, where the page would start to move instead.
    event.preventDefault();
    const page = isSideways ? strip.clientWidth : strip.clientHeight;
    const pixels = [1, WHEEL_LINE_PX, page][event.deltaMode] ?? 1;
    const turned = isAcross ? event.deltaX : event.deltaY;
    rollBy(strip, isSideways, turned * pixels * WHEEL_REACH);
  };

  editor.addEventListener('pointerdown', onPointerDown, true);
  editor.addEventListener('pointermove', onPointerMove);
  editor.addEventListener('pointerup', onPointerEnd);
  editor.addEventListener('pointercancel', onPointerEnd);
  editor.addEventListener('dragstart', onDragStart);
  editor.addEventListener('click', onClick, true);
  editor.addEventListener('keydown', stopAll, true);
  // Early, because the emoji picker keeps the wheel to itself.
  editor.addEventListener('wheel', onWheel, { passive: false, capture: true });
  return () => {
    stopAll();
    editor.removeEventListener('pointerdown', onPointerDown, true);
    editor.removeEventListener('pointermove', onPointerMove);
    editor.removeEventListener('pointerup', onPointerEnd);
    editor.removeEventListener('pointercancel', onPointerEnd);
    editor.removeEventListener('dragstart', onDragStart);
    editor.removeEventListener('click', onClick, true);
    editor.removeEventListener('keydown', stopAll, true);
    editor.removeEventListener('wheel', onWheel, true);
  };
}

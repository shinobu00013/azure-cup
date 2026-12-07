// Keyboard, mouse and touch controls for Azure Cup.
//
// The game loop asks for one control sample per simulation step, so this
// module hands out a fresh plain object shaped exactly like the one the
// world step consumes: { mx, my, sprint, shoot, pass, switch, tackle }.
// Movement keys are held state; shooting, passing and switching are edges
// (a click queues one pass, a key press queues one switch), so holding a
// key never repeats an action the world should only do once.

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** @param {HTMLCanvasElement} canvas @param {() => { scale: number, ox: number, oy: number }} getView */
export function createInput(canvas, getView) {
  const held = new Set(); // codes currently down (movement + sprint + shoot)
  const edges = new Set(); // codes pressed since last consume()
  let queuedPass = null; // { x, y } in world coordinates, fired once
  let clicked = false; // a mouse/touch press since last consumeClick()
  let moveTarget = null; // { x, y } world point the player walks toward (touch drag)

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const view = getView();
    return {
      x: (clientX - rect.left - view.ox) / view.scale,
      y: (clientY - rect.top - view.oy) / view.scale,
    };
  }

  function onKeyDown(event) {
    if (event.code === 'Tab') event.preventDefault();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    edges.add(event.code);
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onBlur() {
    held.clear();
  }

  function onPointerDown(event) {
    const point = toWorld(event.clientX, event.clientY);
    queuedPass = point;
    clicked = true;
    moveTarget = null;
  }

  let touchStart = null;
  function onTouchStart(event) {
    event.preventDefault();
    const t = event.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY, at: performance.now() };
    clicked = true;
  }
  function onTouchMove(event) {
    event.preventDefault();
    const t = event.changedTouches[0];
    moveTarget = toWorld(t.clientX, t.clientY);
  }
  function onTouchEnd(event) {
    event.preventDefault();
    const t = event.changedTouches[0];
    if (touchStart) {
      const moved = Math.hypot(t.clientX - touchStart.x, t.clientY - touchStart.y);
      const heldMs = performance.now() - touchStart.at;
      if (moved < 12 && heldMs < 300) queuedPass = toWorld(t.clientX, t.clientY);
    }
    touchStart = null;
    moveTarget = null;
  }

  /** The per-step sample the world consumes. Safe to call once per step. */
  function poll() {
    let mx = 0;
    let my = 0;
    for (const code of held) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        mx += dir[0];
        my += dir[1];
      }
    }
    if (moveTarget !== null) {
      // Touch drag steering overrides the keys while a finger is down.
      mx = 0;
      my = 0;
    } else if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    }
    const pass = queuedPass;
    queuedPass = null;
    const swap = edges.has('KeyQ') || edges.has('Tab');
    edges.delete('KeyQ');
    edges.delete('Tab');
    return {
      mx,
      my,
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      shoot: held.has('Space'),
      pass,
      switch: swap,
      tackle: false,
    };
  }

  /** True once per physical press of `code` (Enter, KeyP, KeyM, KeyF, KeyR). */
  function consume(code) {
    if (!edges.has(code)) return false;
    edges.delete(code);
    return true;
  }

  /** True once per mouse/touch press on the canvas. */
  function consumeClick() {
    if (!clicked) return false;
    clicked = false;
    return true;
  }

  function clearPass() {
    queuedPass = null;
  }

  function attach() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('mousedown', onPointerDown);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
  }

  function detach() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousedown', onPointerDown);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
  }

  return { poll, consume, consumeClick, clearPass, attach, detach };
}

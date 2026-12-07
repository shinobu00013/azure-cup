// Keyboard + mouse, read fresh every frame. One-shot actions (shoot, pass, tackle,
// switch) are taken once by the loop and cleared, so holding a key never repeats them.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_REDUCE_FLASH = 8;
export const ACTION_REDUCE_SHAKE = 16;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let passTarget = null;
  let mouse = { x: FIELD.width / 2, y: FIELD.height / 2 };

  function logicalPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === 'Enter' || event.key === ' ') actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key === 'm' || event.key === 'M') actions |= ACTION_MUTE;
    // Accessibility toggles: F reduces flashing, R reduces screen shake.
    if (event.key === 'f' || event.key === 'F') actions |= ACTION_REDUCE_FLASH;
    if (event.key === 'r' || event.key === 'R') actions |= ACTION_REDUCE_SHAKE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  canvas.addEventListener('mousemove', (event) => {
    mouse = logicalPos(event);
  });
  canvas.addEventListener('mousedown', (event) => {
    mouse = logicalPos(event);
    passTarget = { x: mouse.x, y: mouse.y };
  });
  window.addEventListener('blur', () => keys.clear());

  function direction() {
    let mx = 0;
    let my = 0;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    if (mx !== 0 && my !== 0) {
      mx *= Math.SQRT1_2;
      my *= Math.SQRT1_2;
    }
    return { mx, my };
  }

  return {
    /** The pointer in logical pitch coordinates, live from the last mouse event. */
    get mouse() {
      return mouse;
    },
    /** One frame of movement + one-shot actions; clears the one-shots. */
    frame() {
      const { mx, my } = direction();
      const out = {
        mx,
        my,
        sprint: keys.has('shift'),
        shoot: keys.has(' '),
        pass: passTarget,
        switch: keys.has('q') || keys.has('tab'),
        mouse,
      };
      if (keys.has(' ')) keys.delete(' ');
      if (keys.has('q')) keys.delete('q');
      if (keys.has('tab')) keys.delete('tab');
      passTarget = null;
      return out;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

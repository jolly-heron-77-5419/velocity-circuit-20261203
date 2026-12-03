// Keyboard and pointer input. Held keys give throttle, brake and steering; one-shot
// presses (start, restart, pause) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const STEER_LEFT = new Set(['ArrowLeft', 'KeyA']);
const STEER_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (STEER_LEFT.has(event.code)) left = true;
    else if (STEER_RIGHT.has(event.code)) right = true;
    else if (THROTTLE.has(event.code)) up = true;
    else if (BRAKE.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (STEER_LEFT.has(event.code)) left = false;
    else if (STEER_RIGHT.has(event.code)) right = false;
    else if (THROTTLE.has(event.code)) up = false;
    else if (BRAKE.has(event.code)) down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
  });
  // Click / tap: confirm on menus, and hold to accelerate while racing.
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
    up = true;
  });
  target.addEventListener('pointerup', () => {
    up = false;
  });
  target.addEventListener('pointerleave', () => {
    up = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    steer() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    throttle() {
      return up;
    },
    brake() {
      return down;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

/**
 * Touch steering: dragging left or right of the car's centre steers, so the game
 * is playable with a mouse held down as well as with the keyboard.
 */
export function createPointerSteer(target, readCarX) {
  let steer = 0;
  target.addEventListener('pointermove', (event) => {
    if (event.buttons === 0) return;
    const rect = target.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    steer = x < readCarX() - 30 ? -1 : x > readCarX() + 30 ? 1 : 0;
  });
  target.addEventListener('pointerup', () => {
    steer = 0;
  });
  return {
    steer() {
      return steer;
    },
  };
}

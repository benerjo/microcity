/**
 * Keyboard state by physical key (KeyboardEvent.code), so the WASD bindings are
 * ZQSD on AZERTY automatically. Keys typed into form fields are ignored.
 */

/** Action -> physical keys. */
export const BINDINGS = {
  accelerate: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  handbrake: ['Space'],
  freeCamera: ['KeyC'],
  zoomIn: ['Equal', 'NumpadAdd'],
  zoomOut: ['Minus', 'Digit6', 'NumpadSubtract'],
  fast: ['ShiftLeft', 'ShiftRight'],
  mute: ['KeyN'],
  enter: ['Enter', 'NumpadEnter'],
  restart: ['KeyR'],
  leave: ['Backspace'],
  traffic: ['KeyT'],
  pause: ['Escape', 'KeyP'],
};

/** Keys whose default browser behavior (scrolling) is blocked while playing. */
const BLOCKED_DEFAULTS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

const isFormField = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

/**
 * @param {EventTarget} [target]
 * @param {Record<string, string[]>} [bindings]
 */
export function createInput(target = window, bindings = BINDINGS) {
  const down = new Set();
  const pressed = new Set();

  function onDown(e) {
    if (isFormField(e.target)) return;
    if (BLOCKED_DEFAULTS.has(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  }
  function onUp(e) {
    down.delete(e.code);
  }
  function onBlur() {
    down.clear();
  }

  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  const keysOf = (action) => {
    const keys = bindings[action];
    if (!keys) throw new Error(`Unknown input action "${action}"`);
    return keys;
  };

  return {
    /** @param {string} code */
    isDown: (code) => down.has(code),
    /** True while any key bound to the action is held. @param {string} action */
    action: (action) => keysOf(action).some((c) => down.has(c)),
    /** True once after a key bound to the action went down; cleared by endStep(). @param {string} action */
    actionPressed: (action) => keysOf(action).some((c) => pressed.has(c)),
    /** Call after each simulation step. */
    endStep: () => pressed.clear(),
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}

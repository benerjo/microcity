/**
 * Keyboard state by physical key (KeyboardEvent.code), so WASD bindings are
 * ZQSD on AZERTY automatically. Keys typed into form fields are ignored.
 * Action bindings come in M2.
 */

/** Keys whose default browser behavior (scrolling) is blocked while playing. */
const BLOCKED_DEFAULTS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

const isFormField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

export function createInput(target = window) {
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

  return {
    /** @param {string} code */
    isDown: (code) => down.has(code),
    /** @param {string[]} codes */
    anyDown: (codes) => codes.some((c) => down.has(c)),
    /** True once after the key went down; cleared by endStep(). @param {string} code */
    wasPressed: (code) => pressed.has(code),
    /** Call after each simulation step. */
    endStep: () => pressed.clear(),
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}

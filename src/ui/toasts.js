/**
 * Small notices under the minimap ("Traffic off", "Arrived", "+$1,200"): they slide in,
 * stay a moment and go, out of the way of the race (the centre banner is kept for the
 * countdown, GO, missed checkpoints and being busted). At most `max` at once, the
 * oldest dropped first; the same text again only restarts its timer.
 */

export const TOAST_CONFIG = {
  max: 3,
  seconds: 2,
};

/** @param {HTMLElement} el */
export function createToasts(el, config = TOAST_CONFIG) {
  /** @type {{ text: string, node: HTMLElement, timer: any }[]} */
  const shown = [];

  function drop(t) {
    const i = shown.indexOf(t);
    if (i >= 0) shown.splice(i, 1);
    clearTimeout(t.timer);
    t.node.remove();
  }

  return {
    /**
     * @param {string} text @param {number} [seconds]
     * @param {''|'good'|'bad'|'warn'} [cls] colour (money earned, spent, a refusal)
     */
    show(text, seconds = config.seconds, cls = '') {
      let t = shown.find((s) => s.text === text);
      if (!t) {
        const node = document.createElement('div');
        node.className = `toast${cls ? ` ${cls}` : ''}`;
        node.textContent = text;
        el.append(node);
        t = { text, node, timer: 0 };
        shown.push(t);
        if (shown.length > config.max) drop(shown[0]);
      }
      clearTimeout(t.timer);
      const tt = t;
      t.timer = setTimeout(() => drop(tt), seconds * 1000);
    },
    /** Take one notice away now (an offer accepted). @param {string} text */
    dismiss(text) {
      const t = shown.find((s) => s.text === text);
      if (t) drop(t);
    },
    clear() {
      while (shown.length) drop(shown[0]);
    },
  };
}

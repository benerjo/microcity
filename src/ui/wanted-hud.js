/**
 * Wanted stars (DOM): filled stars for the level, blinking while the police search
 * (player out of sight), hidden at zero. The DOM is touched only on change.
 */

/** @param {HTMLElement} el */
export function createWantedHud(el) {
  let shown = '';
  return {
    /**
     * @param {ReturnType<import('../gameplay/wanted.js').createWanted>} wanted
     * @param {number} now seconds
     */
    update(wanted, now) {
      const stars = wanted.stars;
      const searching = stars > 0 && wanted.unseen > 0.5;
      const dim = searching && Math.floor(now * 2) % 2 === 0;
      const key = `${stars}|${dim}`;
      if (key === shown) return;
      shown = key;
      el.hidden = stars === 0;
      let html = '';
      for (let i = 0; i < 5; i++) html += `<span class="${i < stars ? (dim ? 'on dim' : 'on') : ''}">★</span>`;
      el.innerHTML = html;
    },
  };
}

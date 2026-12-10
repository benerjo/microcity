/**
 * Wanted stars (DOM), at the top center of the screen: large stars on a dark plate with
 * a caption. While the police see the player ("WANTED") the plate's border flashes red
 * and blue; while they search ("SEARCHING", player out of sight) the stars blink. A new
 * star pops. Hidden at zero. The DOM is touched only on change.
 */

/** @param {HTMLElement} el */
export function createWantedHud(el) {
  let shown = '';
  let lastStars = 0;
  return {
    /**
     * @param {{ stars: number, unseen: number }} wanted gameplay/wanted.js state
     * @param {number} now seconds
     */
    update(wanted, now) {
      const stars = wanted.stars;
      const searching = stars > 0 && wanted.unseen > 0.5;
      const dim = searching && Math.floor(now * 2) % 2 === 0;
      const key = `${stars}|${searching}|${dim}`;
      if (key === shown) return;
      shown = key;
      el.hidden = stars === 0;
      el.classList.toggle('chase', stars > 0 && !searching);
      el.classList.toggle('search', searching);
      let html = `<div class="caption">${searching ? 'Searching' : 'Wanted'}</div><div class="stars">`;
      for (let i = 0; i < 5; i++) html += `<span class="${i < stars ? (dim ? 'on dim' : 'on') : ''}">★</span>`;
      el.innerHTML = `${html}</div>`;
      if (stars > lastStars) {
        // Restart the pop animation.
        el.classList.remove('up');
        void el.offsetWidth;
        el.classList.add('up');
      }
      lastStars = stars;
    },
  };
}

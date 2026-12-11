/**
 * Wanted level (DOM, top right next to the minimap). While the police see the player
 * ("WANTED") the plate is large, shows all five stars and its border flashes red and
 * blue; otherwise it is compact with the lit stars only. While they search (player out
 * of sight) the stars blink and the caption counts down to the escape. A thin bar
 * shows the heat towards the next star. A new star pops. Hidden at zero. The DOM is
 * touched only on change.
 */

/** @param {HTMLElement} el */
export function createWantedHud(el) {
  let shown = '';
  let lastStars = 0;
  return {
    /**
     * @param {{ stars: number, unseen: number, heat?: number, escapeIn?: number, config?: { maxStars: number } }} wanted
     *   gameplay/wanted.js state
     * @param {number} now seconds
     */
    update(wanted, now) {
      const stars = wanted.stars;
      const searching = stars > 0 && wanted.unseen > 0.5;
      const chase = stars > 0 && !searching;
      const dim = searching && Math.floor(now * 2) % 2 === 0;
      const max = wanted.config?.maxStars ?? 5;
      const heat = stars >= max ? 1 : Math.round(((wanted.heat ?? stars) - stars) * 20) / 20;
      const escape = searching ? Math.ceil(wanted.escapeIn ?? 0) : 0;
      const key = `${stars}|${searching}|${dim}|${heat}|${escape}`;
      if (key === shown) return;
      shown = key;
      el.hidden = stars === 0;
      el.classList.toggle('chase', chase);
      el.classList.toggle('search', searching);
      const caption = searching ? `Escape ${escape} s` : 'Wanted';
      let html = `<div class="caption">${caption}</div><div class="stars">`;
      for (let i = 0; i < (chase ? max : stars); i++) html += `<span class="${i < stars ? (dim ? 'on dim' : 'on') : ''}">★</span>`;
      el.innerHTML = `${html}</div><div class="heat"><i style="width:${Math.round(heat * 100)}%"></i></div>`;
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

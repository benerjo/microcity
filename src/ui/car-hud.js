/**
 * Car cluster (DOM, bottom left): the speed, big, and the damage as a bar (green, then
 * orange, then red). The DOM is touched only on change.
 */

export const CAR_HUD = {
  /** Damage bar colours change from these shares. */
  hurt: 0.35,
  wreck: 0.7,
  /** Below this share the bar is hidden: an intact car needs no gauge. */
  showFrom: 0.05,
};

/** @param {HTMLElement} el */
export function createCarHud(el) {
  el.innerHTML = '<div class="speed">0</div><div class="unit">km/h</div>'
    + '<div class="damage"><div class="label">Damage</div><div class="bar"><i></i></div></div>';
  const speed = /** @type {HTMLElement} */ (el.querySelector('.speed'));
  const damage = /** @type {HTMLElement} */ (el.querySelector('.damage'));
  const bar = /** @type {HTMLElement} */ (el.querySelector('.bar i'));
  let shownKmh = -1;
  let shownDamage = -1;
  return {
    /**
     * @param {number} kmh speed, or -1 to hide
     * @param {number} share damage 0..1
     */
    update(kmh, share) {
      if (kmh !== shownKmh) {
        shownKmh = kmh;
        el.hidden = kmh < 0;
        speed.textContent = String(Math.max(0, kmh));
      }
      const pct = Math.round(share * 100);
      if (pct !== shownDamage) {
        shownDamage = pct;
        bar.style.width = `${pct}%`;
        damage.classList.toggle('hurt', share >= CAR_HUD.hurt && share < CAR_HUD.wreck);
        damage.classList.toggle('wreck', share >= CAR_HUD.wreck);
        damage.title = `${pct}% damage`;
        damage.hidden = share < CAR_HUD.showFrom;
      }
    },
  };
}

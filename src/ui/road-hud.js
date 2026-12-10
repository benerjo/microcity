/**
 * Road line of the HUD (DOM), just above the speedometer: a speed-limit sign (dimmer
 * when the limit is the class's usual one, not tagged; red when the car is well over
 * it), the street name, and a "Wrong way" tag on a one-way street. Small on purpose: an
 * indication, not a panel. The DOM is touched only on change.
 */

export const ROAD_HUD = {
  /** The sign turns red this far over the limit (km/h). */
  overKmh: 10,
};

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** @param {HTMLElement} el */
export function createRoadHud(el) {
  let shown = '';
  return {
    /**
     * @param {{ name: string, limit: number, limitKnown: boolean, wrongWay: boolean } | null} info
     *   gameplay/road-info.js, null to hide
     * @param {number} kmh the car's speed
     */
    update(info, kmh) {
      const over = !!info && info.limit > 0 && kmh > info.limit + ROAD_HUD.overKmh;
      const key = info ? `${info.name}|${info.limit}|${info.limitKnown}|${info.wrongWay}|${over}` : '';
      if (key === shown) return;
      shown = key;
      el.hidden = !info || (!info.limit && !info.name);
      if (el.hidden) return;
      const sign = info.limit
        ? `<span class="limit${info.limitKnown ? '' : ' guess'}${over ? ' over' : ''}" title="${info.limitKnown ? 'Speed limit' : 'Usual limit (not signposted on the map)'}">${info.limit}</span>`
        : '';
      const name = info.name ? `<span class="name">${escape(info.name)}</span>` : '';
      const wrong = info.wrongWay ? '<span class="wrong">Wrong way</span>' : '';
      el.innerHTML = sign + name + wrong;
    },
  };
}

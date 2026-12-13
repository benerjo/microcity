/*
 * MicroCity: a top-down racing game on the real streets of Cyprus.
 * Copyright (C) 2026 benerjo
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
/**
 * Busted, the game side (M18): runs the arrest sequence (gameplay/arrest.js), the black
 * overlay with its card, and the tow to the nearest police station (loader.travel: the
 * station's area is loaded, the car lands on a ground road near it, facing back towards
 * where it was caught when the road is two-way). Fallbacks: the next stations, the
 * nearest garage the player owns, then the place of the arrest. Released in free
 * driving, the player is offered for a few seconds a paid tow (G) to their nearest
 * garage, when they can afford it.
 */
import { createArrest, nearestStations, towFee, ARREST_CONFIG } from '../gameplay/arrest.js';
import { formatMoney } from '../gameplay/economy.js';

/**
 * @param {{ el: HTMLElement, state: any, loader: any, careerControls: any, career: any,
 *   toast: (text: string, s?: number, cls?: string) => void, dismiss?: (text: string) => void,
 *   config?: typeof ARREST_CONFIG }} deps
 */
export function createArrestControls({ el, state, loader, careerControls, career, toast, dismiss = () => {}, config = ARREST_CONFIG }) {
  const arrest = createArrest(config);
  const text = /** @type {HTMLElement} */ (el.querySelector('p'));
  /** @type {Promise<any[]> | null} */
  let stations = null;
  let stationsOf = null;
  /** Where the player was caught (world meters). */
  const bust = { x: 0, y: 0 };
  /** Bumped by each tow: a late answer of an older one is ignored. */
  let towId = 0;
  let shownFade = -1;
  /** The tow to a garage on offer after a release: { name, lat, lon, fee, left } or null. */
  let offer = null;
  let towing = false;
  /** Stations in world meters for the maps, cached per projection. */
  let world = [];
  let worldOf = null;
  let loaded = null;

  function loadStations() {
    const source = loader.source;
    if (stationsOf !== source) {
      stationsOf = source;
      loaded = null;
      stations = Promise.resolve(source?.loadStations ? source.loadStations() : []).catch(() => [])
        .then((list) => { loaded = list; worldOf = null; return list; });
    }
    return stations;
  }

  /** The places to try, in order: stations, then the nearest owned garage. */
  async function targets() {
    const g = state.projection.toGeo(bust.x, bust.y);
    const list = nearestStations(await loadStations(), g.lat, g.lon, { maxM: config.maxStationM, count: config.tries })
      .map((s) => ({ lat: s.lat, lon: s.lon, name: s.name, roadM: config.roadM }));
    const kx = Math.cos((g.lat * Math.PI) / 180);
    const homes = careerControls.homes()
      .map((h) => ({ lat: h.lat, lon: h.lon, name: h.label, roadM: 250, d: Math.hypot((h.lon - g.lon) * kx, h.lat - g.lat) }))
      .sort((a, b) => a.d - b.d);
    if (homes.length) list.push(homes[0]);
    return list;
  }

  async function tow() {
    const id = ++towId;
    const stale = () => id !== towId || arrest.phase !== 'tow';
    let where = '';
    try {
      const list = await targets();
      text.textContent = list.length ? `Taken to ${list[0].name}` : 'Released where you were caught';
      for (const t of list) {
        if (stale()) return;
        const why = await loader.travel(t.lat, t.lon, { maxRoadM: t.roadM, groundOnly: true, face: { ...bust }, cancelled: stale, status: '' });
        if (!why) { where = t.name; break; }
      }
    } catch (err) {
      console.warn('Tow failed:', err);
    }
    if (stale()) return;
    arrest.towDone(where);
    afterTow();
  }

  /** The car is where it will be released: the police clear, the race card says where. */
  function afterTow() {
    state.life?.release(config.graceS);
    // Continue starts at the station, not at a home (the arrest is settled).
    careerControls.saveStop('here');
    const r = state.races?.active?.result;
    if (r?.busted) r.releasedAt = arrest.place;
  }

  /** Released in free driving: offer the tow to the nearest garage the player owns. */
  function offerTow() {
    offer = null;
    if (state.races?.mode === 'racing' || !state.player) return;
    const g = state.projection.toGeo(state.player.x, state.player.y);
    const kx = 111320 * Math.cos((g.lat * Math.PI) / 180);
    let best = null;
    for (const h of careerControls.homes()) {
      const d = Math.hypot((h.lon - g.lon) * kx, (h.lat - g.lat) * 111320);
      if (!best || d < best.d) best = { name: h.label, lat: h.lat, lon: h.lon, d };
    }
    if (!best || best.d < 300) return;
    const fee = towFee(best.d, config);
    if (career.money < fee) return;
    offer = { ...best, fee, left: config.towOfferS, text: `Press G: tow to ${best.name} · ${formatMoney(fee)}` };
    toast(offer.text, config.towOfferS);
  }

  async function acceptTow() {
    const o = offer;
    offer = null;
    if (!o || towing || state.life?.wanted.stars) return;
    dismiss(o.text);
    const why = career.pay(o.fee);
    if (why) { toast(why, 2, 'bad'); return; }
    towing = true;
    try {
      const fail = await loader.travel(o.lat, o.lon, { maxRoadM: 250, status: 'Towing…' });
      if (fail) {
        career.pay(-o.fee); // refunded
        toast(`No tow: ${fail}`, 3, 'bad');
      } else {
        toast(`Towed to ${o.name}`, 3, 'good');
      }
    } finally {
      towing = false;
    }
  }

  function render() {
    const fade = arrest.fade;
    if (fade === shownFade) return;
    shownFade = fade;
    el.hidden = fade <= 0;
    el.style.opacity = String(fade);
  }

  return {
    /** An arrest is under way: the HUD waits, the pause menu does not open. */
    get active() { return arrest.active; },
    /** The player's keys do nothing. */
    get locked() { return arrest.locked; },
    /** The world is not stepped (black screen, the car is being moved). */
    get frozen() { return arrest.frozen; },

    /**
     * Busted (drive-step's onBusted, after the fine): the sequence starts.
     * @param {{ fine: number, raceLost: boolean, x: number, y: number }} info
     */
    start(info) {
      bust.x = info.x;
      bust.y = info.y;
      text.textContent = '';
      arrest.start(info);
      loadStations(); // ready by the end of the fade
    },

    /** One simulation step (also while frozen). */
    update(dt) {
      const ev = arrest.step(dt);
      if (ev === 'tow') tow();
      else if (ev === 'timeout') { towId++; afterTow(); }
      else if (ev === 'released') {
        const fine = arrest.fine ? ` · fine ${formatMoney(arrest.fine)} paid` : '';
        toast(arrest.place ? `Released from ${arrest.place}${fine}` : `Released${fine}`, 4, 'warn');
        offerTow();
      }
      if (offer && (offer.left -= dt) <= 0) offer = null;
      render();
    },

    /**
     * Police stations in world meters ({ x, y, name }) for the map screen and the
     * minimap; [] until they are loaded (the first call loads them).
     */
    stations() {
      loadStations();
      if (!loaded || !state.projection) return world.length ? (world = []) : world;
      if (worldOf !== state.projection) {
        worldOf = state.projection;
        world = loaded.map((s) => ({ ...state.projection.toWorld(s[0], s[1]), name: s[2] }));
      }
      return world;
    },

    /** A tow to a garage is on offer (G). */
    get towOffered() { return !!offer; },
    /** G pressed: pay and tow the car to the offered garage. */
    acceptTow,

    /** Back to the menu: the sequence is dropped. */
    clear() {
      if (offer) dismiss(offer.text);
      offer = null;
      towId++;
      arrest.clear();
      render();
    },
  };
}

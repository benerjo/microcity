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
 * Busted: the arrest sequence and the police station the car is towed to (M18). No DOM.
 *
 * Phases (timings in ARREST_CONFIG):
 * - 'busted'  the big BUSTED banner, the car's controls locked (the world still moves);
 * - 'fadeOut' to black;
 * - 'tow'     the card "Arrested — taken to <station>" while the car is moved (the world
 *             is not stepped); ends when the tow is done and the card was shown long enough;
 * - 'fadeIn'  back from black at the station, controls still locked;
 * - ''        over: controls back, the police give a grace period (street-life release).
 * The fine, the lost race and the cleared wanted level happen at the bust (drive-step.js).
 */

export const ARREST_CONFIG = {
  bustedS: 1.2,
  fadeS: 0.5,
  /** The tow card stays at least this long (s), and the tow gives up after towTimeoutS. */
  minCardS: 1,
  towTimeoutS: 8,
  /** After the release: no heat and no bust for this long (s). */
  graceS: 10,
  /** Stations farther than this (m, straight line) are not considered. */
  maxStationM: 30000,
  /** Stations tried in turn when no road can be found at one. */
  tries: 3,
  /** The car lands on a road within this distance of the station (m). */
  roadM: 150,
  /** After a release in free driving: G tows the car to the nearest garage the player
   * owns, offered this long (s), for base + perKm, at most max ($). */
  towOfferS: 10,
  towBase: 150,
  towPerKm: 10,
  towMax: 500,
};

/**
 * Price of a tow over `meters` (straight line).
 * @param {number} meters @param {typeof ARREST_CONFIG} [config] @returns {number} dollars
 */
export function towFee(meters, config = ARREST_CONFIG) {
  return Math.min(config.towMax, Math.round(config.towBase + (config.towPerKm * meters) / 1000));
}

/** Stations of the fixtures (no stations.json): [[lat, lon, name], ...] by map key. */
export const FIXTURE_STATIONS = {
  'fixture:paris-small': [[48.8585, 2.3632, 'Commissariat du Marais']],
};

const M_PER_DEG = 111320;

/**
 * The stations nearest to a point, in a straight line, nearest first.
 * @param {[number, number, string][]} stations [[lat, lon, name], ...]
 * @param {number} lat @param {number} lon
 * @param {{ maxM?: number, count?: number }} [opts]
 * @returns {{ lat: number, lon: number, name: string, d: number }[]} d in meters
 */
export function nearestStations(stations, lat, lon, { maxM = ARREST_CONFIG.maxStationM, count = ARREST_CONFIG.tries } = {}) {
  const kx = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
  const out = [];
  for (const s of stations || []) {
    const d = Math.hypot((s[1] - lon) * kx, (s[0] - lat) * M_PER_DEG);
    if (d <= maxM) out.push({ lat: s[0], lon: s[1], name: s[2] || 'Police station', d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, count);
}

/**
 * @param {typeof ARREST_CONFIG} [config]
 */
export function createArrest(config = ARREST_CONFIG) {
  let phase = '';
  let t = 0;
  let towed = false;
  /** Where the car ended up: a station or garage name, '' when it stayed. */
  let place = '';
  let fine = 0;
  let raceLost = false;

  return {
    get phase() { return phase; },
    /** An arrest is under way. */
    get active() { return phase !== ''; },
    /** The player's controls are locked. */
    get locked() { return phase !== ''; },
    /** The world is not stepped (black screen). */
    get frozen() { return phase === 'fadeOut' || phase === 'tow'; },
    /** Black overlay opacity, 0 to 1. */
    get fade() {
      if (phase === 'fadeOut') return Math.min(1, t / config.fadeS);
      if (phase === 'tow') return 1;
      if (phase === 'fadeIn') return Math.max(0, 1 - t / config.fadeS);
      return 0;
    },
    get place() { return place; },
    get fine() { return fine; },
    get raceLost() { return raceLost; },

    /**
     * Busted: the sequence starts.
     * @param {{ fine: number, raceLost: boolean }} info
     */
    start(info) {
      phase = 'busted';
      t = 0;
      towed = false;
      place = '';
      fine = info.fine;
      raceLost = info.raceLost;
    },

    /**
     * The tow is over (the car moved, or not).
     * @param {string} where station or garage name, '' when the car stayed
     */
    towDone(where) {
      if (phase !== 'tow' || towed) return;
      towed = true;
      place = where;
    },

    /**
     * @param {number} dt
     * @returns {'' | 'tow' | 'timeout' | 'released'} 'tow': move the car now (once);
     *   'timeout': the tow took too long (the car stays); 'released': the sequence ended
     */
    step(dt) {
      if (!phase) return '';
      t += dt;
      if (phase === 'busted' && t >= config.bustedS) { phase = 'fadeOut'; t = 0; return ''; }
      if (phase === 'fadeOut' && t >= config.fadeS) { phase = 'tow'; t = 0; return 'tow'; }
      if (phase === 'tow') {
        let ev = '';
        if (!towed && t >= config.towTimeoutS) { towed = true; place = ''; ev = 'timeout'; }
        if (towed && t >= config.minCardS) { phase = 'fadeIn'; t = 0; }
        return ev;
      }
      if (phase === 'fadeIn' && t >= config.fadeS) { phase = ''; t = 0; return 'released'; }
      return '';
    },

    /** Dropped (back to the menu). */
    clear() {
      phase = '';
      t = 0;
    },
  };
}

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
 * The time of day (pure, no DOM; scenery option `dayNight`). A game clock runs while
 * driving, a whole day in `dayLengthS` real seconds; it sets how dark the world is (0 =
 * broad day, `maxDarkness` = deep night, with dusk and dawn in between) and when the
 * street lamps, headlights and windows are on. Drawn by render/night-render.js.
 */

export const DAY_CONFIG = {
  /** Real seconds for 24 game hours (1 game hour a minute). */
  dayLengthS: 24 * 60,
  /** The clock when a game starts (hours). */
  startHour: 10,
  /** Sunset and sunrise (hours, Cyprus averages) and how long the twilight lasts. */
  sunset: 18.5,
  sunrise: 6.25,
  twilightH: 1.25,
  maxDarkness: 0.66,
  /** Lights come on at this darkness. */
  lightsAt: 0.12,
};

/** Wrap an hour to [0, 24). */
export const wrapHour = (h) => ((h % 24) + 24) % 24;

/**
 * Darkness at an hour: 0 by day, `maxDarkness` by night, smooth through dusk and dawn.
 * @param {number} hour @param {typeof DAY_CONFIG} [config] @returns {number}
 */
export function darknessAt(hour, config = DAY_CONFIG) {
  const h = wrapHour(hour);
  const T = config.twilightH;
  let t; // 0 = day, 1 = night
  if (h >= config.sunset && h < config.sunset + T) t = (h - config.sunset) / T;
  else if (h >= config.sunrise - T && h < config.sunrise) t = 1 - (h - (config.sunrise - T)) / T;
  else t = h >= config.sunset + T || h < config.sunrise - T ? 1 : 0;
  const s = t * t * (3 - 2 * t); // smoothstep
  return s * config.maxDarkness;
}

/**
 * @param {{ hour?: number, config?: typeof DAY_CONFIG }} [opts] hour: start (else config.startHour)
 */
export function createClock({ hour, config = DAY_CONFIG } = {}) {
  let h = wrapHour(hour ?? config.startHour);
  return {
    get hour() { return h; },
    set hour(v) { h = wrapHour(v); },
    /** 0 (day) to maxDarkness (night). */
    get darkness() { return darknessAt(h, config); },
    /** Street lamps, headlights and windows are on. */
    get lightsOn() { return darknessAt(h, config) >= config.lightsAt; },
    /** "21:40" */
    get label() {
      const m = Math.floor(h * 60);
      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    },
    /** @param {number} dt real seconds */
    step(dt) {
      h = wrapHour(h + (dt * 24) / config.dayLengthS);
    },
  };
}

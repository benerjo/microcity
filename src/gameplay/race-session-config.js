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
/** Race session tuning and the chunks a race corridor needs (race-session.js). Pure. */

import { chunkIndex, chunkKey } from '../geo/chunks.js';
import { METERS_PER_DEGREE } from '../geo/projection.js';

export const SESSION_CONFIG = {
  /** Drive within this distance of a start marker to be offered the race (meters). */
  markerRadiusM: 12,
  /** ...at most this fast (m/s). */
  markerMaxSpeed: 9,
  /** Chunks loaded around the waypoints' bounding box before routing (meters). */
  corridorMarginM: 400,
  maxCorridorChunks: 160,
  /** Rivals in every race (tests); null: the race's own count (ai/rivals.js rivalCount). */
  rivals: null,
  /** Back on the road in a race: put this far behind the nearest route point (m), with
   * this time penalty (s). */
  recoverBackM: 4,
  recoverPenaltyS: 3,
  /** Warn after this long farther than offRouteM from the current route segment. */
  offRouteWarnS: 0.75,
  offRouteM: 18,
  /** Clear the warning only after coming this close to the route (hysteresis). */
  offRouteClearM: 10,
  /** Every rival finished this long ago (s of race time): the player did not finish. */
  dnfAfterS: 45,
};

/**
 * Chunk keys covering the waypoints' bounding box grown by marginM.
 * @param {[number, number][]} waypoints [lat, lon]
 * @param {number} marginM
 * @returns {string[]}
 */
export function corridorChunks(waypoints, marginM) {
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  for (const [lat, lon] of waypoints) {
    s = Math.min(s, lat); n = Math.max(n, lat);
    w = Math.min(w, lon); e = Math.max(e, lon);
  }
  const dLat = marginM / METERS_PER_DEGREE;
  const dLon = marginM / (METERS_PER_DEGREE * Math.cos((((s + n) / 2) * Math.PI) / 180));
  const a = chunkIndex(s - dLat, w - dLon);
  const b = chunkIndex(n + dLat, e + dLon);
  const keys = [];
  for (let iy = a.iy; iy <= b.iy; iy++) for (let ix = a.ix; ix <= b.ix; ix++) keys.push(chunkKey(iy, ix));
  return keys;
}

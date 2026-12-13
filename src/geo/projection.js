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
 * Local equirectangular projection between WGS84 lat/lon and world meters.
 * World axes: x = east, y = south (canvas orientation). Origin = (lat0, lon0).
 * Accurate to well under 1% within ~20 km of the origin.
 */

/** Meters per degree on the WGS84 equatorial sphere. */
export const METERS_PER_DEGREE = (6378137 * Math.PI) / 180;

/**
 * @param {{ lat: number, lon: number }} origin
 * @returns {{
 *   origin: { lat: number, lon: number },
 *   toWorld: (lat: number, lon: number, out?: { x: number, y: number }) => { x: number, y: number },
 *   toGeo: (x: number, y: number) => { lat: number, lon: number },
 * }}
 */
export function createProjection(origin) {
  const { lat: lat0, lon: lon0 } = origin;
  const kx = METERS_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  const ky = METERS_PER_DEGREE;

  return {
    origin: { lat: lat0, lon: lon0 },
    toWorld(lat, lon, out = { x: 0, y: 0 }) {
      out.x = (lon - lon0) * kx;
      out.y = -(lat - lat0) * ky;
      return out;
    },
    toGeo(x, y) {
      return { lat: lat0 - y / ky, lon: lon0 + x / kx };
    },
  };
}

/**
 * GPS position as people write it: "34.70712° N, 33.09085° E" (5 decimals, ~1 m).
 * @param {number} lat
 * @param {number} lon
 * @returns {string}
 */
export function formatGeo(lat, lon) {
  const part = (v, pos, neg) => `${Math.abs(v).toFixed(5)}° ${v < 0 ? neg : pos}`;
  return `${part(lat, 'N', 'S')}, ${part(lon, 'E', 'W')}`;
}

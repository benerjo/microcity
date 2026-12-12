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
 * Fixed geographic chunk grid, independent of the projection origin so cached
 * chunks are reusable across sessions. Key format: "<iy>_<ix>" where
 * iy = floor(lat / CHUNK_DEG) and ix = floor(lon / CHUNK_DEG).
 */
import { METERS_PER_DEGREE } from './projection.js';

export const CHUNK_DEG = 0.005;

/** @param {number} lat @param {number} lon @returns {{ iy: number, ix: number }} */
export function chunkIndex(lat, lon) {
  return { iy: Math.floor(lat / CHUNK_DEG), ix: Math.floor(lon / CHUNK_DEG) };
}

/** @param {number} iy @param {number} ix @returns {string} */
export function chunkKey(iy, ix) {
  return `${iy}_${ix}`;
}

/** @param {string} key @returns {{ iy: number, ix: number }} */
export function parseChunkKey(key) {
  const [iy, ix] = key.split('_').map(Number);
  return { iy, ix };
}

const round6 = (v) => Math.round(v * 1e6) / 1e6;

/**
 * @param {string} key
 * @returns {{ south: number, west: number, north: number, east: number }}
 */
export function chunkBBox(key) {
  const { iy, ix } = parseChunkKey(key);
  return {
    south: round6(iy * CHUNK_DEG),
    west: round6(ix * CHUNK_DEG),
    north: round6((iy + 1) * CHUNK_DEG),
    east: round6((ix + 1) * CHUNK_DEG),
  };
}

/**
 * Keys of every chunk overlapping a square of half-size radiusM around a point,
 * sorted nearest first (distance from the point to the chunk center).
 * @param {number} lat @param {number} lon @param {number} radiusM
 * @returns {string[]}
 */
export function chunksAround(lat, lon, radiusM) {
  const dLat = radiusM / METERS_PER_DEGREE;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const dLon = radiusM / (METERS_PER_DEGREE * cosLat);
  const min = chunkIndex(lat - dLat, lon - dLon);
  const max = chunkIndex(lat + dLat, lon + dLon);
  const found = [];
  for (let iy = min.iy; iy <= max.iy; iy++) {
    for (let ix = min.ix; ix <= max.ix; ix++) {
      const cLat = (iy + 0.5) * CHUNK_DEG - lat;
      const cLon = ((ix + 0.5) * CHUNK_DEG - lon) * cosLat;
      found.push({ key: chunkKey(iy, ix), d: cLat * cLat + cLon * cLon });
    }
  }
  found.sort((a, b) => a.d - b.d);
  return found.map((f) => f.key);
}

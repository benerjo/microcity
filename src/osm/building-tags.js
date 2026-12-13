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
/** Building tags (classify.js): heights per building type, OSM colours, and what a
 * building's look depends on (render/buildings.js). Pure, no DOM. */

/**
 * Height (m) of a building with no `height` nor `building:levels`, per `building=*`
 * value; others get TUNING.defaultBuildingHeight.
 */
export const BUILDING_TYPE_HEIGHTS = {
  house: 6, detached: 6, semidetached_house: 6, terrace: 6, villa: 7, bungalow: 4,
  shed: 3, garage: 3, garages: 3, carport: 3, roof: 4, hut: 3, cabin: 3, kiosk: 3,
  greenhouse: 3.5, farm_auxiliary: 5, barn: 6, ruins: 3, construction: 6, service: 3,
  apartments: 12, hotel: 15, office: 12, commercial: 10, retail: 6, supermarket: 7,
  warehouse: 8, industrial: 8, church: 12, chapel: 7, mosque: 12, cathedral: 18,
  school: 9, university: 12, hospital: 15, public: 9, civic: 9,
};

/** Named colours OSM uses in `roof:colour` / `building:colour` (others: '#rrggbb'). */
const COLOUR_NAMES = {
  white: '#eeeeea', black: '#2b2b2b', grey: '#8f8f8f', gray: '#8f8f8f', silver: '#b8bcc0',
  red: '#a8432f', darkred: '#7a2d22', brown: '#7a5638', maroon: '#6e2c22', orange: '#c9733c',
  yellow: '#d9c26a', beige: '#d6c7a4', cream: '#e6dcc0', green: '#5f7f4f', blue: '#4f6f9a',
  lightgrey: '#c4c4c0', lightgray: '#c4c4c0', darkgrey: '#5a5a5a', darkgray: '#5a5a5a', terracotta: '#b5583a',
};

/**
 * An OSM colour value as '#rrggbb', '' when unknown.
 * @param {string|undefined} v @returns {string}
 */
export function parseColour(v) {
  if (!v) return '';
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return COLOUR_NAMES[s.replace(/[\s_-]/g, '')] || '';
}

/**
 * What a building's look depends on (render/buildings.js): its type, roof shape and
 * colours, and what it is used for.
 * @param {Record<string,string>} tags
 */
export function buildingLook(tags) {
  const worship = tags.amenity === 'place_of_worship' || ['church', 'chapel', 'cathedral', 'mosque', 'temple'].includes(tags.building);
  return {
    kind: tags.building === 'yes' ? '' : tags.building,
    roof: tags['roof:shape'] || '',
    roofColour: parseColour(tags['roof:colour']),
    wallColour: parseColour(tags['building:colour']),
    use: worship ? (tags.religion === 'muslim' || tags.building === 'mosque' ? 'mosque' : 'church')
      : tags.amenity === 'police' ? 'police' : tags.amenity || tags.shop || tags.tourism || '',
    name: tags['name:en'] || tags.name || '',
  };
}

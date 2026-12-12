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
 * OSM tags -> MicroCity feature class. Pure and centralized: every rule about
 * which tags mean what lives here.
 *
 * Result: null (ignored) or { group, cls, ...props } where group is one of
 * 'road' | 'building' | 'area' | 'line' | 'point'.
 */

/** Default total carriageway width in meters per highway value. */
export const ROAD_WIDTHS = {
  motorway: 14, trunk: 12, primary: 11, secondary: 10, tertiary: 9,
  motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 7, tertiary_link: 7,
  unclassified: 7, residential: 7, road: 7, living_street: 6, service: 4.5,
  pedestrian: 6, track: 3.5,
  footway: 2, cycleway: 2, path: 1.5, steps: 2, bridleway: 2, corridor: 2,
};

/** Highway values cars can drive on. */
const DRIVABLE = new Set([
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link',
  'unclassified', 'residential', 'road', 'living_street', 'service', 'pedestrian', 'track',
]);

/** Higher rank draws on top and is preferred by AI routing. */
export const ROAD_RANK = {
  motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, motorway_link: 5,
  trunk_link: 5, primary_link: 5, secondary_link: 4, tertiary_link: 4,
  unclassified: 3, residential: 3, road: 3, living_street: 2, pedestrian: 2,
  service: 1, track: 1,
};

export const TUNING = {
  laneWidth: 3.2,
  levelHeight: 3.2,
  defaultBuildingHeight: 9,
  minRoadWidth: 1,
  maxRoadWidth: 40,
};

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

/** Power features drawn by render/power-render.js (pylons, poles, cables). */
const POWER_LINES = { line: 'line', minor_line: 'minor_line' };

const AREA_RULES = [
  // [key, values, cls] — first match wins
  ['natural', ['water'], 'water'],
  ['waterway', ['riverbank', 'dock'], 'water'],
  ['landuse', ['reservoir', 'basin'], 'water'],
  ['leisure', ['swimming_pool'], 'water'],
  ['leisure', ['pitch', 'track'], 'pitch'],
  ['leisure', ['park', 'garden', 'playground', 'dog_park'], 'park'],
  ['landuse', ['grass', 'meadow', 'village_green', 'recreation_ground', 'cemetery', 'allotments', 'farmland', 'orchard', 'vineyard'], 'grass'],
  ['natural', ['grassland', 'heath', 'scrub'], 'grass'],
  ['natural', ['wood'], 'forest'],
  ['landuse', ['forest'], 'forest'],
  ['natural', ['sand', 'beach'], 'sand'],
  ['amenity', ['parking'], 'parking'],
  ['landuse', ['residential', 'commercial', 'retail', 'industrial', 'railway', 'construction'], 'landuse'],
];

const WATERWAY_WIDTHS = { river: 12, canal: 8, stream: 2, ditch: 1, drain: 1 };
const BARRIERS = new Set(['wall', 'fence', 'city_wall', 'retaining_wall', 'hedge', 'guard_rail']);
const RAILWAYS = new Set(['rail', 'tram', 'light_rail', 'subway', 'narrow_gauge']);

/** @param {string|undefined} v @returns {number} NaN when not a plain number */
export function parseMeters(v) {
  if (v === undefined) return NaN;
  const m = /^\s*([0-9]+(?:[.,][0-9]+)?)\s*(m)?\s*$/.exec(v);
  return m ? parseFloat(m[1].replace(',', '.')) : NaN;
}

/** @param {Record<string,string>} tags @returns {1|0|-1} */
export function parseOneway(tags) {
  const v = tags.oneway;
  if (v === 'yes' || v === '1' || v === 'true') return 1;
  if (v === '-1' || v === 'reverse') return -1;
  if (v === 'no') return 0;
  if (tags.junction === 'roundabout' || tags.junction === 'circular') return 1;
  if (tags.highway === 'motorway' || tags.highway === 'motorway_link') return 1;
  return 0;
}

/** Implicit limits of `maxspeed=<country>:<zone>` (km/h). */
const ZONE_LIMITS = { urban: 50, rural: 80, motorway: 100, trunk: 80, living_street: 20, walk: 6 };

/**
 * Speed limit from `maxspeed`, in km/h ("50", "30 mph", "CY:urban", "walk"); 0 when
 * unknown or none.
 * @param {Record<string,string>} tags @returns {number}
 */
export function parseMaxspeed(tags) {
  const v = (tags.maxspeed || '').trim();
  if (!v) return 0;
  if (v === 'walk') return ZONE_LIMITS.walk;
  const m = /^(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh)?$/.exec(v);
  if (m) return Math.round(parseFloat(m[1]) * (m[2] === 'mph' ? 1.609 : 1));
  const zone = /^[A-Z]{2}:(\w+)$/.exec(v);
  return zone ? ZONE_LIMITS[zone[1]] || 0 : 0;
}

/** @param {Record<string,string>} tags @returns {number} meters */
export function roadWidth(tags) {
  const explicit = parseMeters(tags.width);
  if (explicit >= TUNING.minRoadWidth && explicit <= TUNING.maxRoadWidth) return explicit;
  const lanes = parseInt(tags.lanes, 10);
  if (DRIVABLE.has(tags.highway) && lanes >= 1 && lanes <= 10) {
    return Math.max(lanes * TUNING.laneWidth, ROAD_WIDTHS[tags.highway] * 0.6);
  }
  return ROAD_WIDTHS[tags.highway] ?? 3;
}

/**
 * The flag on a pole, from its OSM flag tags: 'cyprus', 'greece', 'turkey', 'trnc' (the
 * north), 'eu', or '' (unknown: a plain colour).
 * @param {Record<string, string>} tags @returns {string}
 */
export function flagKind(tags) {
  const t = ['flag:name', 'flag:name:en', 'flag:wikidata', 'subject', 'subject:wikidata', 'country', 'name']
    .map((k) => tags[k] || '').join(' ').toLowerCase();
  if (/northern cyprus|trnc|kktc|q23681/.test(t)) return 'trnc';
  if (/greece|greek|q41\b|ελλ/.test(t)) return 'greece';
  if (/turkey|türk|q43\b/.test(t)) return 'turkey';
  if (/cyprus|q229\b|κύπρ/.test(t)) return 'cyprus';
  if (/europe|\beu\b|q458\b/.test(t)) return 'eu';
  return '';
}

/** Kerb parking values that mean cars stand there (both OSM schemes). */
const PARKED = new Set(['parallel', 'diagonal', 'perpendicular', 'lane', 'street_side', 'on_kerb', 'half_on_kerb',
  'painted_area_only', 'marked', 'yes']);

/**
 * Sides of the way where cars park along the kerb: `parking:<side>` (current scheme) or
 * `parking:lane:<side>` (old one), side = both, left or right.
 * @param {Record<string, string>} tags @returns {'left' | 'right' | 'both' | ''}
 */
export function kerbParking(tags) {
  const side = (s) => PARKED.has(tags[`parking:${s}`] || tags[`parking:lane:${s}`] || '');
  const both = side('both');
  const left = both || side('left'), right = both || side('right');
  return left && right ? 'both' : left ? 'left' : right ? 'right' : '';
}

/** Classes that get a drawn sidewalk unless tagged otherwise (urban streets). */
const SIDEWALK_DEFAULT = new Set([
  'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'road',
  'primary_link', 'secondary_link', 'tertiary_link', 'living_street',
]);

/**
 * Number of lanes for markings: the `lanes` tag, else from the width. 0 for
 * non-drivable ways.
 * @param {Record<string,string>} tags @returns {number}
 */
export function roadLanes(tags) {
  if (!DRIVABLE.has(tags.highway)) return 0;
  const lanes = parseInt(tags.lanes, 10);
  if (lanes >= 1 && lanes <= 10) return lanes;
  const fit = Math.floor(roadWidth(tags) / TUNING.laneWidth);
  return Math.max(1, Math.min(fit, 6));
}

/**
 * Draw a sidewalk along this road? `sidewalk=separate` means it is mapped as its own
 * footway (drawn as such), `no`/`none` means none.
 * @param {Record<string,string>} tags @returns {boolean}
 */
export function hasSidewalk(tags) {
  const s = tags.sidewalk ?? tags['sidewalk:both'];
  if (s === 'both' || s === 'left' || s === 'right' || s === 'yes') return true;
  if (s === 'no' || s === 'none' || s === 'separate') return false;
  if (tags['sidewalk:left'] === 'yes' || tags['sidewalk:right'] === 'yes') return true;
  return SIDEWALK_DEFAULT.has(tags.highway) && tags.bridge !== 'yes' && !tags.tunnel;
}

/** @param {Record<string,string>} tags @returns {number} meters */
export function buildingHeight(tags) {
  const h = parseMeters(tags.height);
  if (h > 0 && h < 1000) return h;
  const levels = parseFloat(tags['building:levels']);
  if (levels > 0 && levels < 300) {
    const roof = parseFloat(tags['roof:levels']) > 0 ? parseFloat(tags['roof:levels']) * 0.5 : 0;
    return (levels + roof) * TUNING.levelHeight;
  }
  return BUILDING_TYPE_HEIGHTS[tags.building] || TUNING.defaultBuildingHeight;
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

/**
 * Substation yard or solar farm, else ''.
 * @param {Record<string,string>} tags
 * @returns {'' | 'substation' | 'solar'}
 */
export function energyKind(tags) {
  if (tags.power === 'substation') return 'substation';
  if (tags.power !== 'generator' && tags.power !== 'plant') return '';
  const source = tags['generator:source'] || tags['plant:source'] || '';
  return source === 'solar' || tags['generator:method'] === 'photovoltaic' ? 'solar' : '';
}

function layerOf(tags) {
  const l = parseInt(tags.layer, 10);
  return Number.isFinite(l) ? Math.max(-5, Math.min(5, l)) : 0;
}

const PALM = /arecaceae|phoenix|washingtonia|cocos|trachycarpus|chamaerops|palm/i;
const CONIFER = /pinus|cupressus|cedrus|abies|picea|juniperus|pine|cypress|cedar/i;

/** Crown shape of a tree (render/trees.js): 'palm', 'conifer' or '' (broadleaved). */
export function treeKind(tags) {
  if (tags.leaf_type === 'palm') return 'palm';
  const names = `${tags.taxon || ''} ${tags.genus || ''} ${tags.species || ''} ${tags['taxon:en'] || ''} ${tags['species:en'] || ''}`;
  if (PALM.test(names)) return 'palm';
  if (tags.leaf_type === 'needleleaved' || CONIFER.test(names)) return 'conifer';
  return '';
}

/**
 * @param {Record<string,string>|undefined} tags
 * @param {'node'|'way'|'relation'} type
 * @returns {null | { group: string, cls: string, [k: string]: any }}
 */
export function classify(tags, type) {
  if (!tags) return null;

  if (type === 'node') {
    if (tags.natural === 'tree') return { group: 'point', cls: 'tree', kind: treeKind(tags) };
    // Street props (world/props.js): keep what changes their look.
    if (tags.amenity === 'waste_basket') {
      return { group: 'point', cls: 'bin', colour: tags.colour || '', material: tags.material || '' };
    }
    if (tags.barrier === 'bollard') {
      return { group: 'point', cls: 'bollard', colour: tags.colour || '', material: tags.material || '', bollard: tags.bollard || '' };
    }
    // Street furniture and road markings (world/street-layout.js).
    if (tags.power === 'tower' || tags.power === 'pole') return { group: 'point', cls: `power_${tags.power}` };
    if (tags.man_made === 'flagpole') return { group: 'point', cls: 'flagpole', flag: flagKind(tags) };
    const hwNode = tags.highway;
    if (hwNode === 'street_lamp') return { group: 'point', cls: 'street_lamp' };
    if (hwNode === 'stop' || hwNode === 'give_way') {
      return { group: 'point', cls: hwNode, direction: tags.direction || '' };
    }
    if (hwNode === 'traffic_signals') {
      return { group: 'point', cls: 'traffic_signals', direction: tags['traffic_signals:direction'] || tags.direction || '' };
    }
    if (hwNode === 'crossing') {
      const markings = tags['crossing:markings'] || '';
      const kind = tags.crossing === 'traffic_signals' || tags.crossing_ref === 'pelican' || tags.crossing_ref === 'toucan'
        ? 'signals'
        : tags.crossing === 'unmarked' || markings === 'no' ? 'unmarked' : 'zebra';
      return { group: 'point', cls: 'crossing', crossing: kind };
    }
    if (tags.amenity === 'bench') {
      return {
        group: 'point', cls: 'bench',
        colour: tags.colour || '', material: tags.material || '',
        backrest: tags.backrest || '', armrest: tags.armrest || '',
        seats: Number.parseInt(tags.seats, 10) || 0,
        direction: tags.direction || '',
      };
    }
    const kind = tags.amenity || tags.shop;
    if (kind) {
      return { group: 'point', cls: 'poi', kind, name: tags['name:en'] || tags.name || '', seating: tags.outdoor_seating || '' };
    }
    return null;
  }

  if (type === 'relation' && tags.type !== 'multipolygon') return null;

  if (tags.building && tags.building !== 'no' && !tags['building:part']) {
    return { group: 'building', cls: 'building', height: buildingHeight(tags), layer: layerOf(tags), ...buildingLook(tags) };
  }

  // Marketplaces: paved, with stalls (world/market.js); before the pedestrian square
  // that may share the way.
  if (tags.amenity === 'marketplace' && type !== 'node') return { group: 'area', cls: 'marketplace', layer: 0, surface: '' };

  const hw = tags.highway;
  if (hw && type === 'way' && ROAD_WIDTHS[hw] !== undefined) {
    if (tags.area === 'yes') return { group: 'area', cls: 'pedestrian', layer: layerOf(tags), surface: tags.surface || '' };
    return {
      group: 'road',
      cls: hw,
      width: roadWidth(tags),
      drivable: DRIVABLE.has(hw) && tags.access !== 'no' && tags.motor_vehicle !== 'no',
      oneway: parseOneway(tags),
      /** Part of a roundabout ring (`junction=roundabout|circular`). */
      roundabout: tags.junction === 'roundabout' || tags.junction === 'circular',
      layer: layerOf(tags),
      bridge: !!tags.bridge && tags.bridge !== 'no',
      tunnel: !!tags.tunnel && tags.tunnel !== 'no',
      /** Goes through a building at ground level: opens the building's walls. */
      passage: tags.tunnel === 'building_passage' || tags.covered === 'yes',
      lanes: roadLanes(tags),
      sidewalk: hasSidewalk(tags),
      /** Cars parked along the kerb (world/kerb-parking.js): 'left', 'right', 'both' or ''. */
      parking: kerbParking(tags),
      /** Speed limit (km/h), 0 if not tagged. */
      maxspeed: parseMaxspeed(tags),
      /** OSM surface (asphalt, gravel, sand...), '' if not tagged: grip (world/surface.js). */
      surface: tags.surface || '',
      /** Street lighting (lit=yes): lamps along it (world/street-layout.js). */
      lit: tags.lit === 'yes' || tags.lit === 'automatic',
      name: tags['name:en'] || tags.name || '',
    };
  }

  // Energy (render/energy-render.js) and harbours (world/boats.js), before the land use
  // that may share the way.
  const energy = energyKind(tags);
  if (energy) return { group: 'area', cls: energy, layer: 0, surface: '' };
  if (tags.leisure === 'marina') return { group: 'area', cls: 'marina', layer: 0, surface: '' };
  // Police station grounds (not a building): police cars park in front (world/scenery.js).
  if (tags.amenity === 'police') return { group: 'area', cls: 'police', layer: 0, surface: '' };
  if (tags.man_made === 'pier' || tags.man_made === 'breakwater') {
    if (tags.area === 'yes' || type === 'relation') {
      return { group: 'area', cls: 'pier', layer: 0, surface: '' };
    }
    if (type === 'way') return { group: 'line', cls: 'pier', kind: tags.man_made, width: parseMeters(tags.width) || (tags.man_made === 'pier' ? 3 : 6) };
  }

  for (const [key, values, cls] of AREA_RULES) {
    if (!values.includes(tags[key])) continue;
    const area = { group: 'area', cls, layer: layerOf(tags), surface: tags.surface || '' };
    // Car parks: only surface ones get parked cars (world/scenery.js).
    if (cls === 'parking') area.parking = tags.parking || '';
    return area;
  }

  if (type !== 'way') return null;

  if (WATERWAY_WIDTHS[tags.waterway] && tags.tunnel !== 'culvert') {
    return { group: 'line', cls: 'waterway', width: parseMeters(tags.width) || WATERWAY_WIDTHS[tags.waterway] };
  }
  if (POWER_LINES[tags.power]) {
    const v = Number.parseInt(tags.voltage, 10) || 0;
    return { group: 'line', cls: 'power', kind: POWER_LINES[tags.power], voltage: v, width: 0 };
  }
  if (RAILWAYS.has(tags.railway) && !tags.tunnel) {
    return { group: 'line', cls: 'rail', width: 1.5 };
  }
  if (BARRIERS.has(tags.barrier)) {
    return { group: 'line', cls: 'barrier', kind: tags.barrier, width: tags.barrier === 'hedge' ? 1 : 0.3, solid: true };
  }
  // Coastline (static regions): land on the left; solid like water, drawn by the sea area.
  if (tags.natural === 'coastline') return { group: 'line', cls: 'coastline', width: 0.5 };
  if (tags.natural === 'tree_row') return { group: 'line', cls: 'tree_row', width: 4 };

  return null;
}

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
 * The island's eight car makers and their 29 models (docs/CARS.md): names, handling
 * type (entities/vehicle-physics.js VEHICLE_TUNING), look (render/brand-looks.js),
 * price, damage taken, paint. Pure data.
 */

/**
 * @typedef {{ id: string, name: string, tag: string, palette: string[], colours: string[],
 *   electric?: boolean }} Maker
 * palette: six '#rrggbb' paints, the first three the signature colours
 */

/** @type {Maker[]} */
export const MAKERS = [
  { id: 'aphra', name: 'Aphra', tag: 'Cheap and cheerful',
    palette: ['#e85d3a', '#f2c14e', '#3aa0a8', '#f2efe6', '#7cb55a', '#2d3a4a'], colours: ['coral', 'mustard', 'teal', 'cream', 'leaf', 'ink'] },
  { id: 'karavi', name: 'Karavi', tag: 'Rugged',
    palette: ['#6b7a4b', '#c8a165', '#9c3b2a', '#e9e4d8', '#3b3f45', '#d9822b'], colours: ['olive', 'sand', 'rust', 'chalk', 'graphite', 'amber'] },
  { id: 'meridian', name: 'Meridian', tag: 'Comfort',
    palette: ['#1f3a5f', '#c9ccd1', '#6e1f2b', '#f4f1ea', '#2b2b2e', '#4a6b5d'], colours: ['navy', 'silver', 'claret', 'ivory', 'onyx', 'cypress'] },
  { id: 'halcyon', name: 'Halcyon', tag: 'Light and sporty',
    palette: ['#f5f5f0', '#2e6fd8', '#ffd23f', '#d7263d', '#1b1b1e', '#5fc2b7'], colours: ['white', 'azure', 'yellow', 'red', 'black', 'aqua'] },
  { id: 'talos', name: 'Talos', tag: 'Muscle and drift',
    palette: ['#b5651d', '#111214', '#e03a1e', '#f2f2f2', '#2a5d3c', '#f0a202'], colours: ['bronze', 'black', 'fire', 'white', 'racing green', 'saffron'] },
  { id: 'aetos', name: 'Aetos', tag: 'Exotic precision',
    palette: ['#c0c4c8', '#0f4c5c', '#f27d0c', '#fafafa', '#161616', '#8a1c7c'], colours: ['titanium', 'petrol blue', 'orange', 'white', 'carbon', 'violet'] },
  { id: 'elaia', name: 'Elaia', tag: 'Electric', electric: true,
    palette: ['#9bb53a', '#f3f4ef', '#2c4a52', '#e3b5a4', '#7fb7d9', '#3c3c3c'], colours: ['olive green', 'pearl', 'slate', 'clay', 'sky', 'graphite'] },
  { id: 'ostro', name: 'Ostro', tag: 'Hypercars',
    palette: ['#0b0b0d', '#c9a227', '#7a0e14', '#e8e6e1', '#1e3d6b', '#3f3f44'], colours: ['gloss black', 'gold', 'oxblood', 'bone', 'midnight', 'gunmetal'] },
];

/** [id (= look), maker, name, body, type, price, damage taken (share), line]. */
const ROWS = [
  ['aphra-pulce', 'aphra', 'Pulce', 'City car', 'micro', 1600, 1, 'Parks anywhere, fits through any alley.'],
  ['aphra-furgo', 'aphra', 'Furgo', 'Panel van', 'van', 2500, 0.5, 'Shrugs off bumps; slow but unbreakable.'],
  ['aphra-strada', 'aphra', 'Strada', 'Hatchback', 'compact', 4000, 1, "The island's favourite first car."],
  ['aphra-sprint', 'aphra', 'Strada Sprint', 'Warm hatch', 'warmhatch', 7500, 1, 'A Strada with a sense of humour.'],
  ['karavi-petra', 'karavi', 'Petra', 'Short 4x4', 'jeep', 3400, 0.6, 'Goes where the map turns brown.'],
  ['karavi-mulo', 'karavi', 'Mulo', 'Pickup', 'pickup', 6500, 0.6, 'Load bed, steel bumpers, no fuss.'],
  ['karavi-atlas', 'karavi', 'Atlas', 'SUV', 'suv', 24000, 0.7, 'Mountain roads, family on board.'],
  ['karavi-skiron', 'karavi', 'Skiron', 'Rally hatch', 'rally', 30000, 1, 'Built to slide on gravel.'],
  ['karavi-evo', 'karavi', 'Skiron Evo', 'Rally car', 'rallyevo', 64000, 1, 'The stage winner, street-legal.'],
  ['meridian-viaggio', 'meridian', 'Viaggio', 'Estate', 'estate', 9000, 1, 'Room for everything, smooth over everything.'],
  ['meridian-corsa', 'meridian', 'Corsa', 'Saloon', 'sedan', 15000, 1, 'Quiet, quick enough, always composed.'],
  ['meridian-imperio', 'meridian', 'Imperio', 'Limousine', 'luxury', 44000, 0.8, 'Arrive first, unruffled.'],
  ['meridian-orizzonte', 'meridian', 'Orizzonte', 'Grand tourer', 'gt', 72000, 1, 'Coast to coast at full speed.'],
  ['halcyon-zefiro', 'halcyon', 'Zefiro', 'Hot hatch', 'hothatch', 19000, 1, 'Small, angry, always on the limit.'],
  ['halcyon-brisa', 'halcyon', 'Brisa', 'Roadster', 'roadster', 28000, 1, 'Top down, best grip on the island.'],
  ['halcyon-vela', 'halcyon', 'Vela', 'Sports coupé', 'sports', 40000, 1, 'The all-rounder for every race type.'],
  ['halcyon-piuma', 'halcyon', 'Piuma', 'Track car', 'track', 58000, 1, 'A race car with number plates.'],
  ['talos-arges', 'talos', 'Arges', 'Pony coupé', 'pony', 12500, 1, 'Your first sideways car.'],
  ['talos-brontes', 'talos', 'Brontes', 'Muscle car', 'muscle', 48000, 1, 'Thunder on the straights, smoke in the bends.'],
  ['talos-steropes', 'talos', 'Steropes', 'Super-saloon', 'supersaloon', 98000, 0.85, 'Seats four, drifts like two.'],
  ['aetos-ala', 'aetos', 'Ala', 'Berlinetta', 'berlinetta', 88000, 1, 'Lighter and sharper than any GT.'],
  ['aetos-aquila', 'aetos', 'Aquila', 'Supercar', 'super', 125000, 1, 'Mid-engine, wings, no compromises.'],
  ['aetos-aquila-r', 'aetos', 'Aquila R', 'Track supercar', 'superR', 180000, 1, 'Barely legal, barely tamed.'],
  ['elaia-kokki', 'elaia', 'Kokki', 'Electric micro', 'evmicro', 2800, 1, 'Silent dart for old-town alleys.'],
  ['elaia-lumo', 'elaia', 'Lumo', 'EV hatch', 'ev', 10500, 1, 'Fastest off the line in its class.'],
  ['elaia-aura', 'elaia', 'Aura', 'EV sports saloon', 'evsport', 34000, 1, 'Launches like a supercar, hums like a fridge.'],
  ['elaia-astrapi', 'elaia', 'Astrapi', 'EV coupé', 'evperf', 112000, 1, 'Lightning, quite literally.'],
  ['ostro-libeccio', 'ostro', 'Libeccio', 'Hypercar', 'hyper', 260000, 1, 'The wind you hear after it passes.'],
  ['ostro-tramontana', 'ostro', 'Tramontana', 'Track hypercar', 'hyperX', 390000, 1, 'The fastest thing on the island.'],
];

/**
 * @typedef {{ id: string, maker: string, name: string, short: string, body: string, type: string,
 *   look: string, price: number, damageFactor?: number, line: string }} MakerModel
 */

/** @type {MakerModel[]} */
export const MAKER_MODELS = ROWS.map(([id, maker, short, body, type, price, dmg, line]) => ({
  id, maker, name: `${MAKERS.find((m) => m.id === maker).name} ${short}`, short, body, type, look: id, price,
  ...(dmg < 1 ? { damageFactor: dmg } : {}), line,
}));

/** Old model ids of saves made before the makers (M22) -> [model, wear, price paid]. */
export const LEGACY_MODELS = {
  hatch: ['aphra-strada'], van: ['aphra-furgo'], citycar: ['aphra-pulce'], pickup: ['karavi-mulo'],
  estate: ['meridian-viaggio'], saloon: ['meridian-corsa'], hothatch: ['halcyon-zefiro'], suv: ['karavi-atlas'],
  rally: ['karavi-skiron'], roadster: ['halcyon-brisa'], coupe: ['halcyon-vela'], muscle: ['talos-brontes'],
  gt: ['meridian-orizzonte'], super: ['aetos-aquila'],
  'used-saloon': ['meridian-corsa', 0.97, 5000], 'used-coupe': ['halcyon-vela', 0.9, 22000],
};

/** The makers' looks of the traffic's car types (ai/traffic.js), with the maker of each. */
export const TRAFFIC_LOOKS = {
  compact: ['aphra-strada', 'elaia-lumo'],
  sedan: ['meridian-corsa', 'elaia-aura'],
  micro: ['aphra-pulce', 'elaia-kokki'],
  van: ['aphra-furgo'],
  pickup: ['karavi-mulo'],
  suv: ['karavi-atlas'],
  estate: ['meridian-viaggio'],
};

/** Paints earned by exploring (gameplay/discovery.js): name -> '#rrggbb'. */
export const SPECIAL_PAINTS = {
  'Explorer bronze': '#a8703a',
  'Explorer silver': '#c4c8cc',
  'Explorer gold': '#d4af37',
  'Island chrome': '#e2e8ee',
};

/** @param {string} id @returns {Maker} */
export function makerOf(id) {
  const m = MAKERS.find((k) => k.id === id);
  if (!m) throw new Error(`Unknown car maker "${id}"`);
  return m;
}

/**
 * The body colour of an owned car: its paint (an index in its maker's palette, or a
 * special paint's name), the maker's first colour by default.
 * @param {{ maker: string }} model @param {number | string | undefined} paint
 */
export function paintHex(model, paint) {
  if (typeof paint === 'string' && SPECIAL_PAINTS[paint]) return SPECIAL_PAINTS[paint];
  const p = makerOf(model.maker).palette;
  return p[typeof paint === 'number' && paint >= 0 && paint < p.length ? paint : 0];
}

/** Name of a paint ("coral", "Explorer gold"). */
export function paintName(model, paint) {
  if (typeof paint === 'string') return paint;
  return makerOf(model.maker).colours[paint || 0];
}

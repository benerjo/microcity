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
 * The car makers and their models (accepted design, docs/CARS.md), as data for the dev
 * pages: tools/showroom.html (the makers' showroom) and tools/car-pictures.html (the
 * pictures of docs/cars/). Until the catalogue moves into src/gameplay/cars.js, this
 * is the source of the names, looks, sizes, top speeds and prices.
 */
import { VEHICLE_TUNING as T } from '../src/entities/vehicle-physics.js';

/** A model: n name, body style, look id, base look (reused) or null (new), dims, top speed m/s, price, line. */
const m = (n, body, look, base, dims, top, price, line, extra = '') => ({ n, body, look, base, L: dims[0], W: dims[1], top, price, line, extra });
const dimsOf = (type) => [T[type].length, T[type].width];

export const BRANDS = [
  {
    name: 'Aphra', tag: 'Cheap and cheerful',
    identity: 'Founded in a Limassol garage making scooters; simple, cheerful, cheap to fix. Values: honesty, colour, repairability.',
    segment: 'Beginners, everyday drivers', band: '$1.6k – 7.5k', dealers: 'Every city centre (starter dealer)',
    palette: ['#e85d3a', '#f2c14e', '#3aa0a8', '#f2efe6', '#7cb55a', '#2d3a4a'],
    names: ['coral', 'mustard', 'teal', 'cream', 'leaf', 'ink'],
    cue: 'Contrasting roof stripe (the whole roof on the Pulce). Lamps: round.',
    models: [
      m('Pulce', 'City car', 'aphra-pulce', 'citycar', dimsOf('micro'), T.micro.maxSpeed, 1600, 'Parks anywhere, fits through any alley.'),
      m('Furgo', 'Panel van', 'aphra-furgo', 'panel', dimsOf('van'), T.van.maxSpeed, 2500, 'Shrugs off bumps; slow but unbreakable.', 'damage ×0.5'),
      m('Strada', 'Hatchback', 'aphra-strada', 'hatch', dimsOf('compact'), T.compact.maxSpeed, 4000, "The island's favourite first car.", 'worn starter'),
      m('Strada Sprint', 'Warm hatch', 'aphra-sprint', null, [4.3, 1.85], 46, 7500, 'A Strada with a sense of humour.'),
    ],
  },
  {
    name: 'Karavi', tag: 'Rugged',
    identity: 'Founded by a mining-truck repairer from the Troodos foothills. Values: toughness, traction.',
    segment: 'Tough roads, unpaved shortcuts, players who crash a lot', band: '$3.4k – 64k', dealers: 'Inland towns and villages, discovered',
    palette: ['#6b7a4b', '#c8a165', '#9c3b2a', '#e9e4d8', '#3b3f45', '#d9822b'],
    names: ['olive', 'sand', 'rust', 'chalk', 'graphite', 'amber'],
    cue: 'Black roof rack or rails, black arches, bolt-on bumper bar at the front. Lamps: square, set wide.',
    models: [
      m('Petra', 'Short 4x4', 'karavi-petra', null, [3.9, 1.8], 37, 3400, 'Goes where the map turns brown.', 'damage ×0.6'),
      m('Mulo', 'Pickup', 'karavi-mulo', 'pickup', dimsOf('pickup'), T.pickup.maxSpeed, 6500, 'Load bed, steel bumpers, no fuss.', 'damage ×0.6'),
      m('Atlas', 'SUV', 'karavi-atlas', 'suv', dimsOf('suv'), T.suv.maxSpeed, 24000, 'Mountain roads, family on board.', 'damage ×0.7'),
      m('Skiron', 'Rally hatch', 'karavi-skiron', 'rally', dimsOf('rally'), T.rally.maxSpeed, 30000, 'Built to slide on gravel.'),
      m('Skiron Evo', 'Homologation rally', 'karavi-evo', null, [4.35, 1.95], 58, 64000, 'The stage winner, street-legal.'),
    ],
  },
  {
    name: 'Meridian', tag: 'Comfort',
    identity: 'A Nicosia coachbuilder that moved on to its own cars. Values: calm, quality, long distances.',
    segment: 'Tourers, stability; heavy, wins shoving matches', band: '$9k – 72k', dealers: 'Coastal cities',
    palette: ['#1f3a5f', '#c9ccd1', '#6e1f2b', '#f4f1ea', '#2b2b2e', '#4a6b5d'],
    names: ['navy', 'silver', 'claret', 'ivory', 'onyx', 'cypress'],
    cue: 'Wide chrome grille bar across the nose, thin chrome window line. Lamps: long horizontal slits.',
    models: [
      m('Viaggio', 'Estate', 'meridian-viaggio', 'estate', dimsOf('estate'), T.estate.maxSpeed, 9000, 'Room for everything, smooth over everything.'),
      m('Corsa', 'Saloon', 'meridian-corsa', 'saloon', dimsOf('sedan'), T.sedan.maxSpeed, 15000, 'Quiet, quick enough, always composed.'),
      m('Imperio', 'Executive limousine', 'meridian-imperio', null, [5.1, 1.95], 57, 44000, 'Arrive first, unruffled.', 'damage ×0.8'),
      m('Orizzonte', 'Grand tourer', 'meridian-orizzonte', 'gt', dimsOf('gt'), T.gt.maxSpeed, 72000, 'Coast to coast at full speed.'),
    ],
  },
  {
    name: 'Halcyon', tag: 'Light and sporty',
    identity: 'Two racing mechanics in Paphos who believe lightness wins. Values: handling, driver feel.',
    segment: 'Cornering specialists, twisty old towns and coast roads', band: '$19k – 58k', dealers: 'Coast and resort towns, discovered',
    palette: ['#f5f5f0', '#2e6fd8', '#ffd23f', '#d7263d', '#1b1b1e', '#5fc2b7'],
    names: ['white', 'azure', 'yellow', 'red', 'black', 'aqua'],
    cue: 'One offset racing stripe over bonnet and roof, bonnet vents. Lamps: teardrop.',
    models: [
      m('Zefiro', 'Hot hatch', 'halcyon-zefiro', 'hothatch', dimsOf('hothatch'), T.hothatch.maxSpeed, 19000, 'Small, angry, always on the limit.'),
      m('Brisa', 'Roadster', 'halcyon-brisa', 'roadster', dimsOf('roadster'), T.roadster.maxSpeed, 28000, 'Top down, best grip on the island.'),
      m('Vela', 'Sports coupé', 'halcyon-vela', 'coupe', dimsOf('sports'), T.sports.maxSpeed, 40000, 'The all-rounder for every race type.'),
      m('Piuma', 'Track car', 'halcyon-piuma', null, [3.9, 1.8], 60, 58000, 'A race car with number plates.'),
    ],
  },
  {
    name: 'Talos', tag: 'Muscle and drift',
    identity: 'Named after the bronze giant of Greek myth; engine builders from the Larnaca industrial zone. Values: big engines, rear-wheel drive.',
    segment: 'Drifters, straight-line speed lovers', band: '$12.5k – 98k', dealers: 'City outskirts, industrial estates',
    palette: ['#b5651d', '#111214', '#e03a1e', '#f2f2f2', '#2a5d3c', '#f0a202'],
    names: ['bronze', 'black', 'fire', 'white', 'racing green', 'saffron'],
    cue: 'Wide bonnet stripes and a raised scoop; long bonnet, short deck. Lamps: twin round in a black grille.',
    models: [
      m('Arges', 'Pony coupé', 'talos-arges', null, [4.6, 1.85], 49, 12500, 'Your first sideways car.'),
      m('Brontes', 'Muscle car', 'talos-brontes', 'muscle', dimsOf('muscle'), T.muscle.maxSpeed, 48000, 'Thunder on the straights, smoke in the bends.'),
      m('Steropes', 'Four-door super-saloon', 'talos-steropes', null, [5.0, 1.95], 64, 98000, 'Seats four, drifts like two.', 'damage ×0.85'),
    ],
  },
  {
    name: 'Aetos', tag: 'Exotic precision',
    identity: '"Eagle" in Greek; an aerospace engineer\'s carbon-fibre workshop. Values: precision, aerodynamics, exclusivity.',
    segment: 'Endgame grip racers', band: '$88k – 180k', dealers: 'Two marinas (Limassol, Ayia Napa), discovered',
    palette: ['#c0c4c8', '#0f4c5c', '#f27d0c', '#fafafa', '#161616', '#8a1c7c'],
    names: ['titanium', 'petrol', 'orange', 'white', 'carbon', 'violet'],
    cue: 'Angular wedge nose, louvre grid on the engine cover, black canopy. Lamps: thin angled blades.',
    models: [
      m('Ala', 'Front-mid berlinetta', 'aetos-ala', null, [4.5, 1.95], 64, 88000, 'Lighter and sharper than any GT.'),
      m('Aquila', 'Supercar', 'aetos-aquila', 'super', dimsOf('super'), T.super.maxSpeed, 125000, 'Mid-engine, wings, no compromises.'),
      m('Aquila R', 'Track supercar', 'aetos-aquila-r', null, [4.6, 2.0], 72, 180000, 'Barely legal, barely tamed.'),
    ],
  },
  {
    name: 'Elaia', tag: 'Electric',
    identity: '"Olive" in Greek; a university spin-off from Nicosia. Values: silence, efficiency, instant torque.',
    segment: 'Street sprints, tight old towns; hard launch, lower top speed', band: '$2.8k – 112k', dealers: 'Nicosia and new districts',
    palette: ['#9bb53a', '#f3f4ef', '#2c4a52', '#e3b5a4', '#7fb7d9', '#3c3c3c'],
    names: ['olive', 'pearl', 'slate', 'clay', 'sky', 'graphite'],
    cue: 'Closed smooth nose, one light bar across the front and the rear, glass roof as a dark band. Lamps: one continuous bar.',
    models: [
      m('Kokki', 'Electric micro', 'elaia-kokki', null, [3.4, 1.6], 36, 2800, 'Silent dart for old-town alleys.'),
      m('Lumo', 'EV hatch', 'elaia-lumo', null, [4.2, 1.85], 47, 10500, 'Fastest off the line in its class.'),
      m('Aura', 'EV sports saloon', 'elaia-aura', null, [4.7, 1.9], 55, 34000, 'Launches like a supercar, hums like a fridge.'),
      m('Astrapi', 'EV performance coupé', 'elaia-astrapi', null, [4.6, 1.95], 62, 112000, 'Lightning, quite literally.'),
    ],
  },
  {
    name: 'Ostro', tag: 'Hypercars',
    identity: 'Named after the southern wind; a hidden atelier building a handful of cars a year. Values: speed, legend.',
    segment: 'The final goal of the career', band: '$260k – 390k', dealers: 'One, hidden at the end of the Akamas dirt track',
    palette: ['#0b0b0d', '#c9a227', '#7a0e14', '#e8e6e1', '#1e3d6b', '#3f3f44'],
    names: ['gloss black', 'gold', 'oxblood', 'bone', 'midnight', 'gunmetal'],
    cue: 'Teardrop canopy, long twin rear fins, gold pinstripe, very wide rear arches. Lamps: four small pinpoints.',
    models: [
      m('Libeccio', 'Hypercar', 'ostro-libeccio', null, [4.6, 2.05], 76, 260000, 'The wind you hear after it passes.'),
      m('Tramontana', 'Track hypercar', 'ostro-tramontana', null, [4.8, 2.05], 82, 390000, 'The fastest thing on the island.'),
    ],
  },
];

/** Pre-owned cars of the used lot (no maker's dealer). */
export const USED = [
  { brand: 'Used lot', n: 'Meridian Corsa (pre-owned)', body: 'Saloon', top: T.sedan.maxSpeed, price: 5000, isNew: false, extra: 'wear 0.97' },
  { brand: 'Used lot', n: 'Halcyon Vela (pre-owned)', body: 'Sports coupé', top: T.sports.maxSpeed, price: 22000, isNew: false, extra: 'wear 0.9' },
];

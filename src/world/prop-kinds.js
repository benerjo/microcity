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
 * Kinds of street props and their tunables (world/props.js): OSM benches, waste baskets
 * and bollards, and the street furniture of street-layout.js. Pure data.
 */

/** Per kind. mass (kg); breakSpeed: closing speed (m/s) that tears it off; kept: fraction
 * of its speed a car keeps when it tears it off (on top of the impulse); wall: below
 * breakSpeed the car bounces off (else it is just held back); airDrag (1/s): horizontal
 * slowdown while it flies (light props tumble and catch the air).
 * Breakaway kinds (lamp posts) are torn off by any race or police car, not only the
 * player; they then lie as debris without collision. maxCarLoss caps the speed (m/s) a
 * car is felt to lose (its damage); yawKick: spin given to the car per m/s of impact. */
export const PROP_KINDS = {
  bench: {
    mass: 110, breakSpeed: 2, kept: 0.88, wall: false, restitution: 0.35,
    liftPerSpeed: 0.28, maxLift: 9, spinPerSpeed: 0.35, slideDecel: 7, knocksPeople: true,
    halfWidth: 0.275,
  },
  bin: {
    // Knocked ~15-25 m by a car at 90 km/h: a soft hit, a low hop, drag in the air and
    // tumbling on the ground.
    mass: 12, breakSpeed: 0.3, kept: 0.995, wall: false, restitution: 0.1,
    liftPerSpeed: 0.12, maxLift: 3, spinPerSpeed: 0.9, slideDecel: 12, airDrag: 1.2, knocksPeople: false,
    halfLength: 0.25, halfWidth: 0.25,
  },
  bollard: {
    mass: 90, breakSpeed: 16, kept: 0.55, wall: true, wallRestitution: 0.2, restitution: 0.15,
    liftPerSpeed: 0.06, maxLift: 2, spinPerSpeed: 0.5, slideDecel: 11, knocksPeople: true,
    halfLength: 0.13, halfWidth: 0.13,
  },
  // Lamp posts break away: below ~18 km/h the car bounces off; above, the lamp falls and
  // the car keeps ~65 % of its speed (the impulse, then `kept`), ~5 % damage at most.
  // The pole drags on the ground: it lies a few meters from its base.
  lamp: {
    mass: 150, breakSpeed: 5, kept: 0.72, wall: true, wallRestitution: 0.15, restitution: 0.1,
    liftPerSpeed: 0, maxLift: 0, spinPerSpeed: 0.3, slideDecel: 80, knocksPeople: false,
    breakaway: true, maxCarLoss: 10, yawKick: 0.02, halfLength: 0.15, halfWidth: 0.15,
  },
  // Parked cars (world/scenery.js): heavy, brakes on, pushed by any car that hits them
  // (the impulse alone slows the hitting car); size from the scenery (by vehicle type).
  parked: {
    mass: 1150, breakSpeed: 0.01, kept: 1, wall: false, restitution: 0.25,
    liftPerSpeed: 0, maxLift: 0, spinPerSpeed: 0.04, slideDecel: 7, knocksPeople: true,
    halfLength: 2.1, halfWidth: 0.9,
  },
  // Café terraces (world/scenery.js): a light table (its umbrella goes with it, folded
  // once knocked over) and its chairs, sent flying by any car; they catch the air.
  cafe_table: {
    mass: 22, breakSpeed: 0.3, kept: 0.985, wall: false, restitution: 0.2,
    liftPerSpeed: 0.2, maxLift: 5, spinPerSpeed: 0.8, slideDecel: 9, airDrag: 0.9, knocksPeople: false,
    halfLength: 0.42, halfWidth: 0.42,
  },
  cafe_chair: {
    mass: 5, breakSpeed: 0.2, kept: 0.997, wall: false, restitution: 0.15,
    liftPerSpeed: 0.25, maxLift: 6, spinPerSpeed: 1.2, slideDecel: 10, airDrag: 1.4, knocksPeople: false,
    halfLength: 0.21, halfWidth: 0.21,
  },
  // Fishing boats pulled up on the beaches (world/boats.js): heavy, slide in the sand.
  boat: {
    mass: 350, breakSpeed: 0.01, kept: 1, wall: false, restitution: 0.2,
    liftPerSpeed: 0, maxLift: 0, spinPerSpeed: 0.08, slideDecel: 9, knocksPeople: true,
    halfLength: 2.75, halfWidth: 1,
  },
  // Market stalls (world/market.js): a trestle table under an awning, knocked over and
  // pushed by any car; size from the market.
  stall: {
    mass: 70, breakSpeed: 0.5, kept: 0.93, wall: false, restitution: 0.2,
    liftPerSpeed: 0.12, maxLift: 3, spinPerSpeed: 0.5, slideDecel: 8, airDrag: 0.6, knocksPeople: true,
    halfLength: 1.3, halfWidth: 0.9,
  },
  // Set in concrete, never torn off; a car bounces off as off a wall whatever its speed.
  stop_sign: { ...fixed(0.1) },
  flagpole: { ...fixed(0.12) },
  signal: { ...fixed(0.16) },
  beacon: { ...fixed(0.11) },
  // Power line supports (drawn by render/power-render.js): a lattice pylon's footing never
  // moves; a wooden or concrete pole breaks away like a lamp post (heavier: the car keeps
  // ~60 % of its speed), falls along the car's way and its cables come down with it.
  power_tower: { ...fixed(1.6), power: true },
  power_pole: {
    mass: 260, breakSpeed: 6, kept: 0.8, wall: true, wallRestitution: 0.15, restitution: 0.1,
    liftPerSpeed: 0, maxLift: 0, spinPerSpeed: 0.2, slideDecel: 80, knocksPeople: false,
    breakaway: true, maxCarLoss: 12, yawKick: 0.02, halfLength: 0.18, halfWidth: 0.18, power: true,
  },
};

function fixed(half) {
  return {
    mass: 500, breakSpeed: Infinity, kept: 1, wall: true, fixed: true, wallRestitution: 0.15,
    restitution: 0.1, liftPerSpeed: 0, maxLift: 0, spinPerSpeed: 0, slideDecel: 20,
    knocksPeople: false, halfLength: half, halfWidth: half,
  };
}

export const PROP_CONFIG = {
  /** A car weighs this x its footprint (m²) in kg. */
  carMassPerM2: 150,
  gravity: 9.81,
  /** Bounce when landing (fraction of the falling speed). */
  landBounce: 0.3,
  /** Spin damping on the ground / in the air (1/s). */
  spinDamping: 5,
  airSpinDamping: 0.75,
  /** Below this speed on the ground a prop stops moving. */
  restSpeed: 0.15,
  /** A prop higher than this (m) flies over cars and people. */
  flyOverZ: 1.6,
  /** Benches face the nearest road or path within this distance (m). */
  faceRoadM: 15,
  /** Bench length per seat, and when seats are not tagged (m). */
  seatLength: 0.6,
  benchLengths: [1.5, 1.8, 2.0],
  /** Standing props are bucketed in cells this wide (m) for the contact tests. */
  cellM: 8,
  /** Wall contacts (collision.js). */
  tuning: { restitution: 0.3, wallFriction: 0.4, impactSpin: 0.25 },
};

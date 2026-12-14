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
 * One fixed step of everything that drives: the player, the race (rivals), pedestrians,
 * police and wanted level, traffic, collisions between cars, then the consequences
 * (crash heat, busted, escaped) and the player's effects and sound.
 */
import { cachedScenery } from '../world/scenery.js';
import { SCENERY_OPTIONS } from '../ui/settings.js';

/** Prop classes the scenery options turn off, per options object (a new one on change). */
let excludedFor = null;
let excludedSet = new Set();
function excludedProps(scenery) {
  if (scenery !== excludedFor) {
    excludedFor = scenery;
    excludedSet = new Set(SCENERY_OPTIONS.filter((o) => o.props && !scenery[o.key]).flatMap((o) => o.props));
  }
  return excludedSet;
}
import { stepPlayer } from '../entities/player.js';
import { IMPACT } from '../world/collision.js';

const NONE = Object.freeze([]);
/** Cars plus moving props, for pedestrian hits (reused). */
const withProps = [];

function bustPlayer(life, races, raceControls, onBusted) {
  const stars = life.wanted.stars;
  const lost = races?.bust();
  life.bust();
  const fine = onBusted ? onBusted(stars, lost ? races.active : null) : 0;
  raceControls.banner((lost ? 'BUSTED — race lost' : 'BUSTED') + (fine ? ` · fine $${fine}` : ''), 1.7, 'warn');
}

/**
 * Arrest only when the impact that caused maximum damage was a police car contact.
 * @param {any} life @param {any} races @param {any} raceControls @param {Function} onBusted
 * @param {any} hit @param {number} impact @param {number} before @param {number} after
 * @returns {boolean} whether the arrest started
 */
export function bustOnPoliceImpact(life, races, raceControls, onBusted, hit, impact, before, after) {
  if (!life.canBust || before >= 1 || after < 1 || !hit.other?.police || hit.strength <= 0 || hit.strength !== impact) return false;
  bustPlayer(life, races, raceControls, onBusted);
  return true;
}

/**
 * @param {{ input: any, car: any, dt: number, races: any, fleet: any, life: any, props?: any, birds?: any,
 *   scenery?: Record<string, boolean>, raceControls: any, world: any, effects: any, audio: any,
 *   onBusted?: (stars: number, active: any) => number, onEscaped?: (stars: number) => number,
 *   locked?: boolean, water?: any, recoverWater?: () => void }} g onBusted: pays the fine, returns it; onEscaped: rewards a police escape;
 *   locked: the player's keys do nothing (arrested: gameplay/arrest.js);
 *   scenery: the player's options (ui/settings.js): parked cars and pylons off = no props
 * @returns {number} strongest impact the player took (m/s)
 */
export function stepDriving({ input, car, dt, races, fleet, life, props, birds, scenery, raceControls, world, effects, audio, onBusted, onEscaped, locked = false, water = null, recoverWater = () => {} }) {
  const grid = world.obstacles;
  const roads = world.list('roads');
  let impact = stepPlayer(input, car, dt, grid, !!races?.frozen, locked);
  const rivals = races ? races.rivalCars : NONE;
  const race = races?.mode === 'racing' ? races.active : null;
  const peds = life.roadPeds();
  const others = fleet.gather(car, rivals, life.police.cars, peds);
  // Decks (bridges over roads) before the AI decides and pedestrians step.
  fleet.levels.update(roads);
  fleet.levels.assign(fleet.all);
  fleet.levels.assign(life.pedestrians.peds, true);
  fleet.levels.assign(life.pedestrians.spectators, true);
  recoverWater();
  if (!locked && input.actionPressed('horn')) {
    life.pedestrians.honk(car);
    audio.horn();
  }
  if (!locked) raceControls.update(races, car, dt, others); // arrested: no Enter / R on the card

  // Thrown benches and bollards hit pedestrians as cars do (counted for the driver who
  // threw them).
  let hitters = fleet.all;
  const thrown = props?.moving.length ? props.hitters() : NONE;
  if (thrown.length) {
    withProps.length = 0;
    for (const c of fleet.all) withProps.push(c);
    for (const p of thrown) withProps.push(p);
    hitters = withProps;
  }
  const ev = life.step(dt, { player: car, cars: hitters, others, roads, grid, race, water });
  fleet.traffic.suspended = race?.mode === 'closed';
  fleet.traffic.heavy = scenery?.heavyTraffic !== false;
  fleet.step(dt, { player: car, rivals: races ? races.rivalCars : NONE, police: life.police.cars, peds, roads, grid });
  life.crash(fleet.playerHit, car);
  let propImpact = 0;
  if (props) {
    const points = world.list('points');
    // Street furniture and parked cars (world/scenery.js) join the OSM props.
    if (scenery) props.exclude(excludedProps(scenery));
    props.sync(points, roads, cachedScenery(points, roads, world.list('areas'), world.list('buildings'), world.list('lines')).furniture);
    propImpact = props.step(dt, fleet.all, grid, car);
    if (props.lampsDown) life.lampsDown(props.lampsDown);
  }
  // Pigeons take off when cars come by (world/birds.js).
  birds?.step(dt, fleet.all, car, world.list('points'), world.list('areas'));

  if (ev.busted) {
    bustPlayer(life, races, raceControls, onBusted);
  } else if (ev.escaped) {
    if (onEscaped) onEscaped(ev.escapedStars);
    else raceControls.flash('You lost the police', 2);
  }

  let at = IMPACT;
  const hit = fleet.playerHit;
  if (hit.strength > impact) { impact = hit.strength; at = hit; }
  if (propImpact > impact) { impact = propImpact; at = props.playerHit; }
  effects.update(car, dt, impact, at);
  audio.update(car, impact);
  audio.siren(life.police.state.nearestChase);
  return impact;
}

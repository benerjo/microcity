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
 * Life in the streets around the player: pedestrians, police and the wanted level, with
 * the race rules that touch them. Street race: starting it gives a star, racing in sight
 * of the police adds heat (up to 3 stars), and the police cannot bust the player in the
 * first seconds after the finish. Closed roads: no police, no wanted level changes, no walking
 * pedestrians (spectators instead). No DOM.
 */
import { createPedestrians } from '../ai/pedestrians.js';
import { createPolice } from '../ai/police.js';
import { createWanted } from './wanted.js';
import { createRng } from '../core/rng.js';
import { drawPedestrians } from '../render/pedestrians-render.js';

export const LIFE_CONFIG = {
  /** A crash only counts once per this many seconds. */
  crashCooldownS: 1,
  /** Only hitting counts, not being hit: player speed towards the other car (m/s). */
  crashMinSpeed: 4,
  /** After a street race finish, the police cannot bust the player for this long (s):
   * time to get away after crossing the line. */
  finishGraceS: 5,
  pedSeed: 7331,
  policeSeed: 4242,
};

const NONE = Object.freeze([]);

/**
 * Heat a street race starts with (by its tier).
 * @param {{ tier?: number } | undefined} def @param {typeof import('./wanted.js').WANTED_CONFIG} config
 */
export function startHeat(def, config) {
  const byTier = config.streetRaceByTier;
  return byTier ? byTier[Math.min(byTier.length - 1, (def && def.tier) || 1)] : config.streetRace;
}

/**
 * @param {{ side: number, config?: typeof LIFE_CONFIG }} opts side: +1 right-hand traffic
 */
export function createStreetLife({ side, config = LIFE_CONFIG }) {
  const wanted = createWanted();
  const pedestrians = createPedestrians({ rng: createRng(config.pedSeed) });
  const police = createPolice({ rng: createRng(config.policeSeed), side });
  const roadPeds = [];
  const events = { busted: false, escaped: false, escapedStars: 0, star: false, pedHits: 0 };
  let spectatorsOf = NONE;
  let lastPhase = '';
  let crashCooldown = 0;
  let grace = 0;
  /** After a release from the police station: no heat either (s). */
  let released = 0;

  return {
    wanted,
    pedestrians,
    police,
    events,
    /** Whether an impact arrest is permitted at this point in the race/pursuit. */
    get canBust() { return grace <= 0 && !wanted.frozen && wanted.stars > 0; },

    /** Pedestrians on the carriageway, for AI drivers (refreshed by each call). */
    roadPeds() {
      return pedestrians.onRoad(roadPeds);
    },

    /**
     * @param {number} dt
     * @param {{ player: any, cars: any[], others: any[], roads: any[], grid: any, race: any, water?: any }} ctx
     *   cars: every car; others: cars + pedestrians on the road; race: the active race or null
     * @returns {typeof events}
     */
    step(dt, { player, cars, others, roads, grid, race, water = null }) {
      events.busted = events.escaped = events.star = false;
      events.escapedStars = 0;
      events.pedHits = 0;
      crashCooldown -= dt;
      const closed = race?.mode === 'closed';
      released = Math.max(0, released - dt);
      wanted.frozen = closed || released > 0;
      const spots = race?.spectators || NONE;
      if (spots !== spectatorsOf) { pedestrians.setSpectators(spots); spectatorsOf = spots; }
      const phase = race?.race ? race.race.phase : '';
      if (phase === 'running' && lastPhase === 'countdown' && race.mode === 'street') wanted.atLeast(startHeat(race.def, wanted.config));
      // Restarted (back to the countdown) out of sight of the police: a clean start.
      if (phase === 'countdown' && (lastPhase === 'running' || lastPhase === 'finished') && !police.state.seen) {
        wanted.clear();
        police.standDown();
      }
      if (phase === 'finished' && lastPhase === 'running' && !race.race.busted) grace = config.finishGraceS;
      lastPhase = phase;
      grace = Math.max(0, grace - dt);

      for (const hit of pedestrians.step(dt, { roads, grid, player, cars, ambient: !closed, water })) {
        // A thrown prop counts for the driver who threw it.
        if ((hit.car.thrownBy || hit.car) !== player) continue;
        events.pedHits++;
        wanted.pedestrianHit(police.state.seen);
      }
      if (!player) return events;
      const ps = police.step(dt, { roads, grid, player, wanted, enabled: !closed, others, canBust: grace <= 0 });
      const racing = race?.mode === 'street' && phase === 'running';
      const starsBeforeEscape = wanted.stars;
      const ev = wanted.step(dt, { seen: ps.seen, x: player.x, y: player.y, speed: player.speed, racing });
      events.escaped = ev === 'escaped';
      if (events.escaped) events.escapedStars = starsBeforeEscape;
      events.star = ev === 'star';
      events.busted = ps.busted;
      if (events.escaped) police.standDown();
      return events;
    },

    /** The player hit another car (fleet.playerHit): wanted level for crashes. */
    crash(hit, player) {
      if (!hit.other || crashCooldown > 0) return;
      const dx = hit.other.x - player.x, dy = hit.other.y - player.y;
      const towards = (player.vx * dx + player.vy * dy) / (Math.hypot(dx, dy) || 1);
      if (towards < config.crashMinSpeed) return;
      const before = wanted.heat;
      wanted.crash(hit.strength, !!hit.other.police, police.state.seen);
      if (wanted.heat > before) crashCooldown = config.crashCooldownS;
    },

    /** The player knocked down n lamp posts (props.lampsDown): a little heat. */
    lampsDown(n) {
      for (let i = 0; i < n; i++) wanted.lampDown(police.state.seen);
    },

    /** Busted: the police got the player; stars cleared, the police stand down. */
    bust() {
      wanted.clear();
      police.standDown();
    },

    /**
     * Released from the police station: no police around, and for `seconds` no heat
     * and no bust.
     */
    release(seconds) {
      police.clear();
      wanted.clear();
      released = seconds;
      grace = Math.max(grace, seconds);
    },

    /** Pedestrians and spectators, then police cars (camera transform applied); high:
     * those on raised decks. */
    draw(ctx, alpha, rect, now, high = false) {
      drawPedestrians(ctx, pedestrians.peds, alpha, rect, high);
      drawPedestrians(ctx, pedestrians.spectators, alpha, rect, high);
      police.draw(ctx, alpha, rect, now, high);
    },

    clear() {
      pedestrians.clear();
      police.clear();
      wanted.clear();
      spectatorsOf = NONE;
    },
  };
}

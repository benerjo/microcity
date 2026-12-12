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
 * Wanted level: a continuous "heat" whose integer part is the number of stars (0-5).
 * Offences add heat (more when a police car sees them) and are reported: the police
 * learn where the player is, as when they see the player; out of sight long enough (slower while still near
 * where they were last seen), the player escapes and the
 * stars are cleared. Pure (no DOM).
 */

export const WANTED_CONFIG = {
  maxStars: 5,
  /** Heat per second while seen speeding above speedingMs; while seen in a street race
   * (instead of speeding: a racer is always fast). */
  speedingMs: 22,
  speedingPerS: 0.15,
  racingPerS: 0.05,
  /** Speeding and racing alone never raise the heat past this many stars (crashes and
   * hit pedestrians still do). */
  drivingMaxStars: 3,
  /** Heat per event. Pedestrian hits have witnesses: they count unseen, half as much. */
  pedestrianHit: 1,
  policeCrash: 1,
  policeCrashMin: 2,
  civilianCrash: 0.25,
  civilianCrashMin: 4,
  /** Public property: a lamp post knocked down (doubled when seen), never past
   * drivingMaxStars on its own. */
  lampHit: 0.15,
  /** A street race starts with this much heat (one star)... */
  streetRace: 1,
  /** ...per race tier (index = tier): half a star (no star yet) for the first races. */
  streetRaceByTier: [1, 0.5, 1, 1],
  /** Unseen this long (s) = escaped: base + per star. */
  escapeBaseS: 6,
  escapePerStarS: 4,
  /** Hiding within searchM of where the police last saw the player counts this much. */
  searchM: 80,
  searchRate: 0.25,
  /** Heat below one star fades at this rate (per second). */
  coolPerS: 0.1,
};

export function createWanted(config = WANTED_CONFIG) {
  return {
    config,
    heat: 0,
    /** Seconds since a police car last saw the player (Infinity: never). */
    unseen: Infinity,
    /** Escape progress (s): unseen time, slower inside the search area. */
    hidden: 0,
    /** Where the police last saw the player. */
    lastX: 0,
    lastY: 0,
    /** Heat changes are ignored (closed-road race). */
    frozen: false,
    /** An offence happened since the last step: its place is reported to the police. */
    reported: false,

    get stars() {
      return Math.min(this.config.maxStars, Math.floor(this.heat));
    },
    /** Seconds left before escaping (while unseen with stars). */
    get escapeIn() {
      return Math.max(0, this.escapeTime - this.hidden);
    },
    get escapeTime() {
      return this.config.escapeBaseS + this.config.escapePerStarS * this.stars;
    },

    /** Add heat (capped below maxStars + 1). */
    add(amount) {
      if (this.frozen || amount <= 0) return;
      this.heat = Math.min(this.config.maxStars + 0.99, this.heat + amount);
      this.reported = true;
    },

    /** Add heat, but not past `maxStars` stars (heat already above is kept). */
    addUpTo(amount, maxStars) {
      const cap = maxStars + 0.99;
      if (this.heat >= cap) return;
      this.add(Math.min(amount, cap - this.heat));
    },

    /** At least this many stars. */
    atLeast(stars) {
      if (this.frozen || this.heat >= stars) return;
      this.heat = stars;
      this.reported = true;
    },

    clear() {
      this.heat = 0;
      this.unseen = Infinity;
      this.hidden = 0;
    },

    /**
     * One fixed step.
     * @param {number} dt
     * @param {{ seen: boolean, x: number, y: number, speed: number, racing: boolean }} s
     *   seen: some police car sees the player now; racing: in a street race now
     * @returns {null | 'escaped' | 'star'} escaped, or a star gained this step
     */
    step(dt, { seen, x, y, speed, racing }) {
      const before = this.stars;
      if (this.reported) {
        this.reported = false;
        this.unseen = 0;
        this.hidden = 0;
        this.lastX = x;
        this.lastY = y;
      }
      if (seen) {
        this.unseen = 0;
        this.hidden = 0;
        this.lastX = x;
        this.lastY = y;
        if (racing) this.addUpTo(config.racingPerS * dt, config.drivingMaxStars);
        else if (Math.abs(speed) > config.speedingMs) this.addUpTo(config.speedingPerS * dt, config.drivingMaxStars);
        this.reported = false; // seen: the position is already known
      } else {
        this.unseen += dt;
        const far = Math.hypot(x - this.lastX, y - this.lastY) > config.searchM;
        this.hidden += far ? dt : dt * config.searchRate;
      }
      if (this.stars === 0) {
        this.heat = Math.max(0, this.heat - config.coolPerS * dt);
        return null;
      }
      if (!seen && this.hidden >= this.escapeTime) {
        this.heat = 0;
        this.hidden = 0;
        return 'escaped';
      }
      return this.stars > before ? 'star' : null;
    },

    /** Offences. `seen`: a police car saw it. */
    pedestrianHit(seen) {
      this.add(this.config.pedestrianHit * (seen ? 1 : 0.5));
    },
    lampDown(seen) {
      this.addUpTo(this.config.lampHit * (seen ? 2 : 1), this.config.drivingMaxStars);
    },
    crash(strength, police, seen) {
      if (police && strength >= this.config.policeCrashMin) this.add(this.config.policeCrash);
      else if (!police && strength >= this.config.civilianCrashMin) this.add(this.config.civilianCrash * (seen ? 2 : 1));
    },
  };
}

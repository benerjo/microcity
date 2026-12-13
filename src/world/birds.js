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
 * Pigeons (pure, no DOM): small flocks pecking on squares and pavements, which take off
 * when a car comes close, fly away from it, circle and land again near their spot.
 * Anchors: one public bench in `benchShare` and every pedestrian square; a flock is
 * only alive within `activeM` of the player (made when the player comes near, dropped
 * when far), so the cost does not grow with the map. Seeded by the anchor: a flock is
 * the same each time it comes back.
 */
import { createRng } from '../core/rng.js';
import { hashId } from './props.js';

export const BIRD_CONFIG = {
  benchShare: 0.25,
  flock: [4, 9],
  /** Birds stand within this radius of their anchor (m). */
  spreadM: 3,
  activeM: 160,
  /** A car closer than scareM moving faster than scareSpeed (or closer than panicM at
   * any speed) scares the flock. */
  scareM: 11,
  scareSpeed: 1.5,
  panicM: 4,
  flySpeed: [7, 10],
  climb: 3.5,
  cruiseZ: [6, 12],
  flyS: [3, 5.5],
  /** Landing: glide speed (m/s) towards a spot within spreadM of the anchor. */
  landSpeed: 5,
  walkSpeed: 0.35,
};

/** Flock anchors of the world's lists (cached by list identity). */
let anchorsFor = { points: null, areas: null, list: [] };

function anchorsOf(points, areas, config) {
  if (anchorsFor.points === points && anchorsFor.areas === areas) return anchorsFor.list;
  const list = [];
  for (const f of points) {
    if (f.cls === 'bench' && (hashId(f.id) % 1000) / 1000 < config.benchShare) list.push({ id: f.id, x: f.x, y: f.y });
  }
  for (const a of areas) {
    if (a.cls !== 'pedestrian') continue;
    const b = a.bbox;
    list.push({ id: a.id, x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });
  }
  anchorsFor = { points, areas, list };
  return list;
}

/** @param {typeof BIRD_CONFIG} [config] */
export function createBirds(config = BIRD_CONFIG) {
  /** Live flocks by anchor id. */
  const flocks = new Map();
  /** Every live bird (for drawing), rebuilt when flocks come and go. */
  const birds = [];

  function spawn(anchor) {
    const rng = createRng(hashId(anchor.id));
    const n = config.flock[0] + Math.floor(rng.next() * (config.flock[1] - config.flock[0] + 1));
    const flock = { anchor, rng, birds: [] };
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(0.3, config.spreadM);
      const x = anchor.x + Math.cos(a) * r, y = anchor.y + Math.sin(a) * r;
      flock.birds.push({
        x, y, z: 0, prevX: x, prevY: y, prevZ: 0, vx: 0, vy: 0, vz: 0,
        angle: rng.range(0, Math.PI * 2), flying: false, timer: 0, tx: x, ty: y,
        phase: rng.range(0, 10), walk: rng.range(0, 3),
      });
    }
    return flock;
  }

  function rebuild() {
    birds.length = 0;
    for (const f of flocks.values()) for (const b of f.birds) birds.push(b);
  }

  function scare(flock, car) {
    const rng = flock.rng;
    for (const b of flock.birds) {
      if (b.flying) continue;
      let dx = b.x - car.x, dy = b.y - car.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      // Away from the car, and along its way, fanned out.
      const a = Math.atan2(dy + (car.vy || 0) * 0.05, dx + (car.vx || 0) * 0.05) + rng.range(-0.6, 0.6);
      const v = rng.range(config.flySpeed[0], config.flySpeed[1]);
      b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = config.climb;
      b.flying = true;
      b.timer = rng.range(config.flyS[0], config.flyS[1]);
      b.cruise = rng.range(config.cruiseZ[0], config.cruiseZ[1]);
      b.angle = a;
    }
  }

  function stepBird(b, flock, dt) {
    b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
    b.phase += dt;
    if (!b.flying) {
      // Pecking walk around the spot.
      b.walk -= dt;
      if (b.walk < 0) {
        b.walk = flock.rng.range(1, 4);
        b.angle += flock.rng.range(-1.5, 1.5);
      }
      const ax = flock.anchor.x - b.x, ay = flock.anchor.y - b.y;
      if (ax * ax + ay * ay > config.spreadM * config.spreadM) b.angle = Math.atan2(ay, ax);
      const step = b.walk > 0.6 ? config.walkSpeed * dt : 0;
      b.x += Math.cos(b.angle) * step;
      b.y += Math.sin(b.angle) * step;
      return;
    }
    b.timer -= dt;
    if (b.timer > 0) {
      // Climb to cruise height, curve a little.
      b.vz = b.z < b.cruise ? config.climb : 0;
      const turn = 0.5 * dt;
      const c = Math.cos(turn), s = Math.sin(turn);
      const vx = b.vx * c - b.vy * s;
      b.vy = b.vx * s + b.vy * c;
      b.vx = vx;
      b.tx = flock.anchor.x + flock.rng.range(-config.spreadM, config.spreadM);
      b.ty = flock.anchor.y + flock.rng.range(-config.spreadM, config.spreadM);
    } else {
      // Glide back down onto a spot near the anchor.
      const dx = b.tx - b.x, dy = b.ty - b.y;
      const d = Math.hypot(dx, dy);
      const v = Math.min(config.landSpeed, d / 0.5 + 0.5);
      b.vx = (dx / (d || 1)) * v;
      b.vy = (dy / (d || 1)) * v;
      b.vz = -Math.min(b.z, 2.5);
      if (d < 0.3 && b.z < 0.1) {
        b.flying = false; b.z = 0; b.vx = b.vy = b.vz = 0; b.walk = 1;
        return;
      }
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z = Math.max(0, b.z + b.vz * dt);
    if (Math.hypot(b.vx, b.vy) > 0.5) b.angle = Math.atan2(b.vy, b.vx);
  }

  return {
    birds,
    /** Live flocks (tests). */
    get flockCount() { return flocks.size; },

    /**
     * One step: flocks near the player come and go, cars scare them, birds move.
     * @param {number} dt @param {any[]} cars @param {any} player (x, y) the flocks live around
     * @param {any[]} points world.list('points') @param {any[]} areas world.list('areas')
     */
    step(dt, cars, player, points, areas) {
      if (!player) return;
      const R = config.activeM;
      let changed = false;
      for (const a of anchorsOf(points, areas, config)) {
        const near = Math.abs(a.x - player.x) < R && Math.abs(a.y - player.y) < R;
        if (near && !flocks.has(a.id)) { flocks.set(a.id, spawn(a)); changed = true; }
      }
      for (const id of flocks.keys()) {
        const f = flocks.get(id);
        if (Math.abs(f.anchor.x - player.x) > R * 1.3 || Math.abs(f.anchor.y - player.y) > R * 1.3) {
          flocks.delete(id);
          changed = true;
        }
      }
      if (changed) rebuild();
      for (const f of flocks.values()) {
        const ax = f.anchor.x, ay = f.anchor.y;
        for (const car of cars) {
          const dx = car.x - ax, dy = car.y - ay;
          const reach = config.scareM + config.spreadM;
          if (dx * dx + dy * dy > reach * reach) continue;
          const speed = Math.hypot(car.vx || 0, car.vy || 0);
          const d = Math.hypot(dx, dy);
          if (speed > config.scareSpeed || d < config.panicM + config.spreadM) { scare(f, car); break; }
        }
        for (const b of f.birds) stepBird(b, f, dt);
      }
    },

    clear() {
      flocks.clear();
      birds.length = 0;
    },
  };
}

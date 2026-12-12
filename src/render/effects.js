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
 * Visual effects driven by the player's car: skid marks (ring buffer of segments that
 * fade out), tire smoke, impact sparks and camera shake. update() runs in the fixed
 * simulation step, draw() in the render step. No DOM; no allocation per frame (fixed
 * pools).
 */
import { createRng } from '../core/rng.js';

export const EFFECTS_CONFIG = {
  skid: {
    max: 2000,          // segments kept
    slip: 2.2,          // m/s of sideways speed that starts marks
    brakeSpeed: 6,      // braking hard above this speed leaves marks
    minSpeed: 2,
    step: 0.35,         // m between two segments of a mark
    life: 25,           // s before a mark has faded out
    width: 0.28,
    alpha: 0.42,
  },
  smoke: { max: 160, slip: 4, rate: 40, life: 1.1, size: 0.7, grow: 2.2, alpha: 0.28 },
  sparks: { max: 160, minImpact: 3, perMps: 2.2, life: 0.35, speed: 9 },
  shake: { perMps: 0.05, max: 1.4, decay: 7 },
};

/** Wheel positions in the car frame (fraction of half length / half width). */
const REAR = -0.62;
const FRONT = 0.6;
const SIDE = 0.78;

/** @param {typeof EFFECTS_CONFIG} [cfg] */
export function createEffects(cfg = EFFECTS_CONFIG, seed = 7) {
  const rng = createRng(seed);
  // Skid segments: x1, y1, x2, y2, birth time.
  const skids = new Float32Array(cfg.skid.max * 5);
  let skidHead = 0;
  let skidCount = 0;
  // Last mark point per wheel (rear left, rear right, front left, front right), NaN = none.
  const wheels = new Float64Array(8).fill(NaN);
  // Particles: x, y, vx, vy, age, life, size, kind (0 smoke, 1 spark).
  const P = 8;
  const smoke = new Float32Array(cfg.smoke.max * P);
  const sparks = new Float32Array(cfg.sparks.max * P);
  let smokeHead = 0;
  let sparkHead = 0;
  let smokeDebt = 0;
  let time = 0;
  const shake = { amount: 0, x: 0, y: 0 };

  function addSkid(x1, y1, x2, y2) {
    const o = skidHead * 5;
    skids[o] = x1; skids[o + 1] = y1; skids[o + 2] = x2; skids[o + 3] = y2; skids[o + 4] = time;
    skidHead = (skidHead + 1) % cfg.skid.max;
    skidCount = Math.min(skidCount + 1, cfg.skid.max);
  }

  function emit(pool, head, max, x, y, vx, vy, life, size) {
    const o = head * P;
    pool[o] = x; pool[o + 1] = y; pool[o + 2] = vx; pool[o + 3] = vy;
    pool[o + 4] = 0; pool[o + 5] = life; pool[o + 6] = size;
    return (head + 1) % max;
  }

  function stepPool(pool, max, dt, drag) {
    for (let i = 0; i < max; i++) {
      const o = i * P;
      if (pool[o + 5] <= 0) continue;
      pool[o + 4] += dt;
      if (pool[o + 4] >= pool[o + 5]) { pool[o + 5] = 0; continue; }
      const k = Math.exp(-drag * dt);
      pool[o + 2] *= k; pool[o + 3] *= k;
      pool[o + 0] += pool[o + 2] * dt;
      pool[o + 1] += pool[o + 3] * dt;
    }
  }

  return {
    shake,
    get skidCount() { return skidCount; },
    get time() { return time; },

    /**
     * @param {any} car player vehicle (or null)
     * @param {number} dt
     * @param {number} impact impact strength this step (m/s), 0 if none
     * @param {{ x: number, y: number, nx: number, ny: number }} impactAt
     */
    update(car, dt, impact = 0, impactAt = null) {
      time += dt;
      stepPool(smoke, cfg.smoke.max, dt, 1.5);
      stepPool(sparks, cfg.sparks.max, dt, 4);
      shake.amount *= Math.exp(-cfg.shake.decay * dt);
      shake.x = (rng.next() * 2 - 1) * shake.amount;
      shake.y = (rng.next() * 2 - 1) * shake.amount;
      if (!car) return;

      const S = cfg.skid;
      const speed = Math.hypot(car.vx, car.vy);
      const slip = Math.abs(car.slip);
      const braking = car.controls.brake > 0 && car.speed > S.brakeSpeed;
      const sliding = speed > S.minSpeed && (slip > S.slip || braking || (car.controls.handbrake && speed > S.brakeSpeed));
      const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
      for (let w = 0; w < 4; w++) {
        const front = w >= 2;
        // Front wheels only mark when braking hard (locked wheels).
        const marking = sliding && (!front || braking);
        const lx = (front ? FRONT : REAR) * car.halfLength;
        const ly = (w & 1 ? 1 : -1) * SIDE * car.halfWidth;
        const x = car.x + cos * lx - sin * ly;
        const y = car.y + sin * lx + cos * ly;
        if (!marking) { wheels[2 * w] = NaN; continue; }
        const px = wheels[2 * w], py = wheels[2 * w + 1];
        if (Number.isNaN(px)) { wheels[2 * w] = x; wheels[2 * w + 1] = y; continue; }
        if (Math.hypot(x - px, y - py) >= S.step) {
          addSkid(px, py, x, y);
          wheels[2 * w] = x; wheels[2 * w + 1] = y;
        }
      }

      const M = cfg.smoke;
      if (speed > S.minSpeed && slip > M.slip) {
        smokeDebt += M.rate * dt * Math.min(1, (slip - M.slip) / M.slip + 0.3);
        while (smokeDebt >= 1) {
          smokeDebt--;
          const side = rng.next() < 0.5 ? -1 : 1;
          const lx = REAR * car.halfLength, ly = side * SIDE * car.halfWidth;
          smokeHead = emit(smoke, smokeHead, M.max,
            car.x + cos * lx - sin * ly, car.y + sin * lx + cos * ly,
            car.vx * 0.2 + rng.range(-1, 1), car.vy * 0.2 + rng.range(-1, 1),
            M.life * rng.range(0.7, 1.2), M.size);
        }
      } else smokeDebt = 0;

      const K = cfg.sparks;
      if (impact > K.minImpact && impactAt) {
        const n = Math.min(40, Math.round(impact * K.perMps));
        for (let i = 0; i < n; i++) {
          // Sprayed along the wall (tangent) and back from it.
          const tx = -impactAt.ny, ty = impactAt.nx;
          const along = rng.range(-1, 1), back = rng.range(0.1, 0.8);
          const v = K.speed * rng.range(0.4, 1.2);
          sparkHead = emit(sparks, sparkHead, K.max, impactAt.x, impactAt.y,
            (tx * along + impactAt.nx * back) * v, (ty * along + impactAt.ny * back) * v,
            K.life * rng.range(0.5, 1.3), 0.12);
        }
      }
      if (impact > 0) shake.amount = Math.min(cfg.shake.max, shake.amount + impact * cfg.shake.perMps);
    },

    /** Skid marks: call right after the ground, under vehicles (camera transform applied). */
    drawSkids(ctx, rect) {
      const S = cfg.skid;
      ctx.lineCap = 'round';
      ctx.lineWidth = S.width;
      // Four fade buckets, one stroke each.
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        let any = false;
        for (let i = 0; i < skidCount; i++) {
          const o = i * 5;
          const age = (time - skids[o + 4]) / S.life;
          if (age >= 1 || Math.min(3, Math.floor(age * 4)) !== b) continue;
          const x1 = skids[o], y1 = skids[o + 1];
          if (x1 < rect.minX || x1 > rect.maxX || y1 < rect.minY || y1 > rect.maxY) continue;
          ctx.moveTo(x1, y1);
          ctx.lineTo(skids[o + 2], skids[o + 3]);
          any = true;
        }
        if (!any) continue;
        ctx.strokeStyle = `rgba(20, 20, 20, ${(S.alpha * (1 - b / 4)).toFixed(3)})`;
        ctx.stroke();
      }
    },

    /** Smoke and sparks: call after vehicles. */
    drawParticles(ctx) {
      const M = cfg.smoke;
      for (let i = 0; i < M.max; i++) {
        const o = i * P;
        if (smoke[o + 5] <= 0) continue;
        const t = smoke[o + 4] / smoke[o + 5];
        ctx.globalAlpha = M.alpha * (1 - t);
        ctx.fillStyle = '#d8d6d0';
        ctx.beginPath();
        ctx.arc(smoke[o], smoke[o + 1], smoke[o + 6] + M.grow * t, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffd860';
      ctx.lineWidth = 0.12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < cfg.sparks.max; i++) {
        const o = i * P;
        if (sparks[o + 5] <= 0) continue;
        ctx.moveTo(sparks[o], sparks[o + 1]);
        ctx.lineTo(sparks[o] - sparks[o + 2] * 0.04, sparks[o + 1] - sparks[o + 3] * 0.04);
      }
      ctx.stroke();
    },

    /** Number of live particles (smoke, sparks), for tests and debug. */
    live() {
      let s = 0, k = 0;
      for (let i = 0; i < cfg.smoke.max; i++) if (smoke[i * P + 5] > 0) s++;
      for (let i = 0; i < cfg.sparks.max; i++) if (sparks[i * P + 5] > 0) k++;
      return { smoke: s, sparks: k };
    },

    clear() {
      skidCount = 0; skidHead = 0;
      wheels.fill(NaN);
      smoke.fill(0); sparks.fill(0);
      shake.amount = 0;
    },
  };
}

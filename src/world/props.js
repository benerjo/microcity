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
 * Street props from OSM points that cars can knock over: public benches
 * (amenity=bench), waste baskets (amenity=waste_basket) and bollards (barrier=bollard);
 * and the street furniture of street-layout.js: lamp posts break away (the car keeps
 * most of its speed, the lamp lies on the ground as debris, without collision); stop
 * signs, traffic lights and zebra beacons never move: a car bounces off them as off a wall.
 * Kinds and tunables: prop-kinds.js.
 * A prop stands still until a car hits it:
 * - a bench is torn off: the car loses speed, the bench flies, spins, lands and slides;
 * - a waste basket barely slows the car and is knocked a few car lengths away;
 * - a bollard is anchored: below `breakSpeed` the car bounces off it as off a wall (an
 *   impact, with damage); above, it breaks off and the car loses a lot of speed.
 * A moving prop hits other props, cars, and (benches, bollards) pedestrians: it is handed
 * to them as a "car" (see pedestrians.js), and the hit counts for the driver who threw it.
 *
 * Lifetime: a prop lives as long as the chunk it lies in is loaded. When that chunk is
 * unloaded, it goes back to its OSM place if that point is still loaded, else it is
 * forgotten (it comes back whole with its chunk). Pure (no DOM).
 */
import { boxBoxPenetration } from './vehicle-contacts.js';
import { resolveVehicleCollisions } from './collision.js';
import { sameLevel } from './levels.js';

import { PROP_KINDS, PROP_CONFIG } from './prop-kinds.js';

export { PROP_KINDS, PROP_CONFIG };

/** Point classes (classify.js) that are props. */
export const PROP_CLASSES = new Set(Object.keys(PROP_KINDS));

/** Stable hash of an id (variety without randomness). */
export function hashId(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Facing angle of a bench at (x, y): its front (local +y) towards the nearest road or
 * path, or the OSM `direction` (compass degrees the sitter looks at).
 * @param {{ x: number, y: number, id: string, direction?: string }} f
 * @param {{ points: Float32Array, bbox: any }[]} roads
 * @returns {number} radians, the bench's long axis
 */
export function benchAngle(f, roads, config = PROP_CONFIG) {
  const deg = Number.parseFloat(f.direction || '');
  if (Number.isFinite(deg)) {
    const a = (deg * Math.PI) / 180; // front = (sin, -cos)
    return Math.atan2(-Math.cos(a), Math.sin(a)) - Math.PI / 2;
  }
  const R = config.faceRoadM;
  let best = R * R, fx = 0, fy = 0;
  for (const r of roads) {
    const b = r.bbox;
    if (f.x < b.minX - R || f.x > b.maxX + R || f.y < b.minY - R || f.y > b.maxY + R) continue;
    const p = r.points;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
      const l2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((f.x - ax) * ex + (f.y - ay) * ey) / l2));
      const dx = ax + ex * t - f.x, dy = ay + ey * t - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; fx = dx; fy = dy; }
    }
  }
  if (best < R * R && (fx || fy)) return Math.atan2(fy, fx) - Math.PI / 2;
  return ((hashId(f.id) % 360) * Math.PI) / 180;
}

/**
 * A prop body from an OSM point (cls bench, bin or bollard).
 * @param {{ id: string, cls: string, x: number, y: number, seats?: number }} f
 * @param {number} angle
 */
export function makeProp(f, angle, config = PROP_CONFIG) {
  const kind = PROP_KINDS[f.cls];
  const h = hashId(f.id);
  let halfLength = kind.halfLength;
  if (f.halfLength) halfLength = f.halfLength; // parked cars: by vehicle type
  if (f.cls === 'bench') {
    halfLength = (f.seats > 0 ? Math.min(3.6, Math.max(1, f.seats * config.seatLength))
      : config.benchLengths[h % config.benchLengths.length]) / 2;
  }
  return {
    id: f.id, cls: f.cls, kind, feature: f,
    homeX: f.x, homeY: f.y, homeAngle: angle,
    x: f.x, y: f.y, angle, prevX: f.x, prevY: f.y, prevAngle: angle,
    vx: 0, vy: 0, yawRate: 0, speed: 0,
    z: 0, vz: 0, prevZ: 0,
    halfLength, halfWidth: f.halfWidth || kind.halfWidth,
    level: 0,
    /** Marks a prop used as the hitting body (prop against prop). */
    prop: true,
    /** Torn off the ground (lies where it landed). */
    loose: false,
    moving: false,
    /** The car that threw it (a pedestrian hit counts for that driver). */
    thrownBy: null,
    tuning: config.tuning,
    variant: h,
  };
}

/** @param {typeof PROP_CONFIG} [config] */
const NO_CLASSES = new Set();

export function createProps(config = PROP_CONFIG) {
  /** @type {Map<string, ReturnType<typeof makeProp>>} */
  const byId = new Map();
  /** Every prop (rebuilt on change), the moving ones, and those that knock people down. */
  const list = [];
  const moving = [];
  const hitters = [];
  let syncedFor = null, syncedFurniture = null;
  /** Prop classes the player turned off (scenery options): never made. */
  let excluded = NO_CLASSES;
  /** Standing props by cell (rebuilt when one is added, removed or comes to rest). */
  const cells = new Map();
  let cellsDirty = true;
  const near = [];
  const pen = { nx: 0, ny: 0, depth: 0 };
  /** Speed the car lost in the last hit() (m/s): its impact strength. */
  let carLoss = 0;
  /** Strongest hit the player took from a prop this step. */
  const playerHit = { strength: 0, x: 0, y: 0, nx: 0, ny: 0 };
  let lampsDown = 0;

  const carMass = (c) => c.tuning.length * c.tuning.width * config.carMassPerM2;

  function rebuildList() {
    list.length = 0;
    for (const p of byId.values()) list.push(p);
    cellsDirty = true;
  }

  const cellKey = (ix, iy) => (ix + 1e5) * 2e5 + (iy + 1e5);

  function rebuildCells() {
    cells.clear();
    for (const p of list) {
      const k = cellKey(Math.floor(p.x / config.cellM), Math.floor(p.y / config.cellM));
      let c = cells.get(k);
      if (!c) cells.set(k, (c = []));
      c.push(p);
    }
    cellsDirty = false;
  }

  /** Standing props (not moving) within r of (x, y), in a shared array. */
  function standingNear(x, y, r) {
    if (cellsDirty) rebuildCells();
    near.length = 0;
    const C = config.cellM;
    const x0 = Math.floor((x - r) / C), x1 = Math.floor((x + r) / C);
    const y0 = Math.floor((y - r) / C), y1 = Math.floor((y + r) / C);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iy = y0; iy <= y1; iy++) {
        const c = cells.get(cellKey(ix, iy));
        if (c) for (const p of c) if (!p.moving) near.push(p);
      }
    }
    return near;
  }

  function wake(p) {
    if (!p.moving) { p.moving = true; moving.push(p); }
  }

  function reset(p) {
    p.x = p.prevX = p.homeX;
    p.y = p.prevY = p.homeY;
    p.angle = p.prevAngle = p.homeAngle;
    p.vx = p.vy = p.yawRate = p.speed = p.z = p.vz = p.prevZ = 0;
    p.loose = false;
    p.thrownBy = null;
    cellsDirty = true;
  }

  /**
   * Contact between a car (or a moving prop used as a body) and a prop: separate them
   * and exchange an impulse. Leaves the car's speed loss in carLoss.
   * @returns {number} closing speed (m/s), 0 if no contact
   */
  function hit(car, p, mCar) {
    carLoss = 0;
    // A fallen lamp lies on the ground: debris, no collision.
    if (p.loose && p.kind.breakaway) return 0;
    if (!sameLevel(car, p) || p.z > config.flyOverZ || car.z > config.flyOverZ) return 0;
    const r = car.halfLength + p.halfLength + 0.5;
    if (Math.abs(car.x - p.x) > r || Math.abs(car.y - p.y) > r) return 0;
    if (!boxBoxPenetration(car, p, pen)) return 0;
    const k = p.kind;
    const nx = pen.nx, ny = pen.ny; // from the car to the prop
    const vn = (p.vx - car.vx) * nx + (p.vy - car.vy) * ny;
    const tearing = !p.loose;
    if (tearing && -vn < k.breakSpeed) {
      // Anchored: the car is held back (bench) or bounces off it like a wall (bollard).
      car.x -= nx * pen.depth;
      car.y -= ny * pen.depth;
      const cn = car.vx * nx + car.vy * ny;
      if (cn <= 0) return 0;
      const back = k.wall ? 1 + k.wallRestitution : 1;
      car.vx -= cn * back * nx;
      car.vy -= cn * back * ny;
      if (k.wall) {
        carLoss = cn * back;
        car.yawRate = (car.yawRate || 0) + ((car.x - p.x) * ny - (car.y - p.y) * nx > 0 ? 1 : -1) * cn * 0.04;
      }
      return k.wall ? cn : 0;
    }
    const mp = k.mass;
    const total = mCar + mp;
    car.x -= nx * pen.depth * (mp / total);
    car.y -= ny * pen.depth * (mp / total);
    p.x += nx * pen.depth * (mCar / total);
    p.y += ny * pen.depth * (mCar / total);
    if (vn >= 0) return 0;
    const j = (-(1 + k.restitution) * vn) / (1 / mCar + 1 / mp);
    car.vx -= (j / mCar) * nx;
    car.vy -= (j / mCar) * ny;
    p.vx += (j / mp) * nx;
    p.vy += (j / mp) * ny;
    carLoss = j / mCar;
    if (tearing) {
      carLoss += Math.hypot(car.vx, car.vy) * (1 - k.kept);
      car.vx *= k.kept;
      car.vy *= k.kept;
      p.loose = true;
      p.thrownBy = car.prop ? car.thrownBy : car;
      // Breaking an anchored post off is at least as hard as bouncing off it.
      if (k.wall) carLoss = Math.max(carLoss, k.breakSpeed);
      if (k.maxCarLoss) carLoss = Math.min(carLoss, k.maxCarLoss);
      if (k.yawKick) car.yawRate = (car.yawRate || 0) + ((car.x - p.x) * ny - (car.y - p.y) * nx > 0 ? 1 : -1) * -vn * k.yawKick;
      // Falls along the car's way.
      p.fallAngle = Math.atan2(car.vy, car.vx);
    }
    const speed = -vn;
    p.vz = Math.max(p.vz, Math.min(k.maxLift, speed * k.liftPerSpeed));
    // Spin from the off-center push: the side of the prop the car is on.
    const side = (car.x - p.x) * Math.cos(p.angle) + (car.y - p.y) * Math.sin(p.angle);
    p.yawRate += (side >= 0 ? -1 : 1) * speed * k.spinPerSpeed;
    wake(p);
    return speed;
  }

  function integrate(p, dt, grid) {
    p.prevX = p.x; p.prevY = p.y; p.prevAngle = p.angle; p.prevZ = p.z;
    if (p.z > 0 || p.vz > 0) {
      p.vz -= config.gravity * dt;
      p.z += p.vz * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = -p.vz * config.landBounce;
        if (p.vz < 0.8) p.vz = 0;
      }
    }
    if (p.z > 0 && p.kind.airDrag) {
      const f = Math.exp(-p.kind.airDrag * dt);
      p.vx *= f; p.vy *= f;
    }
    const v = Math.hypot(p.vx, p.vy);
    if (p.z === 0 && v > 0) {
      const nv = Math.max(0, v - p.kind.slideDecel * dt);
      p.vx *= nv / v; p.vy *= nv / v;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.yawRate * dt;
    p.yawRate *= Math.exp(-(p.z === 0 ? config.spinDamping : config.airSpinDamping) * dt);
    if (grid && p.z < config.flyOverZ) resolveVehicleCollisions(p, grid, 2);
    p.speed = Math.hypot(p.vx, p.vy);
    if (p.z === 0 && p.vz === 0 && p.speed < config.restSpeed && Math.abs(p.yawRate) < 0.2) {
      p.vx = p.vy = p.yawRate = p.speed = 0;
      p.moving = false;
      cellsDirty = true;
      p.prevX = p.x; p.prevY = p.y; p.prevAngle = p.angle; p.prevZ = 0;
    }
  }

  return {
    list,
    moving,
    playerHit,
    config,
    /** Lamp posts the player knocked down in the last step (wanted level). */
    get lampsDown() { return lampsDown; },

    /** Moving props that knock pedestrians down (benches, bollards), refreshed per call. */
    hitters() {
      hitters.length = 0;
      for (const p of moving) if (p.kind.knocksPeople) hitters.push(p);
      return hitters;
    },

    /**
     * Add the props of newly loaded chunks (call each step: cheap when the point list
     * did not change). A prop already known (moved, its chunk reloaded) keeps its state.
     * @param {any[]} points world.list('points') @param {any[]} roads world.list('roads')
     * @param {any[]} [furniture] fixed street furniture (street-layout.js), with angles
     */
    sync(points, roads, furniture = null) {
      if (points === syncedFor && furniture === syncedFurniture) return;
      syncedFor = points;
      syncedFurniture = furniture;
      let added = false;
      if (furniture) {
        for (const f of furniture) {
          if (byId.has(f.id) || excluded.has(f.cls)) continue;
          byId.set(f.id, makeProp(f, f.angle, config));
          added = true;
        }
      }
      for (const f of points) {
        if (!PROP_CLASSES.has(f.cls) || byId.has(f.id) || excluded.has(f.cls)) continue;
        const angle = f.cls === 'bench' ? benchAngle(f, roads, config) : ((hashId(f.id) % 360) * Math.PI) / 180;
        byId.set(f.id, makeProp(f, angle, config));
        added = true;
      }
      if (added) rebuildList();
    },

    /**
     * A chunk was unloaded: props lying in its area go back to their place if their own
     * point is still loaded, else they are forgotten.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} area world rect
     * @param {(id: string) => boolean} loaded is this OSM point still in the world?
     */
    unloadArea(area, loaded) {
      let removed = false;
      for (const p of byId.values()) {
        if (p.x < area.minX || p.x >= area.maxX || p.y < area.minY || p.y >= area.maxY) continue;
        if (loaded(p.id)) { reset(p); continue; }
        byId.delete(p.id);
        removed = true;
      }
      if (removed) rebuildList();
      for (let i = moving.length - 1; i >= 0; i--) {
        const p = moving[i];
        if (!byId.has(p.id) || (p.x === p.homeX && p.y === p.homeY && !p.loose)) { p.moving = false; moving.splice(i, 1); }
      }
    },

    /**
     * One step: cars against props, moving props against props, then the moving ones
     * fly / slide / hit walls.
     * @param {number} dt @param {any[]} cars every car (player included) @param {any} grid
     * @param {any} [player]
     * @returns {number} strongest impact the player took from a prop (its speed loss, m/s)
     */
    step(dt, cars, grid, player = null) {
      playerHit.strength = 0;
      lampsDown = 0;
      const reach = 2.5;
      for (const car of cars) {
        if (car.pedestrian) continue;
        const m = carMass(car);
        const standing = standingNear(car.x, car.y, car.halfLength + reach);
        for (let i = 0, n = standing.length + moving.length; i < n; i++) {
          const p = i < standing.length ? standing[i] : moving[i - standing.length];
          // AI drivers cannot steer around a post in the middle of a street: standing
          // bollards and fixed furniture only stop the player. Lamp posts break away for
          // the race and police cars too (fair), not for the traffic.
          if (p.kind.wall && !p.loose && car !== player && !(p.kind.breakaway && !car.traffic)) continue;
          const wasUp = !p.loose;
          if (hit(car, p, m) > 0 && car === player && wasUp && p.loose && p.kind.breakaway) lampsDown++;
          if (car === player && carLoss > playerHit.strength) {
            playerHit.strength = carLoss;
            playerHit.x = p.x; playerHit.y = p.y;
            const d = Math.hypot(player.x - p.x, player.y - p.y) || 1;
            playerHit.nx = (player.x - p.x) / d; playerHit.ny = (player.y - p.y) / d;
          }
        }
      }
      // Moving props knock the others (the moving list may grow while iterating).
      for (let i = 0; i < moving.length; i++) {
        const a = moving[i];
        if (a.speed < 2 || a.kind.breakaway) continue;
        for (const p of standingNear(a.x, a.y, a.halfLength + reach)) if (p !== a) hit(a, p, a.kind.mass);
        for (let j = 0; j < moving.length; j++) if (j !== i) hit(a, moving[j], a.kind.mass);
      }
      for (const p of moving) integrate(p, dt, grid);
      for (let i = moving.length - 1; i >= 0; i--) if (!moving[i].moving) moving.splice(i, 1);
      return playerHit.strength;
    },

    /**
     * Turn prop classes off (removed now, never made again) or back on (made at the next
     * sync). Cheap when the set is the one already applied.
     * @param {Set<string>} classes
     */
    exclude(classes) {
      if (classes === excluded) return;
      excluded = classes;
      for (const [id, p] of byId) if (classes.has(p.cls)) byId.delete(id);
      for (let i = moving.length - 1; i >= 0; i--) if (classes.has(moving[i].cls)) moving.splice(i, 1);
      syncedFor = syncedFurniture = null;
      rebuildList();
    },

    clear() {
      byId.clear();
      list.length = 0;
      moving.length = 0;
      cells.clear();
      cellsDirty = true;
      syncedFor = syncedFurniture = null;
    },
  };
}

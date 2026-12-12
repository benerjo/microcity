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
 * Roundabouts (pure, no DOM): OSM draws a ring as a polygon of 8-20 nodes, often split
 * into several ways. Drawn as is, the ring shows its corners and its lane markings and
 * kerb lines zigzag. The parser hands its roads here: the roundabout ways of a chunk
 * are grouped by shared nodes, a circle is fitted to their vertices, and every segment
 * of the ring is resampled along that circle (the original nodes stay where they are,
 * so the joins with the arms and with the ways of the next chunk do not move).
 * The new vertices get synthetic node ids, unique per way, that no other way shares:
 * the road graph treats them as plain bends. A ring that is not round enough (an oval,
 * a turbo roundabout, a partial arc) is left as mapped.
 */

export const ROUNDABOUT_CONFIG = {
  /** Fitted radius range (m). */
  minR: 3,
  maxR: 90,
  /** Every vertex within this share of the radius from the circle (or minDevM). */
  maxDev: 0.12,
  minDevM: 0.6,
  /** The vertices must go round: no angular gap wider than this (rad). */
  maxGap: 2.2,
  /** Resampling step along the ring (rad) and the longest arc resampled (rad). */
  step: 0.12,
  maxArc: 1.8,
};

/**
 * Least-squares circle through points (Kasa fit).
 * @param {number[]} xs @param {number[]} ys
 * @returns {{ x: number, y: number, r: number } | null}
 */
export function fitCircle(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
  mx /= n; my /= n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (let i = 0; i < n; i++) {
    const u = xs[i] - mx, v = ys[i] - my;
    suu += u * u; svv += v * v; suv += u * v;
    suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9) return null;
  const a = (suuu + suvv) / 2, b = (svvv + svuu) / 2;
  const uc = (a * svv - b * suv) / det, vc = (b * suu - a * suv) / det;
  const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  return { x: mx + uc, y: my + vc, r };
}

/**
 * A round ring through these points, or null (see ROUNDABOUT_CONFIG).
 * @param {number[]} xs @param {number[]} ys
 */
export function ringCircle(xs, ys, config = ROUNDABOUT_CONFIG) {
  const c = fitCircle(xs, ys);
  if (!c || c.r < config.minR || c.r > config.maxR) return null;
  const tol = Math.max(config.minDevM, config.maxDev * c.r);
  const angles = [];
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - c.x, dy = ys[i] - c.y;
    if (Math.abs(Math.hypot(dx, dy) - c.r) > tol) return null;
    angles.push(Math.atan2(dy, dx));
  }
  angles.sort((a, b) => a - b);
  let gap = angles[0] + 2 * Math.PI - angles[angles.length - 1];
  for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i] - angles[i - 1]);
  return gap <= config.maxGap ? c : null;
}

/**
 * The roundabout ways (`roundabout`, with points and nodes) grouped by shared nodes.
 * @param {any[]} roads @returns {any[][]}
 */
export function ringGroups(roads) {
  const ring = roads.filter((r) => r.roundabout && r.nodes && r.points);
  const parent = ring.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const byNode = new Map();
  ring.forEach((r, i) => {
    for (const n of r.nodes) {
      const j = byNode.get(n);
      if (j === undefined) byNode.set(n, i); else parent[find(i)] = find(j);
    }
  });
  const groups = new Map();
  ring.forEach((r, i) => {
    const g = find(i);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r);
  });
  return [...groups.values()];
}

/** Distinct vertices of a group of ways (by node id). */
function vertices(ways) {
  const seen = new Set(), xs = [], ys = [];
  for (const r of ways) {
    for (let k = 0; k < r.nodes.length; k++) {
      if (seen.has(r.nodes[k])) continue;
      seen.add(r.nodes[k]);
      xs.push(r.points[2 * k]); ys.push(r.points[2 * k + 1]);
    }
  }
  return { xs, ys };
}

/**
 * Resamples the roundabout ways of a chunk along their fitted circle, in place
 * (points, nodes and bbox of each way).
 * @param {any[]} roads parsed roads
 * @returns {number} ways resampled
 */
export function smoothRoundabouts(roads, config = ROUNDABOUT_CONFIG) {
  let count = 0;
  for (const ways of ringGroups(roads)) {
    const { xs, ys } = vertices(ways);
    const c = ringCircle(xs, ys, config);
    if (!c) continue;
    for (const r of ways) if (resample(r, c, config)) count++;
  }
  return count;
}

function resample(r, c, config) {
  const p = r.points, n = r.nodes.length;
  const pts = [p[0], p[1]];
  const nodes = [r.nodes[0]];
  const base = Number(String(r.id).replace(/\D/g, '')) || 1;
  let added = 0;
  for (let k = 0; k + 1 < n; k++) {
    const ax = p[2 * k] - c.x, ay = p[2 * k + 1] - c.y;
    const bx = p[2 * k + 2] - c.x, by = p[2 * k + 3] - c.y;
    const ra = Math.hypot(ax, ay), rb = Math.hypot(bx, by);
    const ta = Math.atan2(ay, ax);
    let d = Math.atan2(by, bx) - ta;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    const steps = Math.abs(d) <= config.maxArc ? Math.ceil(Math.abs(d) / config.step) : 1;
    for (let s = 1; s < steps; s++) {
      const t = s / steps, a = ta + d * t, rr = ra + (rb - ra) * t;
      pts.push(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr);
      // Synthetic id: negative, unique per way and position (no other way has it).
      nodes.push(-(base * 4096 + ++added));
    }
    pts.push(p[2 * k + 2], p[2 * k + 3]);
    nodes.push(r.nodes[k + 1]);
  }
  if (!added) return false;
  r.points = new Float32Array(pts);
  r.nodes = nodes;
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < pts.length; i += 2) {
    b.minX = Math.min(b.minX, pts[i]); b.maxX = Math.max(b.maxX, pts[i]);
    b.minY = Math.min(b.minY, pts[i + 1]); b.maxY = Math.max(b.maxY, pts[i + 1]);
  }
  r.bbox = b;
  return true;
}

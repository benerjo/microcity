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
 * Static ground layer: areas (textured: ground-detail.js), water, roads (with manholes and
 * patches), barriers, tree shadows, drawn
 * with a cached Path2D per feature. Rendered into tiles by ground-tiles.js.
 * Must be called with the camera transform applied (units = meters).
 */

import { drawTreeShadows } from './trees.js';
import { cachedStreetLayout } from '../world/street-layout.js';
import { drawMarkings } from './markings-render.js';
import { drawRoadDetail, drawAreaTexture, drawBays } from './ground-detail.js';
import { cachedScenery, SCENERY_CONFIG } from '../world/scenery.js';
import { drawPowerShadows } from './power-render.js';
import { drawEnergy } from './energy-render.js';
import { drawPiers } from './boats-render.js';
import { drawRoadLayer, drawRaisedRoads } from './roads-render.js';
import { ringsPath, linePath, visible } from './ground-paths.js';

export { drawRaisedRoads };

export const STYLE = {
  background: '#77736b',
  areas: {
    landuse: '#6f6b63',
    grass: '#6c8f4e',
    park: '#5f8a48',
    pitch: '#4f8f55',
    forest: '#3f6b38',
    sand: '#c9b27c',
    parking: '#666569',
    pedestrian: '#8d877c',
    marketplace: '#958e82',
    water: '#3b6a94',
    sea: '#356592',
  },
  waterway: '#3b6a94',
  roadCasing: '#2c2c2e',
  sidewalk: '#9a948a',
  bridgeEdge: '#8d8a84',
  marking: 'rgba(236, 234, 222, 0.75)',
  tunnelEdge: 'rgba(30, 30, 32, 0.6)',
  /** One asphalt for every class: two greys met in seams and round patches at junctions
   * (the class shows in width, kerb lines and markings; the minimap colours it). */
  road: '#4d4d52',
  path: '#a39882',
  rail: '#3d3533',
  barrier: '#2a2622',
  /** Walls and fences are solid: a light core inside a dark edge reads on any ground. */
  barrierCore: { wall: '#d2c8b4', fence: '#c9c4b8', hedge: '#4f7f3c' },
  treeRow: 'rgba(48, 90, 40, 0.8)',
  building: '#b0a593',
  buildingEdge: '#6d655a',
  poi: '#e0b040',
};

/** Areas are drawn in this order (later on top). */
const AREA_ORDER = ['sea', 'landuse', 'grass', 'forest', 'park', 'pitch', 'sand', 'parking', 'pedestrian', 'marketplace', 'water'];
/** Solid barriers: core at least this wide (m), edge this much wider (m), and never
 * thinner on screen than these device pixels (they block the car: they must show). */
const BARRIER = { minCoreM: 0.4, edgeM: 0.25, minCorePx: 2, minEdgePx: 1.5 };



/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('../world/world.js').createWorld>} world
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
 * @param {{ showPois?: boolean, scenery?: Record<string, boolean> }} [opts] scenery: the
 *   player's options (ui/settings.js), streetDetail, powerLines and energy are baked here
 * @returns {number} number of features drawn
 */
export function drawGround(ctx, world, rect, opts = {}) {
  let drawn = 0;
  const detail = opts.scenery?.streetDetail !== false;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const areas = world.list('areas');
  for (const cls of AREA_ORDER) {
    for (const f of areas) {
      if (f.cls !== cls || !visible(f.bbox, rect)) continue;
      ctx.fillStyle = STYLE.areas[cls];
      const p = ringsPath(f);
      ctx.fill(p, 'evenodd');
      if (detail) drawAreaTexture(ctx, cls, p); // grass tufts, sand ripples (ground-detail.js)
      drawn++;
    }
  }

  // Substation yards and solar farms (energy-render.js).
  if (opts.scenery?.energy !== false) drawn += drawEnergy(ctx, areas, rect);

  // Car park bays (world/scenery.js), on the car park areas.
  const bays = cachedScenery(world.list('points'), world.list('roads'), areas, world.list('buildings'), world.list('lines')).bays;
  if (detail && bays.length) drawBays(ctx, bays, rect, SCENERY_CONFIG.bayW, SCENERY_CONFIG.bayD);

  const lines = world.list('lines');
  ctx.strokeStyle = STYLE.waterway;
  for (const f of lines) {
    if (f.cls !== 'waterway' || !visible(f.bbox, rect, f.width)) continue;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }
  // Piers and breakwaters over the water (boats-render.js).
  drawn += drawPiers(ctx, lines, areas, rect);

  // Roads layer by layer (lists are sorted by layer): bridges and footbridges are drawn
  // with their shadow over what passes below them.
  const roads = world.list('roads');
  for (let i = 0; i < roads.length;) {
    const layer = roads[i].layer;
    let j = i;
    while (j < roads.length && roads[j].layer === layer) j++;
    drawn += drawRoadLayer(ctx, roads, i, j, rect);
    // Manholes, patches and cracks, then crossings, stop lines and kerb lines on the
    // ground-level roads.
    if (layer === 0 && detail) drawRoadDetail(ctx, roads, rect);
    if (layer === 0) drawMarkings(ctx, cachedStreetLayout(world.list('points'), roads), rect, undefined, opts.scenery?.streetDetail !== false);
    i = j;
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);

  for (const f of lines) {
    if (f.cls === 'waterway' || f.cls === 'coastline' || f.cls === 'barrier' || f.cls === 'power' || f.cls === 'pier' || !visible(f.bbox, rect, f.width)) continue;
    ctx.strokeStyle = f.cls === 'rail' ? STYLE.rail : f.cls === 'tree_row' ? STYLE.treeRow : STYLE.barrier;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }

  if (opts.scenery?.powerLines !== false) drawPowerShadows(ctx, lines, rect);

  // Buildings cast no shadow on the ground (removed: a footprint stamped twice read as
  // two shadows and made the buildings look afloat); they are drawn above the vehicles.
  drawn += drawBarriers(ctx, lines, rect);

  const points = world.list('points');
  drawn += drawTreeShadows(ctx, points, rect); // crowns: trees.js, above the cars

  if (opts.showPois) {
    ctx.fillStyle = STYLE.poi;
    for (const f of points) {
      if (f.cls !== 'poi' || f.x < rect.minX - 1 || f.x > rect.maxX + 1 || f.y < rect.minY - 1 || f.y > rect.maxY + 1) continue;
      ctx.fillRect(f.x - 1, f.y - 1, 2, 2);
    }
  }

  return drawn;
}

/**
 * Walls, fences and hedges: solid for the car, so drawn to be seen (a light core in a
 * dark edge, a minimum on-screen width).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} lines @param {any} rect
 * @returns {number} features drawn
 */
function drawBarriers(ctx, lines, rect) {
  const pxPerM = Math.hypot(ctx.getTransform().a, ctx.getTransform().b) || 1;
  const core = (f) => Math.max(f.width, BARRIER.minCoreM, BARRIER.minCorePx / pxPerM);
  let drawn = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const f of lines) {
      if (f.cls !== 'barrier' || !visible(f.bbox, rect, f.width + 1)) continue;
      const c = core(f);
      if (pass === 0) {
        ctx.strokeStyle = STYLE.barrier;
        ctx.lineWidth = c + Math.max(BARRIER.edgeM, BARRIER.minEdgePx / pxPerM);
      } else {
        ctx.strokeStyle = f.kind === 'hedge' ? STYLE.barrierCore.hedge
          : f.kind === 'fence' || f.kind === 'guard_rail' ? STYLE.barrierCore.fence : STYLE.barrierCore.wall;
        ctx.lineWidth = c;
        drawn++;
      }
      ctx.stroke(linePath(f));
    }
  }
  return drawn;
}

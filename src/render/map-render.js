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
 * Drawing of the map screen (a light map: land, main roads, towns, points of interest,
 * the player, the waypoint and its straight line) and of the waypoint's direction arrow
 * around the player's car in the game view. Canvas 2D, CSS pixel units.
 */

export const MAP_STYLE = {
  sea: '#2c4d6b',
  /** Over the places never seen (map screen: travel goes only where you have been). */
  fog: 'rgba(38, 44, 52, 0.5)',
  land: '#e6dfcf',
  landEdge: '#cfc5ae',
  /** Main roads by rank (0 = motorway): color and width (px). Dark enough to read on
   * the beige land. */
  roads: [['#c8502a', 3.4], ['#d8742e', 2.8], ['#b88a2e', 2.2], ['#6f675a', 1.5]],
  roadCasing: 'rgba(50, 42, 30, 0.45)',
  /** The route of the race being driven. */
  route: '#ffd640',
  routeCasing: 'rgba(20, 20, 24, 0.85)',
  town: '#3a3a3a',
  race: '#ffd640',
  raceLocked: '#a9a9a9',
  tour: '#c88cff',
  garage: '#4696ff',
  myGarage: '#50c878',
  /** Police stations (M18): where a busted driver is taken. */
  police: '#3d5fa8',
  player: '#ff4030',
  waypoint: '#ff4fd8',
  /** Discovery career (M21): dealers, workshops (tuning shops), towns with places left. */
  dealer: '#e05a8a',
  workshop: '#2f6fd6',
  tuning: '#e07a2e',
  unknown: 'rgba(40, 40, 40, 0.45)',
};

const pt = { x: 0, y: 0 };
const pt2 = { x: 0, y: 0 };
const vr = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

/**
 * @param {CanvasRenderingContext2D} ctx base transform: CSS pixels
 * @param {ReturnType<import('../gameplay/world-map.js').createMapView>} view
 * @param {{ land: Float32Array | null, sea: Float32Array[], roads: { rank: number, points: Float32Array }[],
 *   towns: { x: number, y: number, label: string }[], pois: any[],
 *   player: { x: number, y: number, angle: number } | null,
 *   waypoint: { x: number, y: number } | null, hover: any, cursor: boolean, route?: any }} data
 *   route: the race being driven (race-route.js), drawn over the roads
 */
export function drawMap(ctx, view, data) {
  const { w, h } = view;
  ctx.fillStyle = data.land ? MAP_STYLE.sea : MAP_STYLE.land;
  ctx.fillRect(0, 0, w, h);
  view.rect(vr);

  if (data.land) {
    // Land: one path, filled even-odd, of the land chunk runs and the sea rings of the
    // coastal chunks (each a chunk rectangle, which cancels its land, then the land
    // inside it). One fill with exact edges: no seams between chunks, no outlines.
    ctx.fillStyle = MAP_STYLE.land;
    ctx.beginPath();
    const L = data.land;
    for (let i = 0; i < L.length; i += 4) {
      const x = L[i], y = L[i + 1], rw = L[i + 2], rh = L[i + 3];
      if (x > vr.maxX || x + rw < vr.minX || y > vr.maxY || y + rh < vr.minY) continue;
      view.toScreen(x, y, pt);
      ctx.rect(pt.x, pt.y, rw * view.scale, rh * view.scale);
    }
    for (const ring of data.sea) {
      // Rings are within one chunk: cull on the first point. A run cut by the view keeps
      // its rings (the margin covers a chunk), so the even-odd count stays right.
      if (ring[0] < vr.minX - 700 || ring[0] > vr.maxX + 700 || ring[1] < vr.minY - 700 || ring[1] > vr.maxY + 700) continue;
      for (let i = 0; i < ring.length; i += 2) {
        view.toScreen(ring[i], ring[i + 1], pt);
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }

  // Roads, minor first; secondary roads only once zoomed in a little.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let rank = MAP_STYLE.roads.length - 1; rank >= 0; rank--) {
    if (rank === 3 && view.scale < 0.012) continue;
    const [color, width] = MAP_STYLE.roads[rank];
    ctx.beginPath();
    for (const r of data.roads) {
      if (r.rank !== rank) continue;
      const p = r.points;
      let pen = false;
      for (let i = 0; i < p.length; i += 2) {
        view.toScreen(p[i], p[i + 1], pt);
        if (pen) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y);
        pen = true;
      }
    }
    ctx.strokeStyle = MAP_STYLE.roadCasing;
    ctx.lineWidth = width + 2;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  if (data.route) drawRoute(ctx, view, data.route);

  // Fog over what was never seen: the whole view minus the explored rectangles.
  if (data.seen) {
    ctx.fillStyle = MAP_STYLE.fog;
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    const S = data.seen;
    for (let i = 0; i < S.length; i += 4) {
      const x = S[i], y = S[i + 1], rw = S[i + 2], rh = S[i + 3];
      if (x > vr.maxX || x + rw < vr.minX || y > vr.maxY || y + rh < vr.minY) continue;
      view.toScreen(x, y, pt);
      ctx.rect(pt.x, pt.y, rw * view.scale, rh * view.scale);
    }
    ctx.fill('evenodd');
  }

  // Towns.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const t of data.towns) {
    view.toScreen(t.x, t.y, pt);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.strokeText(t.label, pt.x, pt.y - 22);
    ctx.fillStyle = MAP_STYLE.town;
    ctx.fillText(t.label, pt.x, pt.y - 22);
  }

  // Straight line from the player to the waypoint (as the crow flies, not a route).
  if (data.waypoint && data.player) {
    view.toScreen(data.player.x, data.player.y, pt);
    view.toScreen(data.waypoint.x, data.waypoint.y, pt2);
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = MAP_STYLE.waypoint;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt2.x, pt2.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const poi of data.pois) {
    view.toScreen(poi.x, poi.y, pt);
    if (pt.x < -20 || pt.y < -20 || pt.x > w + 20 || pt.y > h + 20) continue;
    drawPoi(ctx, poi, pt.x, pt.y, poi === data.hover);
  }

  if (data.waypoint) {
    view.toScreen(data.waypoint.x, data.waypoint.y, pt);
    drawPin(ctx, pt.x, pt.y);
  }

  if (data.player) {
    view.toScreen(data.player.x, data.player.y, pt);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(data.player.angle);
    ctx.fillStyle = MAP_STYLE.player;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (data.cursor) {
    // Keyboard cursor: a crosshair at the screen center.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 14, h / 2); ctx.lineTo(w / 2 - 4, h / 2);
    ctx.moveTo(w / 2 + 4, h / 2); ctx.lineTo(w / 2 + 14, h / 2);
    ctx.moveTo(w / 2, h / 2 - 14); ctx.lineTo(w / 2, h / 2 - 4);
    ctx.moveTo(w / 2, h / 2 + 4); ctx.lineTo(w / 2, h / 2 + 14);
    ctx.stroke();
  }
}

/**
 * A police station badge: a shield, centered on x, y, s high (map screen and minimap).
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawPoliceBadge(ctx, x, y, s) {
  const h = s / 2, w = s * 0.42;
  ctx.fillStyle = MAP_STYLE.police;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = Math.max(1, s / 12);
  ctx.beginPath();
  ctx.moveTo(x - w, y - h * 0.8);
  ctx.quadraticCurveTo(x, y - h * 1.15, x + w, y - h * 0.8);
  ctx.lineTo(x + w, y);
  ctx.quadraticCurveTo(x + w * 0.9, y + h * 0.7, x, y + h);
  ctx.quadraticCurveTo(x - w * 0.9, y + h * 0.7, x - w, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // A star in the middle.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  const r = s * 0.2;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y - h * 0.08 + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** A point of interest: race flag, tour flag, garage house or police station. */
function drawPoi(ctx, poi, x, y, hover) {
  const s = hover ? 1.35 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1b1b1b';
  if (poi.kind === 'police') {
    drawPoliceBadge(ctx, 0, 0, 18);
  } else if (poi.kind === 'garage') {
    ctx.fillStyle = poi.mine ? MAP_STYLE.myGarage : MAP_STYLE.garage;
    ctx.beginPath();
    ctx.moveTo(-7, 7); ctx.lineTo(-7, -1); ctx.lineTo(-9, -1); ctx.lineTo(0, -9);
    ctx.lineTo(9, -1); ctx.lineTo(7, -1); ctx.lineTo(7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (poi.kind === 'dealer') {
    // A car seen from above on a pink disc.
    ctx.fillStyle = MAP_STYLE.dealer;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(-3, -6, 6, 12, 2);
    ctx.fill();
  } else if (poi.kind === 'workshop') {
    // A wrench on a square.
    ctx.fillStyle = poi.tuning ? MAP_STYLE.tuning : MAP_STYLE.workshop;
    ctx.beginPath();
    ctx.roundRect(-8, -8, 16, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(-Math.PI / 4);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(0, -1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -3, 2.6, Math.PI * 0.25, Math.PI * 1.75, true);
    ctx.stroke();
  } else if (poi.kind === 'unknown') {
    // A faint question mark: something left to find in this town.
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = MAP_STYLE.unknown;
    ctx.fillText('?', 0, 18);
  } else {
    // Chequered flag on a disc.
    ctx.fillStyle = poi.kind === 'tour' ? MAP_STYLE.tour : poi.locked ? MAP_STYLE.raceLocked : MAP_STYLE.race;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1b1b1b';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) ctx.fillRect(-4 + i * 3, -4 + j * 3, 3, 3);
    ctx.fillRect(-5, -4, 1.2, 10);
  }
  ctx.restore();
}

/** Waypoint pin, its tip on the point. */
function drawPin(ctx, x, y) {
  ctx.fillStyle = MAP_STYLE.waypoint;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 4, y - 10, x - 10, y - 14, x - 10, y - 21);
  ctx.arc(x, y - 21, 10, Math.PI, 0);
  ctx.bezierCurveTo(x + 10, y - 14, x + 4, y - 10, x, y);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y - 21, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Waypoint direction in the game view: a chevron on a ring around the car pointing at
 * the waypoint (straight line), with the distance beyond it.
 * @param {CanvasRenderingContext2D} ctx base transform: CSS pixels
 * @param {number} cx @param {number} cy the car on screen
 * @param {number} angle direction to the waypoint @param {number} distM
 */
export function drawWaypointArrow(ctx, cx, cy, angle, distM) {
  const R = 52;
  const c = Math.cos(angle), s = Math.sin(angle);
  ctx.save();
  ctx.translate(cx + c * R, cy + s * R);
  ctx.rotate(angle);
  ctx.fillStyle = MAP_STYLE.waypoint;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-6, 8);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-6, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const label = distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${Math.round(distM / 10) * 10} m`;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.fillStyle = '#fff';
  const lx = cx + c * (R + 26), ly = cy + s * (R + 20);
  ctx.strokeText(label, lx, ly);
  ctx.fillText(label, lx, ly);
}

/** The race route: a yellow line on a dark casing, over the roads. */
function drawRoute(ctx, view, route) {
  const p = route.points;
  ctx.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    view.toScreen(p[i], p[i + 1], pt);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  if (route.loop) ctx.closePath();
  ctx.strokeStyle = MAP_STYLE.routeCasing;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = MAP_STYLE.route;
  ctx.lineWidth = 4;
  ctx.stroke();
}

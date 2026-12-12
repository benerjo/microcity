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
 * 2D camera in world meters. zoom = screen CSS pixels per meter.
 */

export const CAMERA_CONFIG = {
  minZoom: 0.4,
  maxZoom: 24,
  defaultZoom: 2,
  // Follow mode: visible height in meters goes from restView (standing) to fastView
  // (at fastSpeed), so the view is the same on any screen size.
  restView: 85,
  fastView: 170,
  fastSpeed: 35,
  /** Seconds of look-ahead in the direction of travel, capped at maxLookAhead meters. */
  lookAhead: 0.7,
  maxLookAhead: 35,
  followRate: 6,   // 1/s
  zoomRate: 1.5,   // 1/s
};

export function createCamera() {
  return {
    x: 0,
    y: 0,
    zoom: CAMERA_CONFIG.defaultZoom,
    /** Player zoom factors (settings): 1 = the views above, 2 = twice as close. */
    zoomRest: 1,
    zoomFast: 1,

    /** Apply the world transform to a context whose base transform maps CSS pixels. */
    apply(ctx, viewW, viewH) {
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.x, -this.y);
    },

    /** World-space rectangle visible on screen, grown by margin meters. */
    visibleRect(viewW, viewH, margin = 0, out = { minX: 0, minY: 0, maxX: 0, maxY: 0 }) {
      const hw = viewW / 2 / this.zoom + margin;
      const hh = viewH / 2 / this.zoom + margin;
      out.minX = this.x - hw;
      out.maxX = this.x + hw;
      out.minY = this.y - hh;
      out.maxY = this.y + hh;
      return out;
    },

    screenToWorld(sx, sy, viewW, viewH) {
      return { x: this.x + (sx - viewW / 2) / this.zoom, y: this.y + (sy - viewH / 2) / this.zoom };
    },

    /**
     * Smoothly follow a moving target, looking ahead and zooming out with speed.
     * @param {number} x @param {number} y target position
     * @param {number} vx @param {number} vy target velocity (m/s)
     * @param {number} viewH viewport height in CSS pixels
     * @param {number} dt seconds since last call
     */
    follow(x, y, vx, vy, viewH, dt) {
      const C = CAMERA_CONFIG;
      const speed = Math.hypot(vx, vy);
      let lx = vx * C.lookAhead;
      let ly = vy * C.lookAhead;
      const look = Math.hypot(lx, ly);
      if (look > C.maxLookAhead) {
        lx *= C.maxLookAhead / look;
        ly *= C.maxLookAhead / look;
      }
      const f = 1 - Math.exp(-C.followRate * dt);
      this.x += (x + lx - this.x) * f;
      this.y += (y + ly - this.y) * f;
      const t = Math.min(1, speed / C.fastSpeed);
      const view = C.restView / this.zoomRest + (C.fastView / this.zoomFast - C.restView / this.zoomRest) * t;
      const targetZoom = viewH / view;
      this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-C.zoomRate * dt));
    },

    /** Jump to a position and the resting zoom (no smoothing). */
    snapTo(x, y, viewH) {
      this.x = x;
      this.y = y;
      this.zoom = (viewH / CAMERA_CONFIG.restView) * this.zoomRest;
    },

    /** Multiply zoom by factor, clamped. */
    zoomBy(factor) {
      this.zoom = Math.min(CAMERA_CONFIG.maxZoom, Math.max(CAMERA_CONFIG.minZoom, this.zoom * factor));
    },
  };
}

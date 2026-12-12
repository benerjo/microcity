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
 * Free camera (debug key C, or no car yet): pan with the driving keys, zoom with the
 * mouse wheel or +/-.
 */

export const FREE_CAMERA_CONFIG = {
  /** Pan speed in screen pixels per second (x3 with Shift). */
  panSpeed: 700,
  zoomStep: 1.15,
};

/**
 * @param {{ canvas: HTMLCanvasElement, camera: any, input: any, active: () => boolean,
 *   config?: typeof FREE_CAMERA_CONFIG }} deps active: whether the camera is free now
 */
export function createFreeCamera({ canvas, camera, input, active, config = FREE_CAMERA_CONFIG }) {
  canvas.addEventListener('wheel', (e) => {
    if (!active()) return;
    e.preventDefault();
    camera.zoomBy(e.deltaY < 0 ? config.zoomStep : 1 / config.zoomStep);
  }, { passive: false });

  return {
    /** @param {number} dt */
    update(dt) {
      const speed = (config.panSpeed * dt * (input.action('fast') ? 3 : 1)) / camera.zoom;
      if (input.action('left')) camera.x -= speed;
      if (input.action('right')) camera.x += speed;
      if (input.action('accelerate')) camera.y -= speed;
      if (input.action('brake')) camera.y += speed;
      if (input.action('zoomIn')) camera.zoomBy(1 + dt * 2);
      if (input.action('zoomOut')) camera.zoomBy(1 / (1 + dt * 2));
    },
  };
}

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
 * Dynamic render resolution: a factor (≤ 1) on the canvas pixel ratio, lowered when
 * frames come late (the GPU cannot fill that many pixels in time: large or high-DPI
 * screens, modest graphics) and raised again when there is room.
 * "Late" is measured against the display's own refresh interval, the shortest frame
 * time seen (so a 30 Hz display or a throttled tab is not mistaken for a slow GPU), and
 * only below `minFps` (a 144 Hz screen at 100 FPS keeps its full resolution).
 * A step down is a trial: if the next frames are not clearly faster, the slowness was
 * not the pixels (a browser with an irregular or capped frame rate, e.g. Firefox, the
 * CPU): the step is undone and no other is tried for a while. Lowering the resolution
 * blurs everything, so it must pay for itself.
 * Pure: fed with frame times, no DOM.
 */

export const RENDER_SCALE_CONFIG = {
  min: 0.6,
  /** Frames are averaged over this window (s) before a decision. */
  windowS: 1,
  /** Average frame time above this times the refresh interval: too slow, scale down. */
  slowRatio: 1.25,
  /** Average below this ratio for `upAfterS`: room to scale up. */
  fastRatio: 1.08,
  upAfterS: 5,
  stepDown: 0.85,
  stepUp: 1.1,
  /** After scaling down from a scale, stay below it for this long (s). */
  ceilingS: 30,
  /** Frame times beyond this (s) are pauses (hidden tab, loading), not measured. */
  ignoreAboveS: 0.25,
  /** Never lower the resolution while frames come at least this often. */
  minFps: 55,
  /** A step down is kept only if the next window's frames take at most this share of
   * the time before it; else it is undone and no step down is tried for `blockS`. */
  helpRatio: 0.9,
  blockS: 120,
};

/** @param {typeof RENDER_SCALE_CONFIG} [config] */
export function createRenderScale(config = RENDER_SCALE_CONFIG) {
  let refresh = Infinity;
  /** Short running average of the frame time, to find the refresh interval. */
  let smooth = 0;
  let windowSum = 0, windowFrames = 0;
  let fastFor = 0;
  let ceiling = 1, ceilingFor = 0;
  /** A step down being checked: the scale before it and the frame time it should beat. */
  let trial = null;
  let blockedFor = 0;
  const self = {
    scale: 1,
    /**
     * @param {number} dt seconds since the last frame
     * @returns {boolean} the scale changed
     */
    update(dt) {
      if (!(dt > 0) || dt > config.ignoreAboveS) return false;
      smooth = smooth ? smooth + (dt - smooth) * 0.2 : dt;
      refresh = Math.min(refresh, smooth);
      if (ceilingFor > 0 && (ceilingFor -= dt) <= 0) ceiling = 1;
      if (blockedFor > 0) blockedFor -= dt;
      windowSum += dt;
      windowFrames++;
      if (windowSum < config.windowS) return false;
      const avg = windowSum / windowFrames;
      const ratio = avg / refresh;
      windowSum = 0;
      windowFrames = 0;
      if (trial) {
        const t = trial;
        trial = null;
        if (avg > t.before * config.helpRatio) {
          // Fewer pixels did not make frames faster: not the GPU fill. Undo, stop trying.
          self.scale = t.from;
          ceiling = 1;
          ceilingFor = 0;
          blockedFor = config.blockS;
          fastFor = 0;
          return true;
        }
      }
      if (ratio > config.slowRatio && avg > 1 / config.minFps && self.scale > config.min && blockedFor <= 0) {
        trial = { from: self.scale, before: avg };
        ceiling = self.scale * 0.98;
        ceilingFor = config.ceilingS;
        self.scale = Math.max(config.min, self.scale * config.stepDown);
        fastFor = 0;
        return true;
      }
      fastFor = ratio < config.fastRatio ? fastFor + config.windowS : 0;
      if (fastFor >= config.upAfterS && self.scale < 1) {
        const next = Math.min(1, self.scale * config.stepUp);
        fastFor = 0;
        if (next > ceiling) return false;
        self.scale = next;
        return true;
      }
      return false;
    },
  };
  return self;
}

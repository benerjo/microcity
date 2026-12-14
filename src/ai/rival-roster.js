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
 * Named rivals: a roster of drivers per race tier, each with a car model and a driving
 * style. A race gets the same drivers every time (picked from its tier by its id), so
 * the player meets them again and the start menu can show who races there.
 * Pure (no DOM).
 */
import { makerOf } from '../gameplay/makers.js';
import { modelOf, tuningOf, noUpgrades } from '../gameplay/cars.js';
import { raceModelIds } from '../gameplay/race-categories.js';

/** Driving styles: skill before the tier factor (ai/rivals.js RIVAL_CONFIG.tierSkill). */
export const STYLES = {
  calm: { name: 'calm', skill: 0.87 },
  steady: { name: 'steady', skill: 0.92 },
  aggressive: { name: 'aggressive', skill: 0.97 },
};

/**
 * @typedef {{ name: string, model: string, style: keyof typeof STYLES }} Driver
 */

/** @type {Record<number, Driver[]>} drivers by tier: slower cars in tier 1, faster later */
export const ROSTER = {
  1: [
    { name: 'Eleni', model: 'aphra-strada', style: 'calm' },
    { name: 'Marios', model: 'aphra-furgo', style: 'aggressive' },
    { name: 'Sofia', model: 'aphra-strada', style: 'steady' },
    { name: 'Kostas', model: 'aphra-strada', style: 'calm' },
    { name: 'Christina', model: 'aphra-furgo', style: 'steady' },
    { name: 'Nikos', model: 'aphra-strada', style: 'aggressive' },
  ],
  2: [
    { name: 'Andreas', model: 'meridian-corsa', style: 'aggressive' },
    { name: 'Maria', model: 'aphra-strada', style: 'aggressive' },
    { name: 'Giorgos', model: 'meridian-corsa', style: 'steady' },
    { name: 'Despina', model: 'meridian-corsa', style: 'calm' },
    { name: 'Petros', model: 'aphra-strada', style: 'steady' },
  ],
  3: [
    { name: 'Stelios', model: 'halcyon-vela', style: 'steady' },
    { name: 'Katerina', model: 'meridian-corsa', style: 'aggressive' },
    { name: 'Michalis', model: 'halcyon-vela', style: 'calm' },
    { name: 'Ioanna', model: 'halcyon-vela', style: 'aggressive' },
    { name: 'Panos', model: 'meridian-corsa', style: 'steady' },
  ],
};

/** FNV-1a hash of a string (stable picks per race id). */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The drivers of a race: `count` distinct drivers of its tier, the fastest first (they
 * start at the front of the grid): skill × the car's top speed.
 * @param {{ id: string, tier?: number }} def @param {number} count
 * @returns {{ name: string, model: string, modelName: string, type: string, look: string, color: string,
 *   style: string, skill: number }[]}
 */
export function rosterFor(def, count, roster = ROSTER) {
  const tier = Math.max(1, Math.min(3, def.tier || 1));
  const pool = roster[tier] || roster[1];
  const classModels = def.category ? raceModelIds(def) : null;
  const n = Math.min(count, pool.length);
  const start = hash(def.id) % pool.length;
  const stride = pool.length > 1 ? 1 + (hash(`${def.id}#`) % (pool.length - 1)) : 1;
  const picked = [];
  for (let k = 0; picked.length < n && k < pool.length * pool.length; k++) {
    const d = pool[(start + k * stride) % pool.length];
    if (!picked.includes(d)) picked.push(d);
  }
  for (const d of pool) if (picked.length < n && !picked.includes(d)) picked.push(d);
  return picked
    .map((d, i) => {
      const model = classModels ? classModels[hash(`${def.id}:${i}`) % classModels.length] : d.model;
      const m = modelOf(model);
      const skill = STYLES[d.style].skill;
      const pace = skill * tuningOf({ model, upgrades: noUpgrades(), damage: 0 }).maxSpeed;
      // A colour of the car's maker, the same for a driver in every race.
      const color = makerOf(m.maker).palette[hash(d.name) % 6];
      return { name: d.name, model, modelName: m.name, type: m.type, look: m.look, color, style: d.style, skill, pace };
    })
    .sort((a, b) => b.pace - a.pace);
}

/** "Andreas (Meridian Corsa, aggressive)". @param {{ name: string, modelName: string, style: string }} d */
export function driverLabel(d) {
  return `${d.name} (${d.modelName}, ${d.style})`;
}

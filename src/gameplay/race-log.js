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
 * Race log for tuning the rivals (debug): every racer's time at each gate and the gap to
 * the player there, so human playtests give numbers to tune `RIVAL_CONFIG.tierSkill`
 * against. Pure (no DOM): `main.js` prints it in debug mode when the player finishes.
 */

/**
 * @typedef {{ name: string, model: string, time: number | null, splits: number[],
 *   gaps: (number | null)[] }} LogRow
 *   time: finish time (null: not finished); gaps: seconds behind the player at each gate
 *   (negative: ahead; null: the player has not reached it)
 */

/**
 * @param {{ def: { id: string, tier?: number }, race: { splits: number[], time: number, phase: string },
 *   rivals: { rivals: { name: string, model: string, race: { splits: number[], time: number, phase: string } }[] } | null }} active
 * @returns {{ id: string, tier: number, rows: LogRow[] }}
 */
export function raceLog(active) {
  const you = active.race.splits;
  const row = (name, model, race) => ({
    name,
    model,
    time: race.phase === 'finished' && !race.busted && !race.dnf ? race.time : null,
    splits: race.splits.slice(),
    gaps: race.splits.map((t, i) => (i < you.length ? round(t - you[i]) : null)),
  });
  const rows = [row('You', '', active.race)];
  for (const r of active.rivals ? active.rivals.rivals : []) rows.push(row(r.name, r.model, r.race));
  return { id: active.def.id, tier: active.def.tier || 1, rows };
}

/**
 * Text table: one line per racer, finish time then the gap at every gate.
 * @param {ReturnType<typeof raceLog>} log
 */
export function formatRaceLog(log) {
  const lines = [`${log.id} (tier ${log.tier})`];
  for (const r of log.rows) {
    const time = r.time == null ? '  —   ' : r.time.toFixed(1).padStart(6);
    const gaps = r.gaps.map((g) => (g == null ? '·' : (g > 0 ? '+' : '') + g.toFixed(1))).join(' ');
    lines.push(`${(r.name + (r.model ? ` (${r.model})` : '')).padEnd(28)} ${time}  ${gaps}`);
  }
  return lines.join('\n');
}

function round(v) {
  return Math.round(v * 10) / 10;
}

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
 * Best race times, kept in localStorage (one JSON object for all races).
 * The storage is injectable for tests; storage errors (private mode, quota) are ignored.
 */

export const RECORDS_KEY = 'microcity.records.v1';

/**
 * @param {{ getItem: (k: string) => string|null, setItem: (k: string, v: string) => void } | null} [storage]
 */
export function createRecords(storage = globalThis.localStorage || null) {
  let all = {};
  try {
    all = JSON.parse(storage?.getItem(RECORDS_KEY) || '{}') || {};
  } catch { all = {}; }

  return {
    /** @param {string} id @returns {{ time: number, splits: number[], lapTimes: number[] } | null} */
    get(id) {
      return all[id] || null;
    },
    /**
     * Keep the result if it beats the record.
     * @param {string} id
     * @param {{ time: number, splits: number[], lapTimes: number[] }} result
     * @returns {{ isBest: boolean, previous: number | null }}
     */
    submit(id, result) {
      const prev = all[id];
      const isBest = !prev || result.time < prev.time;
      if (isBest) {
        all[id] = { time: result.time, splits: result.splits.slice(), lapTimes: result.lapTimes.slice() };
        try { storage?.setItem(RECORDS_KEY, JSON.stringify(all)); } catch { /* not saved */ }
      }
      return { isBest, previous: prev ? prev.time : null };
    },
  };
}

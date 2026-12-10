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

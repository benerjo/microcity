/**
 * IndexedDB cache of raw Overpass responses, one record per chunk:
 * { id, version, fetchedAt, data }.
 */

export const CACHE_CONFIG = {
  dbName: 'microcity',
  dbVersion: 1,
  ttlMs: 30 * 24 * 3600 * 1000,
};

/**
 * @param {{ version: number, fetchedAt: number } | undefined} record
 * @param {number} queryVersion
 * @param {number} now
 * @returns {'missing' | 'fresh' | 'stale'}
 */
export function recordState(record, queryVersion, now) {
  if (!record || record.version !== queryVersion) return 'missing';
  return now - record.fetchedAt < CACHE_CONFIG.ttlMs ? 'fresh' : 'stale';
}

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * @param {string} [dbName]
 * @returns {Promise<{ getChunk: (id: string) => Promise<any>, putChunk: (id: string, data: any, version: number) => Promise<void>, clear: () => Promise<void>, close: () => void }>}
 */
export async function openCache(dbName = CACHE_CONFIG.dbName) {
  const open = indexedDB.open(dbName, CACHE_CONFIG.dbVersion);
  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains('chunks')) db.createObjectStore('chunks', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('places')) db.createObjectStore('places', { keyPath: 'id' });
  };
  const db = await promisify(open);

  const store = (mode) => db.transaction('chunks', mode).objectStore('chunks');

  return {
    getChunk: (id) => promisify(store('readonly').get(id)),
    putChunk: (id, data, version) =>
      promisify(store('readwrite').put({ id, version, fetchedAt: Date.now(), data })).then(() => {}),
    clear: () => promisify(store('readwrite').clear()).then(() => {}),
    close: () => db.close(),
  };
}

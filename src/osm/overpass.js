/**
 * Overpass API client: up to 2 requests in flight (the per-IP slot limit of the
 * public servers), endpoint fallback starting from the last endpoint that worked
 * (remembered across sessions), exponential backoff. Overpass sometimes answers
 * HTTP 200 with an HTML error page or a JSON "remark" about a timeout, so the body
 * is validated too.
 */

/** Bump whenever buildQuery changes: cached chunks with another version are refetched. */
export const QUERY_VERSION = 2;

/**
 * Tried in this order unless another one worked last time. Measured 2026-12-09 on the
 * same chunk: maps.mail.ru 9 s, overpass-api.de 28–46 s (its status page reported the
 * developer's IP as banned, so it may be faster for others), private.coffee down.
 */
export const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

export const OVERPASS_CONFIG = {
  // Public servers often fail all at once for a few seconds (504/502/HTML error pages
  // within 0.1–0.6 s), so keep retrying for ~30 s: waits of 2, 4, 8, 16 s.
  maxRounds: 5,        // full passes over all endpoints
  backoffMs: 2000,     // doubled after each failed round
  timeoutMs: 120000,   // per request
  concurrency: 2,
  serverTimeoutS: 60,  // [timeout:] in the query
  storageKey: 'microcity.overpass.endpoint',
};

/**
 * One request for a bounding box. `out geom` returns ways and relation members with
 * their coordinates and bounds, so no recursion is needed and responses can be split
 * per chunk (see source.js).
 * @param {{ south: number, west: number, north: number, east: number }} b
 * @returns {string}
 */
export function buildQuery(b) {
  const bbox = `${b.south},${b.west},${b.north},${b.east}`;
  const sel = [
    'way["highway"]', 'way["building"]', 'relation["building"]',
    'way["natural"]', 'relation["natural"="water"]',
    'way["landuse"]', 'way["leisure"]', 'way["waterway"]', 'way["railway"]',
    'way["barrier"]', 'way["amenity"="parking"]',
    'node["natural"="tree"]', 'node["amenity"]', 'node["shop"]',
  ];
  return `[out:json][timeout:${OVERPASS_CONFIG.serverTimeoutS}];(${sel.map((s) => `${s}(${bbox});`).join('')});out geom qt;`;
}

/**
 * Parse and validate a response body.
 * @param {string} text
 * @returns {{ elements: any[] }}
 */
export function parseResponse(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Overpass returned non-JSON: ${text.slice(0, 120)}`);
  }
  if (!data || !Array.isArray(data.elements)) throw new Error('Overpass response has no elements');
  if (data.remark && /error|timed out|out of memory/i.test(data.remark)) {
    throw new Error(`Overpass remark: ${data.remark}`);
  }
  return data;
}

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

function defaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null; // storage blocked (privacy settings)
  }
}

/**
 * @param {object} [opts]
 * @param {string[]} [opts.endpoints]
 * @param {typeof fetch} [opts.fetchFn]
 * @param {(ms: number) => Promise<void>} [opts.sleep]
 * @param {{ getItem: Function, setItem: Function } | null} [opts.storage] remembers the working endpoint
 */
export function createOverpassClient({
  endpoints = ENDPOINTS,
  fetchFn = fetch.bind(globalThis),
  sleep = defaultSleep,
  storage = defaultStorage(),
} = {}) {
  const remembered = storage ? endpoints.indexOf(storage.getItem(OVERPASS_CONFIG.storageKey)) : -1;
  let preferred = remembered >= 0 ? remembered : 0;
  let active = 0;
  const waiting = [];

  async function request(query) {
    let lastError = null;
    for (let round = 0; round < OVERPASS_CONFIG.maxRounds; round++) {
      for (let k = 0; k < endpoints.length; k++) {
        const i = (preferred + k) % endpoints.length;
        try {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), OVERPASS_CONFIG.timeoutMs) : 0;
          let res;
          try {
            res = await fetchFn(endpoints[i], {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: `data=${encodeURIComponent(query)}`,
              signal: ctrl ? ctrl.signal : undefined,
            });
          } finally {
            clearTimeout(timer);
          }
          if (!res.ok) throw new Error(`HTTP ${res.status} from ${endpoints[i]}`);
          const data = parseResponse(await res.text());
          if (preferred !== i) {
            preferred = i;
            try { storage?.setItem(OVERPASS_CONFIG.storageKey, endpoints[i]); } catch { /* ignore */ }
          }
          return data;
        } catch (err) {
          lastError = err;
        }
      }
      if (round < OVERPASS_CONFIG.maxRounds - 1) await sleep(OVERPASS_CONFIG.backoffMs * 2 ** round);
    }
    throw lastError || new Error('Overpass request failed');
  }

  // A finished request hands its slot straight to the next waiting one, so a new
  // caller can never squeeze in between and exceed the limit.
  async function withSlot(fn) {
    if (active >= OVERPASS_CONFIG.concurrency) await new Promise((r) => waiting.push(r));
    else active++;
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  }

  return {
    /** Index in `endpoints` of the endpoint tried first. */
    get preferred() { return preferred; },
    /**
     * Download a bounding box. At most `concurrency` requests run at once; the rest
     * wait in FIFO order.
     * @param {{ south: number, west: number, north: number, east: number }} bbox
     * @returns {Promise<{ elements: any[] }>}
     */
    fetchBBox(bbox) {
      return withSlot(() => request(buildQuery(bbox)));
    },
  };
}

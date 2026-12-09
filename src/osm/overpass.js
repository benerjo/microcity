/**
 * Overpass API client: one request in flight at a time, endpoint fallback,
 * exponential backoff. Overpass sometimes answers HTTP 200 with an HTML error
 * page or a JSON "remark" about a timeout, so the body is validated too.
 */

/** Bump whenever buildQuery changes: cached chunks with another version are refetched. */
export const QUERY_VERSION = 1;

export const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

export const OVERPASS_CONFIG = {
  maxRounds: 3,        // full passes over all endpoints
  backoffMs: 2000,     // doubled after each failed round
  timeoutMs: 90000,    // per request
};

/**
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
  return `[out:json][timeout:25];(${sel.map((s) => `${s}(${bbox});`).join('')});out body;>;out skel qt;`;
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

/**
 * @param {object} [opts]
 * @param {string[]} [opts.endpoints]
 * @param {typeof fetch} [opts.fetchFn]
 * @param {(ms: number) => Promise<void>} [opts.sleep]
 */
export function createOverpassClient({ endpoints = ENDPOINTS, fetchFn = fetch.bind(globalThis), sleep = defaultSleep } = {}) {
  let tail = Promise.resolve();
  let preferred = 0; // index of the last endpoint that worked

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
          preferred = i;
          return data;
        } catch (err) {
          lastError = err;
        }
      }
      if (round < OVERPASS_CONFIG.maxRounds - 1) await sleep(OVERPASS_CONFIG.backoffMs * 2 ** round);
    }
    throw lastError || new Error('Overpass request failed');
  }

  return {
    /**
     * Queue a bbox download. Requests run strictly one after another.
     * @param {{ south: number, west: number, north: number, east: number }} bbox
     * @returns {Promise<{ elements: any[] }>}
     */
    fetchBBox(bbox) {
      const run = tail.then(() => request(buildQuery(bbox)));
      tail = run.catch(() => {});
      return run;
    },
  };
}

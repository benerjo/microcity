/**
 * Boats moored in the marinas (pure, no DOM; scenery option `boats`): along both sides of
 * the piers (`man_made=pier`) that lie in or by a marina (`leisure=marina`), stern to the
 * pier as in Mediterranean harbours, only where the water is (sea or water areas). Seeded
 * by the pier's OSM id: the same harbour always looks the same. Drawn by
 * render/boats-render.js; not solid (the water already is).
 */
import { hashId } from './props.js';
import { insideRings } from './scenery.js';

export const BOATS_CONFIG = {
  /** A pier counts for a marina when its middle is within this distance of it (m). */
  marinaReachM: 60,
  /** Gap between the pier's edge and a boat's stern (m), and between two boats. */
  sternGapM: 0.8,
  sideGapM: 0.9,
  /** Share of the berths taken. */
  taken: 0.8,
  maxPerPier: 80,
  /** [length, beam] (m) per kind; sailing boats are the most common in Cyprus marinas. */
  kinds: { sail: [11, 3.6], motor: [9, 3.2], yacht: [18, 5], dinghy: [5, 2.1] },
  mix: ['sail', 'sail', 'sail', 'motor', 'motor', 'yacht', 'dinghy'],
  hulls: ['#f4f2ec', '#f4f2ec', '#f4f2ec', '#e9edf2', '#1f3552', '#8b1e24', '#2f5f4a'],
};

const rand01 = (h) => (h % 10007) / 10007;

/** Is (x, y) on open water (a sea or water area)? */
function onWater(waters, x, y) {
  for (const a of waters) {
    const b = a.bbox;
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
    if (insideRings(a.rings, x, y)) return true;
  }
  return false;
}

/**
 * @param {any[]} areas world areas (marinas, sea, water) @param {any[]} lines world lines (piers)
 * @param {typeof BOATS_CONFIG} [config]
 * @returns {{ id: string, x: number, y: number, angle: number, kind: string, length: number, beam: number, hull: string, phase: number }[]}
 *   angle: from stern to bow; phase: seeded offset of the swell
 */
export function mooredBoats(areas, lines, config = BOATS_CONFIG) {
  const out = [];
  const marinas = areas.filter((a) => a.cls === 'marina');
  if (!marinas.length) return out;
  const waters = areas.filter((a) => a.cls === 'sea' || a.cls === 'water');
  const R = config.marinaReachM;
  for (const pier of lines) {
    if (pier.cls !== 'pier' || pier.kind !== 'pier') continue;
    const b = pier.bbox;
    const mx = (b.minX + b.maxX) / 2, my = (b.minY + b.maxY) / 2;
    const near = marinas.some((m) => mx >= m.bbox.minX - R && mx <= m.bbox.maxX + R && my >= m.bbox.minY - R && my <= m.bbox.maxY + R);
    if (!near) continue;
    const p = pier.points;
    let count = 0;
    for (let i = 0; i + 3 < p.length && count < config.maxPerPier; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
      const len = Math.hypot(ex, ey);
      if (len < 4) continue;
      const ux = ex / len, uy = ey / len;
      for (const side of [-1, 1]) {
        const nx = -uy * side, ny = ux * side;
        let s = config.sideGapM;
        while (s < len && count < config.maxPerPier) {
          const id = `${pier.id}:${i}:${side}:${Math.round(s)}`;
          const h = hashId(id);
          const kind = config.mix[(h >>> 3) % config.mix.length];
          const [L0, B0] = config.kinds[kind];
          const scale = 0.85 + rand01(h >>> 6) * 0.3;
          const L = L0 * scale, B = B0 * scale;
          if (s + B / 2 > len) break;
          const off = pier.width / 2 + config.sternGapM + L / 2;
          const x = ax + ux * (s + B / 2) + nx * off, y = ay + uy * (s + B / 2) + ny * off;
          // Bow and stern on the water, else no berth here (the pier's root on land).
          if (rand01(h) < config.taken && onWater(waters, x + nx * L / 2, y + ny * L / 2) && onWater(waters, x - nx * (L / 2 - 0.5), y - ny * (L / 2 - 0.5))) {
            out.push({
              id: `b:${id}`, x, y, angle: Math.atan2(ny, nx), kind, length: L, beam: B,
              hull: config.hulls[(h >>> 9) % config.hulls.length], phase: rand01(h >>> 12) * Math.PI * 2,
            });
            count++;
          }
          s += B + config.sideGapM;
        }
      }
    }
  }
  return out;
}

let memo = { areas: null, lines: null, value: [] };

/** mooredBoats, recomputed when a world list changes. */
export function cachedBoats(areas, lines) {
  if (memo.areas !== areas || memo.lines !== lines) memo = { areas, lines, value: mooredBoats(areas, lines) };
  return memo.value;
}

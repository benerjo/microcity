/**
 * Local equirectangular projection between WGS84 lat/lon and world meters.
 * World axes: x = east, y = south (canvas orientation). Origin = (lat0, lon0).
 * Accurate to well under 1% within ~20 km of the origin.
 */

/** Meters per degree on the WGS84 equatorial sphere. */
export const METERS_PER_DEGREE = (6378137 * Math.PI) / 180;

/**
 * @param {{ lat: number, lon: number }} origin
 * @returns {{
 *   origin: { lat: number, lon: number },
 *   toWorld: (lat: number, lon: number, out?: { x: number, y: number }) => { x: number, y: number },
 *   toGeo: (x: number, y: number) => { lat: number, lon: number },
 * }}
 */
export function createProjection(origin) {
  const { lat: lat0, lon: lon0 } = origin;
  const kx = METERS_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  const ky = METERS_PER_DEGREE;

  return {
    origin: { lat: lat0, lon: lon0 },
    toWorld(lat, lon, out = { x: 0, y: 0 }) {
      out.x = (lon - lon0) * kx;
      out.y = -(lat - lat0) * ky;
      return out;
    },
    toGeo(x, y) {
      return { lat: lat0 - y / ky, lon: lon0 + x / kx };
    },
  };
}

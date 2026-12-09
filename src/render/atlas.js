/**
 * Sprite atlas: assets/sprites/atlas.json + atlas.png (built by tools/make_sprites.py).
 * Sprites are pixel art drawn without smoothing, stretched to a size in meters.
 */

/**
 * Validate atlas JSON.
 * @param {any} json
 * @returns {{ image: string, frames: Record<string, { x: number, y: number, w: number, h: number }> }}
 */
export function parseAtlas(json) {
  if (!json || typeof json.image !== 'string' || !json.frames || typeof json.frames !== 'object') {
    throw new Error('Invalid atlas: needs "image" and "frames"');
  }
  for (const [name, f] of Object.entries(json.frames)) {
    for (const k of ['x', 'y', 'w', 'h']) {
      if (!Number.isInteger(f[k]) || f[k] < 0) throw new Error(`Invalid atlas frame ${name}.${k}`);
    }
  }
  return json;
}

/**
 * Load the atlas next to this module's assets (works from the versioned deploy folder).
 * @param {URL} [jsonUrl]
 * @returns {Promise<{ image: HTMLImageElement, frames: Record<string, { x: number, y: number, w: number, h: number }> }>}
 */
export async function loadAtlas(jsonUrl = new URL('../../assets/sprites/atlas.json', import.meta.url)) {
  const res = await fetch(jsonUrl);
  if (!res.ok) throw new Error(`Atlas: HTTP ${res.status}`);
  const json = parseAtlas(await res.json());
  const image = new Image();
  image.src = new URL(json.image, jsonUrl).href;
  await image.decode();
  return { image, frames: json.frames };
}

/**
 * Draw a frame centered at (x, y), rotated by angle, stretched to w × h meters.
 * @param {CanvasRenderingContext2D} ctx
 * @returns {boolean} false if the frame does not exist
 */
export function drawSprite(ctx, atlas, name, x, y, angle, w, h) {
  const f = atlas.frames[name];
  if (!f) return false;
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlas.image, f.x, f.y, f.w, f.h, -w / 2, -h / 2, w, h);
  ctx.restore();
  return true;
}

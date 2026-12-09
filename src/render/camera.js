/**
 * 2D camera in world meters. zoom = screen CSS pixels per meter.
 */

export const CAMERA_CONFIG = {
  minZoom: 0.4,
  maxZoom: 24,
  defaultZoom: 2,
};

export function createCamera() {
  return {
    x: 0,
    y: 0,
    zoom: CAMERA_CONFIG.defaultZoom,

    /** Apply the world transform to a context whose base transform maps CSS pixels. */
    apply(ctx, viewW, viewH) {
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.x, -this.y);
    },

    /** World-space rectangle visible on screen, grown by margin meters. */
    visibleRect(viewW, viewH, margin = 0, out = { minX: 0, minY: 0, maxX: 0, maxY: 0 }) {
      const hw = viewW / 2 / this.zoom + margin;
      const hh = viewH / 2 / this.zoom + margin;
      out.minX = this.x - hw;
      out.maxX = this.x + hw;
      out.minY = this.y - hh;
      out.maxY = this.y + hh;
      return out;
    },

    screenToWorld(sx, sy, viewW, viewH) {
      return { x: this.x + (sx - viewW / 2) / this.zoom, y: this.y + (sy - viewH / 2) / this.zoom };
    },

    /** Multiply zoom by factor, clamped. */
    zoomBy(factor) {
      this.zoom = Math.min(CAMERA_CONFIG.maxZoom, Math.max(CAMERA_CONFIG.minZoom, this.zoom * factor));
    },
  };
}

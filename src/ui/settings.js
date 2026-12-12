/**
 * Player settings (volume, mute, camera zoom, key bindings), saved in localStorage. Pure apart from
 * the injected storage, so it is unit tested with a fake one.
 */

export const SETTINGS_KEY = 'microcity.settings.v1';

export const SETTINGS_CONFIG = {
  /** Volume step of the pause menu's − / + buttons. */
  volumeStep: 0.1,
  /** Camera zoom factors (1 = the default view, more = closer): range and menu step. */
  zoomMin: 0.5,
  zoomMax: 2.5,
  zoomStep: 0.1,
};

/**
 * @returns {{ volume: number, muted: boolean, zoomRest: number, zoomFast: number, scenery: 'full'|'light', keys: Record<string, string[]> }}
 *   zoomRest / zoomFast: camera zoom factors when stopped and at full speed; keys: rebound actions only
 */
export function defaultSettings() {
  return { volume: 0.8, muted: false, zoomRest: 1, zoomFast: 1, scenery: 'full', keys: {} };
}

/** A zoom factor within the range, on the step. @param {number} v */
export function clampZoom(v, config = SETTINGS_CONFIG) {
  const r = Math.round(v / config.zoomStep) * config.zoomStep;
  return Math.max(config.zoomMin, Math.min(config.zoomMax, Math.round(r * 100) / 100));
}

const isCodeList = (v) => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string' && /^[A-Za-z0-9]+$/.test(c));

/**
 * @param {Storage | null} [storage] null: nothing is saved (tests, fixtures)
 */
export function createSettings(storage = globalThis.localStorage ?? null) {
  let data = defaultSettings();
  try {
    const saved = JSON.parse(storage?.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (Number.isFinite(saved.volume)) data.volume = clamp01(saved.volume);
      if (typeof saved.muted === 'boolean') data.muted = saved.muted;
      if (Number.isFinite(saved.zoomRest)) data.zoomRest = clampZoom(saved.zoomRest);
      if (Number.isFinite(saved.zoomFast)) data.zoomFast = clampZoom(saved.zoomFast);
      if (saved.scenery === 'light' || saved.scenery === 'full') data.scenery = saved.scenery;
      if (saved.keys && typeof saved.keys === 'object') {
        for (const [action, codes] of Object.entries(saved.keys)) if (isCodeList(codes)) data.keys[action] = codes;
      }
    }
  } catch { /* corrupt or unavailable storage: defaults */ }

  function save() {
    try { storage?.setItem(SETTINGS_KEY, JSON.stringify(data)); } catch { /* full or blocked */ }
  }

  return {
    get volume() { return data.volume; },
    get muted() { return data.muted; },
    get zoomRest() { return data.zoomRest; },
    get zoomFast() { return data.zoomFast; },
    /** 'full': birds, surf, café terraces and trees in the wind; 'light': without them. */
    get scenery() { return data.scenery; },
    /** @param {'full'|'light'} v */
    setScenery(v) {
      data.scenery = v === 'light' ? 'light' : 'full';
      save();
      return data.scenery;
    },
    /**
     * @param {'zoomRest'|'zoomFast'} which @param {number} v factor, clamped to the range and step
     * @returns {number} the saved value
     */
    setZoom(which, v) {
      data[which] = clampZoom(v);
      save();
      return data[which];
    },
    /** @param {number} v 0..1, rounded to the step */
    setVolume(v) {
      const step = SETTINGS_CONFIG.volumeStep;
      data.volume = clamp01(Math.round(v / step) * step);
      save();
      return data.volume;
    },
    /** @param {boolean} m */
    setMuted(m) {
      data.muted = !!m;
      save();
    },
    /**
     * The default bindings with the player's changes, written into `target` (the object
     * the input reads, kept the same).
     * @param {Record<string, string[]>} defaults @param {Record<string, string[]>} [target]
     */
    applyBindings(defaults, target = {}) {
      for (const [action, codes] of Object.entries(defaults)) target[action] = data.keys[action] || codes;
      return target;
    },
    /** Save the bindings that differ from the defaults. */
    saveBindings(bindings, defaults) {
      data.keys = {};
      for (const [action, codes] of Object.entries(bindings)) {
        if (codes.join() !== (defaults[action] || []).join()) data.keys[action] = [...codes];
      }
      save();
    },
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Math.round(v * 100) / 100));
}

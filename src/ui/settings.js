/**
 * Player settings (volume, mute, key bindings), saved in localStorage. Pure apart from
 * the injected storage, so it is unit tested with a fake one.
 */

export const SETTINGS_KEY = 'microcity.settings.v1';

export const SETTINGS_CONFIG = {
  /** Volume step of the pause menu's − / + buttons. */
  volumeStep: 0.1,
};

/** @returns {{ volume: number, muted: boolean, keys: Record<string, string[]> }} keys: rebound actions only */
export function defaultSettings() {
  return { volume: 0.8, muted: false, keys: {} };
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

/**
 * Pause menu (DOM): resume, volume, controls (rebind the driving keys), back to the
 * start menu, new career (asks twice), credits. Opened with Esc or P while driving; the
 * game is paused while it is open.
 * Keyboard: Tab / Shift+Tab between buttons, Enter to press, Esc or P to resume (Esc in
 * the controls view: back).
 */
import { SETTINGS_CONFIG } from './settings.js';
import { REBINDABLE, rebind, keyLabel } from '../core/input.js';

const CREDITS = `Map data © OpenStreetMap contributors (ODbL), Cyprus extract by Geofabrik,
address search by Nominatim. Cars, map and sound are drawn and synthesized in code
(vector Canvas, Web Audio). Made with plain JavaScript.`;

/**
 * @param {{ el: HTMLElement, settings: ReturnType<import('./settings.js').createSettings>,
 *   audio: { setVolume: (v: number) => void, setMuted: (m: boolean) => void, setPaused: (p: boolean) => void },
 *   onQuit: () => void, onNewCareer: () => void,
 *   bindings: Record<string, string[]>, defaults: Record<string, string[]> }} deps
 *   bindings: the object the input reads (changed in place); defaults: core/input.js BINDINGS
 */
export function createPauseMenu({ el, settings, audio, onQuit, onNewCareer, bindings, defaults }) {
  let open = false;
  let confirmReset = false;
  let focusKey = 'resume';
  /** 'main' or 'controls'. */
  let view = 'main';
  /** Action waiting for its new key, or ''. */
  let waiting = '';
  let note = '';
  /** Keyboard layout (letters as printed on the player's keys), when the browser tells. */
  let layout = null;
  /** @type {any} */ (navigator).keyboard?.getLayoutMap?.().then((m) => { layout = m; }, () => {});

  /** Keys of the fixed actions (Enter, R, Backspace, M, Esc...): not available. */
  function reserved(code) {
    for (const [action, codes] of Object.entries(bindings)) if (!REBINDABLE[action] && codes.includes(code)) return action;
    return '';
  }

  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // not a game key while the menu is open
    if (waiting) {
      e.preventDefault();
      if (e.code === 'Escape') {
        waiting = '';
      } else if (reserved(e.code)) {
        note = `${keyLabel(e.code, layout)} is kept for "${reserved(e.code)}"`;
        return render();
      } else {
        Object.assign(bindings, rebind(bindings, waiting, e.code));
        settings.saveBindings(bindings, defaults);
        focusKey = `key-${waiting}`;
        waiting = '';
      }
      note = '';
      return render();
    }
    if (e.code === 'Escape' && view === 'controls') {
      e.preventDefault();
      view = 'main';
      focusKey = 'controls';
      return render();
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      close();
    }
  });

  function button(key, label, onClick, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('click', () => { focusKey = key; onClick(); });
    return b;
  }

  function renderControls() {
    const title = document.createElement('h2');
    title.textContent = 'Controls';
    const rows = Object.entries(REBINDABLE).map(([action, name]) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('span');
      label.textContent = name;
      const keys = waiting === action ? 'Press a key… (Esc: cancel)' : bindings[action].map((c) => keyLabel(c, layout)).join(' / ');
      row.append(label, button(`key-${action}`, keys, () => { waiting = action; note = ''; render(); }, waiting === action ? 'primary' : ''));
      return row;
    });
    const help = document.createElement('p');
    help.className = 'credits';
    help.textContent = note || 'Press a button, then the new key. A key taken from another action swaps with it. '
      + 'Enter, R, Backspace, M and Esc stay as they are.';
    el.replaceChildren(
      title,
      ...rows,
      button('reset-keys', 'Default keys', () => {
        Object.assign(bindings, defaults);
        settings.saveBindings(bindings, defaults);
        render();
      }),
      button('back', 'Back', () => { view = 'main'; focusKey = 'controls'; render(); }),
      help,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${waiting ? `key-${waiting}` : focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  function render() {
    if (view === 'controls') return renderControls();
    const title = document.createElement('h2');
    title.textContent = 'Paused';
    const volume = document.createElement('div');
    volume.className = 'row';
    const label = document.createElement('span');
    label.textContent = `Volume ${settings.muted ? 'muted' : `${Math.round(settings.volume * 100)}%`}`;
    const step = SETTINGS_CONFIG.volumeStep;
    volume.append(
      label,
      button('down', '−', () => setVolume(settings.volume - step)),
      button('up', '+', () => setVolume(settings.volume + step)),
      button('mute', settings.muted ? 'Sound on' : 'Mute', () => { settings.setMuted(!settings.muted); audio.setMuted(settings.muted); render(); }),
    );
    const credits = document.createElement('p');
    credits.className = 'credits';
    credits.textContent = CREDITS;
    el.replaceChildren(
      title,
      button('resume', 'Resume', close, 'primary'),
      volume,
      button('controls', 'Controls', () => { view = 'controls'; focusKey = `key-${Object.keys(REBINDABLE)[0]}`; render(); }),
      button('quit', 'Back to the start menu', () => { close(); onQuit(); }),
      button('reset', confirmReset ? 'Erase my career? Press again to confirm' : 'New career', () => {
        if (!confirmReset) { confirmReset = true; render(); return; }
        confirmReset = false;
        onNewCareer();
        close();
      }, confirmReset ? 'danger' : ''),
      credits,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  function setVolume(v) {
    audio.setVolume(settings.setVolume(v));
    render();
  }

  function close() {
    if (!open) return;
    open = false;
    confirmReset = false;
    view = 'main';
    waiting = '';
    el.hidden = true;
    el.replaceChildren();
    audio.setPaused(false);
  }

  return {
    get open() { return open; },
    show() {
      if (open) return;
      open = true;
      focusKey = 'resume';
      el.hidden = false;
      audio.setPaused(true);
      render();
    },
    close,
  };
}

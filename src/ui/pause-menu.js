/**
 * Pause menu (DOM): resume, a roadside repair (free driving, damaged car), volume,
 * camera zoom (stopped and at full speed), scenery (each part of the world's life on or
 * off), controls (rebind the driving keys), back to the
 * start menu, new career (asks twice), credits. Opened with Esc or P while driving; the
 * game is paused while it is open.
 * Keyboard: Tab / Shift+Tab between buttons, Enter to press, Esc or P to resume (Esc in
 * the controls and scenery views: back).
 */
import { SETTINGS_CONFIG, SCENERY_OPTIONS } from './settings.js';
import { REBINDABLE, rebind, keyLabel } from '../core/input.js';

const CREDITS = `Map data © OpenStreetMap contributors (ODbL), Cyprus extract by Geofabrik,
address search by Nominatim. Cars, map and sound are drawn and synthesized in code
(vector Canvas, Web Audio). Made with plain JavaScript.`;

/**
 * @param {{ el: HTMLElement, settings: ReturnType<import('./settings.js').createSettings>,
 *   audio: { setVolume: (v: number) => void, setMuted: (m: boolean) => void, setPaused: (p: boolean) => void },
 *   onQuit: () => void, onNewCareer: () => void,
 *   bindings: Record<string, string[]>, defaults: Record<string, string[]>,
 *   roadside?: { cost: () => number, money: () => number, run: () => string },
 *   race?: { kind: () => '' | 'race' | 'tour', restart: () => void, leave: () => void },
 *   onZoom?: () => void, onScenery?: (key: string) => void }} deps
 *   onZoom: the zoom settings changed (applied to the camera); onScenery: a scenery option changed
 *   bindings: the object the input reads (changed in place); defaults: core/input.js BINDINGS;
 *   roadside: a mechanic called on the spot (free driving only), cost 0 when not offered;
 *   race: restart / leave the race being driven
 */
export function createPauseMenu({ el, settings, audio, onQuit, onNewCareer, bindings, defaults, roadside, race, onZoom, onScenery }) {
  let open = false;
  let confirmReset = false;
  let focusKey = 'resume';
  /** 'main', 'controls' or 'scenery'. */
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
    if (e.code === 'Escape' && view !== 'main') {
      e.preventDefault();
      focusKey = view;
      view = 'main';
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

  function renderScenery() {
    const title = document.createElement('h2');
    title.textContent = 'Scenery';
    const rows = SCENERY_OPTIONS.map((o) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('span');
      label.textContent = o.label;
      const on = settings.scenery[o.key];
      row.append(label, button(`scenery-${o.key}`, on ? 'On' : 'Off', () => {
        settings.setScenery(o.key, !on);
        onScenery?.(o.key);
        render();
      }, on ? 'primary' : ''));
      return row;
    });
    const help = document.createElement('p');
    help.className = 'credits';
    help.textContent = 'All on by default. Turn some off if the game runs slowly on this computer: '
      + 'the world gets less lively (no parked cars or pylons to hit when they are off). Saved on this computer.';
    el.replaceChildren(
      title,
      ...rows,
      button('back', 'Back', () => { view = 'main'; focusKey = 'scenery'; render(); }),
      help,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]`) || el.querySelector('button'))?.focus();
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
    if (view === 'scenery') return renderScenery();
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
    const zoomStep = SETTINGS_CONFIG.zoomStep;
    const zoomRow = (which, name) => {
      const row = document.createElement('div');
      row.className = 'row';
      const text = document.createElement('span');
      text.textContent = `${name} ${Math.round(settings[which] * 100)}%`;
      const set = (v) => { settings.setZoom(which, v); onZoom?.(); render(); };
      row.append(
        text,
        button(`${which}-out`, '−', () => set(settings[which] - zoomStep)),
        button(`${which}-in`, '+', () => set(settings[which] + zoomStep)),
      );
      return row;
    };
    const offCount = SCENERY_OPTIONS.filter((o) => !settings.scenery[o.key]).length;
    const scenery = button('scenery', offCount ? `Scenery (${offCount} off)` : 'Scenery', () => {
      view = 'scenery'; note = ''; focusKey = `scenery-${SCENERY_OPTIONS[0].key}`; render();
    });
    const zoomHelp = document.createElement('p');
    zoomHelp.className = 'credits';
    zoomHelp.textContent = 'Zoom: + brings the camera closer. Saved on this computer.';
    const credits = document.createElement('p');
    credits.className = 'credits';
    credits.textContent = CREDITS;
    const repairCost = roadside ? roadside.cost() : 0;
    const repairs = [];
    if (repairCost > 0) {
      const money = roadside.money();
      const label = money >= repairCost ? `Call a mechanic: repair for $${repairCost.toLocaleString('en-US')}`
        : money > 0 ? `Call a mechanic: repair what $${Math.floor(money).toLocaleString('en-US')} pays for` : 'Call a mechanic (no money)';
      const b = button('repair', label, () => {
        note = roadside.run() || 'Repaired';
        render();
      });
      b.disabled = money <= 0;
      repairs.push(b);
    }
    const status = document.createElement('p');
    status.className = 'credits';
    status.textContent = view === 'main' && note ? note : '';
    const kind = race ? race.kind() : '';
    const raceButtons = kind ? [
      button('restart', kind === 'tour' ? 'Back to the last checkpoint' : 'Restart race', () => { close(); race.restart(); }),
      button('leave', kind === 'tour' ? 'Leave race (progress saved)' : 'Leave race', () => { close(); race.leave(); }),
    ] : [];
    el.replaceChildren(
      title,
      button('resume', 'Resume', close, 'primary'),
      ...raceButtons,
      ...repairs,
      ...(status.textContent ? [status] : []),
      volume,
      zoomRow('zoomRest', 'Zoom when stopped'),
      zoomRow('zoomFast', 'Zoom at full speed'),
      zoomHelp,
      scenery,
      button('controls', 'Controls', () => { view = 'controls'; note = ''; focusKey = `key-${Object.keys(REBINDABLE)[0]}`; render(); }),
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
    note = '';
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

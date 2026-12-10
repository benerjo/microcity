/**
 * Pause menu (DOM): resume, volume, back to the start menu, new career (asks twice),
 * credits. Opened with Esc or P while driving; the game is paused while it is open.
 * Keyboard: Tab / Shift+Tab between buttons, Enter to press, Esc or P to resume.
 */
import { SETTINGS_CONFIG } from './settings.js';

const CREDITS = `Map data © OpenStreetMap contributors (ODbL), Cyprus extract by Geofabrik,
address search by Nominatim. Cars, map and sound are drawn and synthesized in code
(vector Canvas, Web Audio). Made with plain JavaScript.`;

/**
 * @param {{ el: HTMLElement, settings: ReturnType<import('./settings.js').createSettings>,
 *   audio: { setVolume: (v: number) => void, setMuted: (m: boolean) => void, setPaused: (p: boolean) => void },
 *   onQuit: () => void, onNewCareer: () => void }} deps
 */
export function createPauseMenu({ el, settings, audio, onQuit, onNewCareer }) {
  let open = false;
  let confirmReset = false;
  let focusKey = 'resume';

  el.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      close();
    }
    e.stopPropagation(); // not a game key while the menu is open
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

  function render() {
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

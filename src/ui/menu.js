/**
 * Start menu: quick-start places of the region, address search (Nominatim) and result list.
 */

/**
 * @param {object} opts
 * @param {HTMLFormElement} opts.form
 * @param {{ search: (q: string) => Promise<{ lat: number, lon: number, label: string }[]> }} opts.geocoder
 * @param {(place: { lat: number, lon: number, label: string }) => void} opts.onPick
 */
export function createMenu({ form, geocoder, onPick }) {
  const input = /** @type {HTMLInputElement} */ (form.querySelector('#address'));
  const list = form.querySelector('#results');
  const button = form.querySelector('button[type="submit"]');
  const placesBox = form.querySelector('#places');

  function placeButton(place) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'place';
    b.textContent = place.label;
    b.addEventListener('click', () => onPick(place));
    return b;
  }

  function message(text, cls = 'info') {
    list.replaceChildren();
    const li = document.createElement('li');
    li.className = cls;
    li.textContent = text;
    list.append(li);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    button.disabled = true;
    message('Searching…');
    try {
      const results = await geocoder.search(q);
      if (!results.length) {
        message('No place found. Try a city name or a full address.', 'error');
        return;
      }
      list.replaceChildren(
        ...results.map((place) => {
          const li = document.createElement('li');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'result';
          b.textContent = place.label;
          b.addEventListener('click', () => onPick(place));
          li.append(b);
          return li;
        }),
      );
      list.querySelector('button')?.focus();
    } catch (err) {
      message(`Search failed: ${err.message}`, 'error');
    } finally {
      button.disabled = false;
    }
  });

  return {
    /** @param {string} [note] message shown under the search box (e.g. why we are back here) */
    show(note) {
      form.hidden = false;
      if (note) message(note, 'error');
      input.focus();
    },
    /** @param {{ lat: number, lon: number, label: string }[]} places quick-start buttons */
    setPlaces(places) {
      placesBox.replaceChildren(...places.map(placeButton));
    },
    hide() {
      form.hidden = true;
    },
  };
}

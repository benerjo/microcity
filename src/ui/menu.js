/**
 * Start menu: races of the region, quick-start places, address search (Nominatim) and
 * result list, the career line and a "New career" button (asks twice).
 */

/**
 * @param {object} opts
 * @param {HTMLFormElement} opts.form
 * @param {{ search: (q: string) => Promise<{ lat: number, lon: number, label: string }[]> }} opts.geocoder
 * @param {(place: { lat: number, lon: number, label: string }) => void} opts.onPick
 * @param {() => void} [opts.onNewCareer] erase the career (after a second press)
 */
export function createMenu({ form, geocoder, onPick, onNewCareer = () => {} }) {
  const input = /** @type {HTMLInputElement} */ (form.querySelector('#address'));
  const list = form.querySelector('#results');
  const button = form.querySelector('button[type="submit"]');
  const placesBox = form.querySelector('#places');
  const racesBox = form.querySelector('#races');
  const careerLine = form.querySelector('#career');
  const newCareer = /** @type {HTMLButtonElement} */ (form.querySelector('#new-career'));
  const NEW_CAREER = 'New career';
  newCareer.textContent = NEW_CAREER;
  newCareer.addEventListener('click', () => {
    if (newCareer.textContent === NEW_CAREER) {
      newCareer.textContent = 'Erase my career? Press again to confirm';
      newCareer.classList.add('danger');
      return;
    }
    newCareer.textContent = NEW_CAREER;
    newCareer.classList.remove('danger');
    onNewCareer();
  });
  newCareer.addEventListener('blur', () => {
    newCareer.textContent = NEW_CAREER;
    newCareer.classList.remove('danger');
  });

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
    /** Start at a place, as if picked in the menu. @param {{ lat: number, lon: number, label: string }} place */
    pick(place) {
      onPick(place);
    },
    /** @param {{ lat: number, lon: number, label: string }[]} places quick-start buttons */
    setPlaces(places) {
      placesBox.replaceChildren(...places.map(placeButton));
    },
    /**
     * Race buttons: picking one starts the game at the race's start marker.
     * @param {{ title: string, detail: string, onPick: () => void }[]} items
     */
    setRaces(items) {
      racesBox.hidden = !items.length;
      racesBox.replaceChildren(...items.map((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'race';
        const title = document.createElement('span');
        title.className = 'title';
        title.textContent = item.title;
        const detail = document.createElement('span');
        detail.className = 'detail';
        detail.textContent = item.detail;
        b.append(title, detail);
        b.addEventListener('click', item.onPick);
        return b;
      }));
    },
    /** @param {string} text career summary (money, cars, garages) */
    setCareer(text) {
      careerLine.textContent = text;
    },
    hide() {
      form.hidden = true;
    },
  };
}

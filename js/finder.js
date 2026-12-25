// Busca en todos los bancos a la vez. Cada banco es una sección que se carga por su cuenta.
import * as allBanks from './banks.js';
import { toEnglish } from './translate.js';

/** Búsquedas de ejemplo: todas encuentran algo en la biblioteca incluida. */
export const IDEAS = ['puerta', 'dragón', 'risa malvada', 'espada', 'coche', 'fantasma', 'monedas', 'trueno', 'lobo', 'gong'];

export function createFinder({ loadIndex, getKey, external = true, banks = allBanks }) {
  let current, index;
  const library = () => (index ??= loadIndex().catch((error) => { index = undefined; throw error; }));

  function search(text, { long = false } = {}) {
    current?.abort();
    current = new AbortController();
    const { signal } = current, key = getKey(), english = toEnglish(text).text || text;
    const from = (bank, extra) => (page) => bank(english, { page, long, signal, ...extra });
    const sections = [
      { id: 'biblioteca', name: 'Biblioteca incluida', auto: true, load: async (page) => { const { searchLibrary = allBanks.searchLibrary } = banks; return searchLibrary(text, english, await library(), { page, long }); } },
    ];
    if (external) {
      sections.push(key
        ? { id: 'freesound', name: 'Freesound', auto: true, load: from(banks.searchFreesound, { key }) }
        : { id: 'openverse', name: 'Freesound', auto: false, load: from(banks.searchOpenverse) });
      sections.push({ id: 'wikimedia', name: 'Wikimedia', auto: true, load: from(banks.searchCommons) });
    }
    return { english, sections };
  }

  return { search, cancel: () => current?.abort() };
}

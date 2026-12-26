// «Añadir sonido»: cuatro caminos y un solo sitio que recordar.
import { glyph, pick } from './dom.js';
import { openSheet } from './sheet.js';
import { searchView } from './search.js';
import { createView } from './create.js';
import { recordView } from './record.js';
import { fileView } from './file.js';

const VIEWS = { buscar: searchView, crear: createView, grabar: recordView, archivo: fileView };

/** `again`: con qué se hizo un botón con IA, para pedir otra versión. */
export function openAdd(app, way = 'buscar', { again } = {}) {
  let view;
  const sheet = openSheet({ title: 'Añadir sonido', tall: true, onclose: () => view?.leave?.() });
  const ways = pick([
    ['buscar', glyph('search'), 'Buscar'], ['crear', glyph('spark'), 'Con IA'], ['grabar', glyph('mic'), 'Grabar'], ['archivo', glyph('folder'), 'Archivo'],
  ], way, (id) => go(id), { class: 'ways' });

  function go(id, words = '', made) {
    view?.leave?.();
    ways.set(id); sheet.foot.replaceChildren();
    view = VIEWS[id](app, { go, text: words, again: made, sheet, close: sheet.close });
    sheet.body.replaceChildren(ways, view.el);
    sheet.body.scrollTop = 0;
  }
  go(way, '', again);
  return sheet;
}

// «Añadir sonido»: cuatro caminos y un solo sitio que recordar.
import { glyph, pick } from './dom.js';
import { openSheet } from './sheet.js';
import { searchView } from './search.js';
import { createView } from './create.js';
import { recordView } from './record.js';
import { fileView } from './file.js';

const VIEWS = { buscar: searchView, crear: createView, grabar: recordView, archivo: fileView };

export function openAdd(app, way = 'buscar', text = '') {
  let view;
  const sheet = openSheet({ title: 'Añadir sonido', tall: true, onclose: () => view?.leave?.() });
  const ways = pick([
    ['buscar', glyph('search'), 'Buscar'], ['crear', glyph('spark'), 'Con IA'], ['grabar', glyph('mic'), 'Grabar'], ['archivo', glyph('folder'), 'Archivo'],
  ], way, (id) => go(id), { class: 'ways' });

  function go(id, words = '') {
    view?.leave?.();
    ways.set(id);
    view = VIEWS[id](app, { go, text: words, close: sheet.close });
    sheet.body.replaceChildren(ways, view.el);
    sheet.body.scrollTop = 0;
  }
  go(way, text);
  return sheet;
}

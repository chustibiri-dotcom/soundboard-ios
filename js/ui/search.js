// Buscar sonidos en los bancos y ponerlos en la botonera.
import { MINE } from '../board.js';
import { normalize } from '../translate.js';
import { IDEAS } from '../finder.js';
import { suggestIcon } from '../icons.js';
import { shortName } from '../venice.js';
import { h, glyph, clock, loading, press } from './dom.js';
import { toast } from './toast.js';

let last = { text: '', long: false }; // al volver a abrir se sigue donde se estaba

export function searchView(app, { go, text }) {
  const { board, finder, preview, player, importer } = app;
  if (text) last = { ...last, text };
  const input = h('input', { type: 'search', id: 'search', placeholder: 'Lobo, puerta, tambor…', enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', 'aria-label': 'Qué sonido buscas', value: last.text });
  const results = h('div', { class: 'results' });
  const lengths = h('div', { class: 'wrap', role: 'group', 'aria-label': 'Duración' }, [[false, 'Efectos cortos'], [true, 'Ambientes largos']].map(([long, label]) => h('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(long === last.long), onclick: (e) => { last.long = long; for (const b of lengths.children) press(b, b === e.currentTarget); search(); },
  }, label)));
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); input.blur(); search(); } }, input);
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 650); });

  /** El nombre del botón es lo que se ha buscado: los títulos de los bancos suelen ser ilegibles. */
  function nameFor(sound) {
    const base = sound.bank === 'Biblioteca libre' ? sound.title.replace(/ \d+$/, '') : shortName(last.text);
    const taken = new Set(board.mine().map((p) => normalize(p.name)));
    let name = base;
    for (let n = 2; taken.has(normalize(name)); n++) name = `${base} ${n}`;
    return name;
  }

  async function take(sound, button) {
    button.disabled = true; button.replaceChildren('…');
    try {
      const response = await fetch(sound.audio);
      if (!response.ok) throw new Error('El banco no ha dejado descargar este sonido.');
      const pad = await importer.add({
        id: sound.id, kind: 'buscado', bytes: await response.arrayBuffer(), mime: response.headers.get('content-type')?.split(';')[0] || 'audio/mpeg',
        name: nameFor(sound), icon: suggestIcon(`${last.text} ${sound.title}`),
        credit: { title: sound.title, author: sound.author, bank: sound.bank, page: sound.page, license: sound.license },
      });
      taken(button);
      app.added(pad);
      toast(`«${pad.name}» está en Mis sonidos`, { action: 'Cambiar', onaction: () => app.edit(pad.id) });
    } catch (error) {
      button.disabled = false; button.replaceChildren('Añadir');
      toast(error instanceof TypeError ? 'No he podido descargar este sonido. Prueba con otro.' : error.message);
    }
  }
  function taken(button) { button.disabled = true; button.className = 'take taken'; button.replaceChildren(glyph('check'), 'Añadido'); }

  function row(sound) {
    const attempt = h('button', { type: 'button', class: 'try', 'aria-label': `Escuchar ${sound.title}`, onclick: () => {
      app.engine.unlock();
      preview.toggle(sound.id, sound.audio, (state) => { attempt.className = `try ${state}`; attempt.replaceChildren(glyph(state === 'on' ? 'stop' : 'play')); });
    } }, glyph('play'));
    const button = h('button', { type: 'button', class: 'take', 'aria-label': `Añadir ${sound.title}`, onclick: () => take(sound, button) }, 'Añadir');
    if (board.get(sound.id)) taken(button);
    return h('div', { class: 'sound' }, attempt, h('div', null, h('strong', null, sound.title), h('small', null, [clock(sound.duration), sound.author, sound.license.label].filter(Boolean).join(' · '))), button);
  }

  function ownRow(pad) {
    const star = h('button', { type: 'button', class: 'fav', 'aria-label': `Favorito: ${pad.name}`, 'aria-pressed': String(board.isFavorite(pad.id)), onclick: async () => { press(star, await board.toggleFavorite(pad.id)); app.refresh(); } }, glyph('star'));
    const tab = board.tabs().find((t) => t.id === (pad.tab ?? MINE));
    return h('div', { class: 'sound' }, h('button', { type: 'button', class: 'try', 'aria-label': `Tocar ${pad.name}`, onclick: () => { app.engine.unlock(); player.launch(pad.id); } }, glyph('play')), h('div', null, h('strong', null, pad.name), h('small', null, tab?.name)), star);
  }

  const createInstead = (words) => h('button', { type: 'button', class: 'key go', onclick: () => go('crear', words) }, glyph('spark'), 'Créalo con IA');

  function section(part, onSettled) {
    const list = h('div'), foot = h('div'), el = h('section', { 'data-bank': part.id }, h('h3', null, part.name), list, foot);
    let page = 1;
    async function load() {
      foot.replaceChildren(loading());
      try {
        const found = await part.load(page++);
        list.append(...found.sounds.map(row));
        foot.replaceChildren(...(found.more ? [h('button', { type: 'button', class: 'chip', onclick: load }, 'Ver más')] : []));
        el.hidden = !list.children.length;
        onSettled(found.sounds.length);
      } catch (error) {
        if (error.name === 'AbortError') return;
        page--;
        const keyed = part.id === 'openverse' && error.kind === 'limit';
        foot.replaceChildren(h('p', { class: 'hint' }, keyed ? 'Hoy ya no quedan búsquedas sin clave. Con tu clave gratuita de Freesound no hay ese límite.' : error.message ?? 'Este banco no responde.'),
          h('button', { type: 'button', class: 'chip', onclick: keyed || error.kind === 'key' ? () => app.settingsSheet('freesound') : load }, keyed || error.kind === 'key' ? 'Poner la clave' : 'Reintentar'));
        onSettled(0, true);
      }
    }
    if (part.auto) load();
    else foot.replaceChildren(h('p', { class: 'hint' }, 'El banco más grande. Sin clave deja hacer 10 búsquedas al día; con la tuya, que es gratis, se busca solo.'),
      h('div', { class: 'wrap' }, h('button', { type: 'button', class: 'chip', onclick: load }, 'Buscar aquí'), h('button', { type: 'button', class: 'chip', onclick: () => app.settingsSheet('freesound') }, 'Poner mi clave')));
    return el;
  }

  function search() {
    clearTimeout(timer);
    preview.stop();
    const words = input.value.trim();
    last.text = words;
    if (words.length < 2) { finder.cancel(); showIdeas(); return; }
    const own = board.find(words).slice(0, 6), { sections } = finder.search(words, { long: last.long });
    const nothing = h('div', { class: 'notice', hidden: true }, h('p', null, `No encuentro nada para «${words}». Prueba con otra palabra o descríbelo y que lo cree la inteligencia artificial.`), createInstead(words));
    let left = sections.filter((s) => s.auto).length, total = own.length;
    const settled = (count, failed) => { total += count + (failed ? 1 : 0); if (--left <= 0) nothing.hidden = total > 0; };
    results.replaceChildren(
      ...(own.length ? [h('section', { 'data-bank': 'propios' }, h('h3', null, 'En tu botonera'), own.map(ownRow))] : []),
      ...sections.map((s) => section(s, settled)), nothing,
      ...(app.external ? [h('p', { class: 'hint' }, 'Cada sonido guarda su autor y su licencia. Las licencias «NC» no permiten usos comerciales.')] : []),
    );
  }

  function showIdeas() {
    results.replaceChildren(h('section', null, h('h3', null, 'Prueba con'), h('div', { class: 'wrap' }, IDEAS.map((idea) => h('button', { type: 'button', class: 'chip', onclick: () => { input.value = idea; search(); } }, idea)))),
      h('p', { class: 'hint' }, app.external ? 'Escribe en español: la app traduce y busca en la biblioteca incluida, en Freesound y en Wikimedia.' : 'En esta vista previa solo hay una muestra de la biblioteca. La app publicada busca en los 522 sonidos incluidos, en Freesound y en Wikimedia.'));
  }

  if (last.text) search(); else showIdeas();
  return { el: h('div', { class: 'field' }, form, lengths, results), leave: () => { clearTimeout(timer); preview.stop(); finder.cancel(); } };
}

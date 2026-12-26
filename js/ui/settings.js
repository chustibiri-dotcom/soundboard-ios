// Ajustes: claves, sonido, pantalla, copia y ayuda.
import { packBackup, readBackup } from '../backup.js';
import { MINE } from '../board.js';
import { countSaved } from '../offline.js';
import { h, glyph, pick, toggle } from './dom.js';
import { openSheet } from './sheet.js';
import { toast } from './toast.js';
import { veniceForm, freesoundForm } from './keys.js';

const OCULUS = 'https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/', CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const group = (title, ...content) => h('section', { class: 'group' }, h('h3', null, title), ...content);

export function openSettings(app, focus) {
  const { settings, board, engine, external } = app;
  const sheet = openSheet({ title: 'Ajustes', tall: true, done: 'Listo' });
  const set = (key) => (value) => { settings.set(key, value); app.apply(key); };
  const sections = [];

  sections.push(
    group('Sonido',
      toggle('De uno en uno', settings.get('solo'), set('solo'), 'Al tocar un botón se para lo que estuviera sonando.'),
      toggle('Mezclar con otras apps', settings.get('mix'), set('mix'), 'Deja sonar tu música de fondo. A cambio, el iPhone en silencio también calla la botonera.')),
    group('Pantalla',
      h('div', { class: 'field' }, h('span', null, 'Tamaño de los botones'), pick([['s', 'Pequeños'], ['m', 'Medianos'], ['l', 'Grandes']], settings.get('size'), set('size'))),
      toggle('No apagar la pantalla', settings.get('awake'), set('awake'), 'Mientras la botonera esté a la vista.')),
  );
  if (external) {
    const venice = veniceForm(app), freesound = freesoundForm(app);
    venice.verify();
    sections.push(
      group('Crear con IA', h('p', { class: 'hint' }, 'Con tu clave de Venice puedes describir un sonido o escribir una frase, y se crea al momento.'), venice.el, venice.help),
      group('Buscar en Freesound', h('p', { class: 'hint' }, 'El mayor banco de efectos. Es gratis para uso personal y necesita una clave tuya.'), freesound.el, freesound.help),
    );
    if (focus) requestAnimationFrame(() => document.getElementById(`${focus}-key`)?.scrollIntoView({ block: 'center' }));
  }
  sections.push(
    group('Copia de tus sonidos', h('p', { class: 'hint' }, 'Un archivo con tus sonidos, favoritos y cambios. Sirve para guardarlos o para pasarlos del iPhone al iPad por AirDrop. No incluye las claves.'), backupButtons(app, sheet)),
  );
  if (board.hiddenCount()) sections.push(h('button', { type: 'button', class: 'key plain wide', onclick: async (e) => { e.currentTarget.remove(); await board.restoreHidden(); app.refresh(); toast('Botones recuperados'); } }, `Recuperar ${board.hiddenCount() === 1 ? 'el botón quitado' : `los ${board.hiddenCount()} botones quitados`}`));

  const offline = h('p', { class: 'hint' });
  if (app.offlineFiles.length) countSaved(app.offlineFiles).then((n) => { offline.textContent = n >= app.offlineFiles.length ? 'Todos los sonidos están guardados: la botonera funciona sin conexión.' : `Guardados ${n} de ${app.offlineFiles.length} sonidos para usar sin conexión. Se completa solo.`; }, () => {});

  sections.push(h('div', null,
    h('details', { id: 'help' }, h('summary', null, '¿No se oye?'), h('ol', null,
      h('li', null, 'Sube el volumen con los botones laterales mientras suena algo.'),
      h('li', null, 'Mira si el sonido está saliendo por unos auriculares o un altavoz Bluetooth.'),
      h('li', null, 'Reinicia el sonido con el botón de abajo.'),
      h('li', null, 'Si sigue igual, activa el modo compatible. Con iOS 26.0 y 26.1 hay fallos conocidos: conviene actualizar.')),
      h('div', { class: 'field' }, h('button', { type: 'button', class: 'key plain', onclick: () => { engine.reset(); engine.unlock(); app.player.launch('correcto'); } }, 'Reiniciar el sonido y probar'),
        toggle('Modo compatible', engine.mode === 'element', (on) => { settings.set('compatible', on); app.apply('compatible'); }, 'Los botones responden un poco más tarde.'))),
    h('details', null, h('summary', null, 'Trucos'), h('ul', null,
      h('li', null, 'Mantén pulsado «Parar todo» para que el sonido se apague poco a poco.'),
      h('li', null, 'Los sonidos cortos vuelven a empezar si los tocas otra vez. Los largos y los que se repiten se paran. Se cambia en cada botón.'),
      h('li', null, 'Con «Editar» puedes arrastrar los botones para ordenarlos.'))),
    credits(app), offline));

  sheet.body.append(...sections);
  return sheet;
}

function backupButtons(app, sheet) {
  const { board, store } = app;
  async function save(button) {
    button.disabled = true;
    try {
      const pads = board.mine(), audio = new Map();
      for (const pad of pads) { const a = await store.getAudio(pad.id); if (a) audio.set(pad.id, a); }
      const day = new Date().toLocaleDateString('sv'), name = `Botonera ${day}.botonera`;
      const file = new File(packBackup({ pads, audio, state: board.snapshot() }), name, { type: 'application/octet-stream' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const url = URL.createObjectURL(file); h('a', { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    } catch (error) { if (error.name !== 'AbortError') toast(error.message); } finally { button.disabled = false; }
  }
  async function load(file) {
    try {
      const { pads, audio, state } = readBackup(await file.arrayBuffer());
      for (const pad of pads) if (!board.get(pad.id)) await store.putAudio(pad.id, audio.get(pad.id));
      const count = await board.merge({ pads, state });
      app.refresh();
      toast(count ? `${count === 1 ? 'Ha entrado 1 sonido nuevo' : `Han entrado ${count} sonidos nuevos`}` : 'Ya tenías todos los sonidos de esta copia');
      if (count) { sheet.close(); app.show(MINE); }
    } catch (error) { toast(error.message); }
  }
  const input = h('input', { type: 'file', id: 'backup-file', class: 'hidden', onchange: () => { const [file] = input.files; input.value = ''; if (file) load(file); } });
  return h('div', { class: 'wrap' }, input, app.external && h('button', { type: 'button', class: 'key plain', onclick: (e) => save(e.currentTarget) }, glyph('share'), 'Guardar copia'), h('label', { class: 'key plain', for: 'backup-file' }, glyph('folder'), 'Cargar copia'));
}

function credits({ board, catalog }) {
  const list = h('ul');
  const fill = () => {
    const originals = catalog.pads.map((p) => p.credit && { name: p.name, ...p.credit }), own = board.mine().filter((p) => p.credit).map((p) => ({ name: p.name, ...p.credit }));
    list.replaceChildren(...[...own, ...originals].filter(Boolean).map((c) => h('li', null, `${c.name}: ${c.author}, `, c.page ? link(c.page, c.bank || 'origen') : c.bank, ' (', c.license.url ? link(c.license.url, c.license.label) : c.license.label, ')')));
  };
  return h('details', { ontoggle: (e) => { if (e.target.open && !list.children.length) fill(); } }, h('summary', null, 'Créditos y licencias'),
    h('p', { class: 'hint' }, 'Los sonidos de serie son de uso libre (CC0) salvo los de Oculus, que piden citar: «', link(OCULUS, 'Oculus Audio Pack 01'), '», de Oculus VR, LLC, con licencia ', link(CC_BY, 'CC BY 4.0'), '; recortados, mezclados e igualados de volumen.'),
    h('p', { class: 'hint' }, 'Los que creas con Venice son para tu uso: los modelos de ElevenLabs no permiten repartirlos sueltos ni en colecciones.'),
    h('p', { class: 'hint' }, 'Dibujos: Fluent Emoji High Contrast © Microsoft (MIT). Ordenar arrastrando: SortableJS (MIT). Letra: Sofia Sans (OFL).'), list);
}

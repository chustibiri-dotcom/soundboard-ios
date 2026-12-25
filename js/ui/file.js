// Cargar sonidos que ya están en el iPhone o el iPad.
import { nameFromFile } from '../importer.js';
import { h, glyph } from './dom.js';
import { toast } from './toast.js';

export function fileView(app, { close }) {
  const input = h('input', { type: 'file', id: 'files', accept: 'audio/*,.mp3,.m4a,.wav,.aac,.aif,.aiff,.flac,.caf,video/mp4,video/quicktime', multiple: true, class: 'hidden', onchange: () => load([...input.files]) });
  const status = h('p', { class: 'hint', role: 'status' }, 'Vale cualquier audio de la app Archivos (MP3, M4A, WAV…) y también el sonido de un vídeo. Puedes elegir varios a la vez.');
  const button = h('label', { class: 'key go wide', for: 'files' }, glyph('folder'), 'Elegir archivos');

  async function load(files) {
    if (!files.length) return;
    const added = [], failed = [];
    for (const [i, file] of files.entries()) {
      status.textContent = files.length > 1 ? `Añadiendo ${i + 1} de ${files.length}…` : 'Añadiendo…';
      try { added.push(await app.importer.add({ bytes: await file.arrayBuffer(), mime: file.type || 'audio/mpeg', kind: 'archivo', name: nameFromFile(file.name) })); app.added(added.at(-1)); }
      catch (error) { failed.push(`${file.name}: ${error.message}`); }
    }
    input.value = '';
    if (failed.length) { status.className = 'error'; status.textContent = failed.join('\n'); }
    if (!added.length) return;
    if (added.length === 1 && !failed.length) { close(); app.edit(added[0].id); return; }
    toast(added.length === 1 ? `«${added[0].name}» está en Mis sonidos` : `${added.length} sonidos añadidos a Mis sonidos`);
    if (!failed.length) close();
  }

  return { el: h('div', { class: 'results' }, input, button, status) };
}

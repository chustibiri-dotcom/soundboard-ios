// Cambiar un botón. Todo se guarda al momento: no hay que aceptar nada.
import { COLORS, NAME_MAX, playback } from '../pad.js';
import { ICONS, suggestIcon } from '../icons.js';
import { normalize } from '../translate.js';
import { peaks } from '../pcm.js';
import { h, icon, glyph, pick, slider, toggle, press, clock } from './dom.js';
import { openSheet } from './sheet.js';
import { toast } from './toast.js';

const SHORTEST = 0.05; // segundos que tienen que quedar al recortar

/** `again`: si se ofrece pedir otra versión de lo hecho con IA. */
export function openEdit(app, id, { again: offer = true } = {}) {
  const { board, sounds, player, engine } = app;
  let pad = board.get(id), frame = 0;
  if (!pad) return null;
  const sheet = openSheet({ title: 'Cambiar botón', tall: true, done: 'Listo', onclose: () => cancelAnimationFrame(frame) });

  async function change(changes, { redraw = true } = {}) {
    try { pad = await board.edit(id, changes); } catch (error) { toast(error.message); return; }
    paintSample();
    if (redraw) app.refresh();
  }

  // Cabecera: el propio botón, para probarlo, y su nombre
  const sample = h('button', { type: 'button', class: 'pad sample', 'aria-label': 'Escuchar', onclick: () => { engine.unlock(); player.launch(id); } });
  function paintSample() {
    sample.dataset.color = pad.color;
    sample.replaceChildren(h('i', { class: 'sweep' }), icon(pad.icon), h('span', { class: 'mark' }, pad.loop && glyph('loop')), h('b', null, pad.name));
  }
  const name = h('input', { type: 'text', id: 'pad-name', maxlength: NAME_MAX, value: pad.name, autocomplete: 'off', enterkeyhint: 'done',
    onchange: () => { if (name.value.trim()) change({ name: name.value }); else name.value = pad.name; }, onkeydown: (e) => { if (e.key === 'Enter') name.blur(); } });
  const favorite = h('button', { type: 'button', class: 'chip row', 'aria-pressed': String(board.isFavorite(id)), onclick: async () => { press(favorite, await board.toggleFavorite(id)); app.refresh(); } }, glyph('star'), 'Favorito');

  // Volumen: el centro es el normal
  const loudness = h('small');
  const describe = (v) => { loudness.textContent = v === 100 ? 'Normal' : v === 0 ? 'Mudo' : `${v} %`; };
  const volume = slider({ min: 0, max: 200, step: 5, value: Math.round(pad.volume * 100), label: 'Volumen del botón',
    oninput: (v) => { describe(v); engine.adjust({ ...pad, volume: v / 100 }); }, onchange: (v) => change({ volume: v / 100 }, { redraw: false }) });
  describe(Math.round(pad.volume * 100));

  const again = pick([['restart', 'Empieza otra vez'], ['stop', 'Se para']], playback(pad).again, (value) => change({ again: value }, { redraw: false }));
  const loop = toggle('Que se repita sin parar', pad.loop, async (on) => { engine.stop(id); await change({ loop: on }); again.set(playback(pad).again); });

  const colors = h('div', { class: 'colors', role: 'group', 'aria-label': 'Color' }, COLORS.map((color) => h('button', { type: 'button', 'data-color': color, 'aria-label': color, 'aria-pressed': String(color === pad.color), onclick: (e) => { for (const b of colors.children) press(b, b === e.currentTarget); change({ color }); } })));

  function iconPicker() {
    const list = h('div', { class: 'icons' });
    const search = h('input', { type: 'search', placeholder: 'Perro, campana, coche…', 'aria-label': 'Buscar icono', autocomplete: 'off', enterkeyhint: 'search', oninput: () => fill() });
    function fill() {
      const words = normalize(search.value), wanted = words && suggestIcon(words);
      const found = ICONS.filter((i) => !words || normalize(i.label).includes(words) || i.id === wanted);
      list.replaceChildren(...found.map((i) => h('button', { type: 'button', 'aria-label': i.label, title: i.label, 'aria-pressed': String(i.id === pad.icon), onclick: (e) => { for (const b of list.children) press(b, b === e.currentTarget); change({ icon: i.id }); } }, icon(i.id))));
      if (!found.length) list.append(h('p', { class: 'hint' }, 'Ninguno'));
    }
    return h('details', { ontoggle: (e) => { if (e.target.open && !list.children.length) fill(); } }, h('summary', null, 'Cambiar icono'), h('div', { class: 'field' }, search, list));
  }

  async function remove() {
    const { name: gone } = pad;
    const undo = await app.remove(id);
    sheet.close();
    toast(`«${gone}» eliminado`, { action: 'Deshacer', onaction: undo });
  }
  async function restore() { engine.stop(id); pad = await board.reset(id); app.refresh(); sheet.close(); openEdit(app, id); }

  const credit = pad.credit && h('p', { class: 'hint' }, `Sonido: «${pad.credit.title}», de ${pad.credit.author} (${pad.credit.license.label}). `, pad.credit.page && h('a', { href: pad.credit.page, target: '_blank', rel: 'noopener noreferrer' }, pad.credit.bank || 'Ver origen'));
  const made = pad.made ?? (pad.prompt && { kind: 'sonido', text: pad.prompt });
  const origin = pad.kind === 'ia' && h('div', { class: 'field' }, h('p', { class: 'hint' }, `Creado con IA: «${pad.prompt}»`),
    offer && made && app.external && !pad.job && h('div', { class: 'wrap' }, h('button', { type: 'button', class: 'key plain', onclick: () => { sheet.close(); app.again(made); } }, glyph('spark'), 'Otra versión con IA')));
  const trimmer = h('div', { class: 'field' });

  paintSample();
  sheet.body.append(
    h('div', { class: 'head-edit' }, sample, h('div', { class: 'field' }, h('label', { for: 'pad-name', class: 'legend' }, 'Nombre'), name, h('div', { class: 'wrap' }, favorite))),
    ...(pad.job ? [h('p', { class: 'notice' }, 'Este sonido todavía se está creando. Cuando esté listo podrás recortarlo y cambiar su volumen.')] : [
      h('div', { class: 'field' }, h('div', { class: 'row' }, h('span', { class: 'legend grow' }, 'Volumen'), loudness), volume),
      trimmer, loop, h('div', { class: 'field' }, h('span', null, 'Si lo toco mientras suena'), again),
    ]),
    h('div', { class: 'field' }, h('span', null, 'Color'), colors), iconPicker(),
    ...[credit, origin].filter(Boolean),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'danger', onclick: remove }, 'Eliminar botón'), h('span', { class: 'grow' }), board.isEdited(id) && h('button', { type: 'button', class: 'linkish', onclick: restore }, 'Volver al original')),
  );
  if (!pad.job) sounds.get(pad).then((buffer) => { if (sheet.dialog.open) buildTrimmer(buffer); }, () => trimmer.append(h('p', { class: 'error' }, 'No he podido abrir este sonido.')));

  /** La onda con dos asas para quedarse con un trozo. */
  function buildTrimmer(buffer) {
    const total = buffer.duration;
    let start = pad.start, end = pad.end ?? total;
    const canvas = h('canvas'), lane = h('div', { class: 'lane' }), cutA = h('div', { class: 'cut' }), cutB = h('div', { class: 'cut' }), head = h('div', { class: 'head' });
    const length = h('small');
    const grips = [['start', 'Principio'], ['end', 'Final']].map(([side, label]) => h('div', { class: `grip ${side}`, role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': total.toFixed(2) }));
    lane.append(cutA, cutB, head, ...grips);
    trimmer.replaceChildren(h('div', { class: 'row' }, h('span', { class: 'legend grow' }, 'Recortar'), length), h('div', { class: 'wave' }, canvas, lane));

    const paint = () => {
      const a = (start / total) * 100, b = (end / total) * 100;
      cutA.style.left = 0; cutA.style.width = `${a}%`; cutB.style.left = `${b}%`; cutB.style.right = 0;
      grips[0].style.left = `${a}%`; grips[1].style.left = `${b}%`;
      grips[0].setAttribute('aria-valuenow', start.toFixed(2)); grips[1].setAttribute('aria-valuenow', end.toFixed(2));
      length.textContent = end - start > total - 0.02 ? clock(total) : `${clock(end - start)} de ${clock(total)}`;
    };
    const move = (side, time) => { if (side === 'start') start = Math.min(Math.max(0, time), end - SHORTEST); else end = Math.max(Math.min(total, time), start + SHORTEST); paint(); };
    const save = async () => { engine.stop(id); await change({ start, end: end >= total - 0.005 ? null : end, seam: null }, { redraw: false }); player.launch(id); };

    grips.forEach((grip, i) => {
      const side = i ? 'end' : 'start';
      let offset = null;
      const timeAt = (x) => { const box = lane.getBoundingClientRect(); return ((x - box.left) / box.width) * total; };
      grip.addEventListener('pointerdown', (e) => { grip.setPointerCapture(e.pointerId); offset = timeAt(e.clientX) - (i ? end : start); });
      grip.addEventListener('pointermove', (e) => { if (offset !== null) move(side, timeAt(e.clientX) - offset); });
      grip.addEventListener('pointerup', () => { if (offset === null) return; offset = null; engine.unlock(); save(); });
      grip.addEventListener('pointercancel', () => { offset = null; });
      grip.addEventListener('keydown', (e) => { const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key]; if (step) { e.preventDefault(); move(side, (i ? end : start) + step); save(); } });
    });

    // Onda
    const { width, height } = canvas.getBoundingClientRect(), ratio = devicePixelRatio || 1, inset = 22;
    canvas.width = width * ratio; canvas.height = height * ratio;
    const pen = canvas.getContext('2d'), bars = Math.floor((width - inset * 2) / 4);
    const levels = peaks(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), bars), top = Math.max(...levels, 0.001);
    pen.scale(ratio, ratio); pen.fillStyle = '#F4F0E6';
    levels.forEach((v, i) => { const tall = Math.max(2, (v / top) * (height - 22)); pen.fillRect(inset + i * 4, (height - tall) / 2, 2.6, tall); });

    paint();
    (function follow() {
      const p = engine.progress(id), box = lane.clientWidth;
      head.style.setProperty('--x', p ? `${((start + p.elapsed) / total) * box}px` : '-99px');
      sample.classList.toggle('on', Boolean(p)); sample.style.setProperty('--p', p ? p.elapsed / p.length : 0);
      frame = requestAnimationFrame(follow);
    }());
  }
  return sheet;
}

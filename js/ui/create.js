// Crear un sonido describiéndolo, con la clave de Venice del usuario.
import { h, glyph, icon, pick, toggle, clock } from './dom.js';
import { MINE } from '../board.js';
import { toast } from './toast.js';
import { veniceForm } from './keys.js';

const IDEAS = ['Un ovni aterrizando', 'Puerta de castillo abriéndose', 'Monstruo roncando', 'Multitud decepcionada', 'Nave que despega', 'Burbujas en un caldero'];
let draft = '';

export function createView(app, { text }) {
  const { settings, maker, board, player, external } = app;
  const el = h('div', { class: 'results' });
  let alive = true, current = null;
  if (text) draft = text;

  function askKey() {
    const form = veniceForm(app, { onsaved: (key) => { if (key) { toast('Venice está conectado'); compose(); } } });
    el.replaceChildren(h('p', null, 'Describe cualquier sonido y Venice lo crea en unos segundos. Hace falta tu clave de Venice, que solo se pone una vez.'), form.el, form.help);
  }

  function compose() {
    let seconds, loop;
    const area = h('textarea', { id: 'prompt', rows: 3, maxlength: 400, placeholder: 'Un ovni aterrizando en el jardín', enterkeyhint: 'done', oninput: () => { draft = area.value; ready(); } });
    area.value = draft;
    const error = h('p', { class: 'error', role: 'alert', hidden: true });
    const cost = h('p', { class: 'hint' });
    const button = h('button', { type: 'button', class: 'key go wide', onclick: () => make({ text: area.value.trim(), seconds, loop }, error, button) }, glyph('spark'), 'Crear sonido');
    const ready = () => { button.disabled = area.value.trim().length < 3; };
    const quote = async () => {
      const price = await maker.price(seconds ?? 5).catch(() => null);
      cost.textContent = price ? `Cuesta unos ${price.toLocaleString('es-ES', { maximumSignificantDigits: 2 })} $ de tu saldo de Venice${seconds ? '' : ' (por 5 segundos)'}.` : '';
    };
    el.replaceChildren(
      h('label', { class: 'field' }, h('span', null, '¿Qué quieres oír?'), area),
      h('div', { class: 'line' }, IDEAS.map((idea) => h('button', { type: 'button', class: 'chip', onclick: () => { area.value = draft = idea; ready(); } }, idea))),
      h('div', { class: 'field' }, h('span', null, 'Duración'), pick([['', 'Auto'], ['2', '2 s'], ['5', '5 s'], ['10', '10 s'], ['20', '20 s']], '', (v) => { seconds = v ? Number(v) : undefined; quote(); })),
      toggle('Que se repita sin parar', false, (on) => { loop = on || undefined; }, 'Para lluvia, motores, murmullos…'),
      error, button, cost,
    );
    ready(); quote();
  }

  async function make(order, error, button) {
    app.engine.unlock();
    button.disabled = true; error.hidden = true;
    button.replaceChildren('Preparando…');
    try {
      current = await maker.create(order);
      app.show(MINE); // al cerrar la hoja se ve cómo se va creando
      if (alive) waiting(current, order);
      const pad = await current.done;
      app.added(pad);
      if (alive) finished(pad, order); else toast(`«${pad.name}» ya está en Mis sonidos`, { action: 'Tocar', onaction: () => player.launch(pad.id) });
    } catch (problem) {
      app.refresh();
      if (!alive) { toast(problem.message); return; }
      if (problem.kind === 'key') { askKey(); toast(problem.message); return; }
      compose();
      const box = el.querySelector('.error'); box.textContent = problem.message; box.hidden = false;
    }
  }

  const sample = (pad, props) => h('button', { type: 'button', class: 'pad sample', 'data-color': pad.color, ...props }, h('i', { class: 'sweep' }), icon(pad.icon), h('b', null, pad.name));

  function waiting({ pad }) {
    const bar = h('i');
    const tick = setInterval(() => { const p = maker.progress(pad.id); if (p === null || !alive) clearInterval(tick); else bar.style.setProperty('--p', Math.max(0.04, p)); }, 300);
    el.replaceChildren(h('div', { class: 'making-now' }, sample(pad, { disabled: true }), h('p', null, 'Creando el sonido…'), h('div', { class: 'meter' }, bar), h('p', { class: 'hint' }, 'Puedes cerrar esta hoja: aparecerá en Mis sonidos.')));
  }

  function finished(pad, order) {
    player.launch(pad.id);
    const { plan } = current;
    el.replaceChildren(
      h('div', { class: 'making-now' }, sample(pad, { 'data-sample': pad.id, 'aria-label': `Tocar ${pad.name}`, onclick: () => { app.engine.unlock(); player.launch(pad.id); } }), h('p', { class: 'ok' }, `Guardado en Mis sonidos (${clock(pad.duration)})`)),
      h('div', { class: 'wrap' },
        h('button', { type: 'button', class: 'key', onclick: (e) => make({ ...order, plan }, h('p'), e.currentTarget) }, 'Otra versión'),
        h('button', { type: 'button', class: 'key', onclick: () => app.edit(pad.id) }, 'Cambiar nombre o recortar'),
        h('button', { type: 'button', class: 'key', onclick: async () => { const undo = await app.remove(pad.id); draft = order.text; compose(); toast('Sonido descartado', { action: 'Deshacer', onaction: undo }); } }, 'Descartar')),
      h('button', { type: 'button', class: 'key go wide', onclick: () => { draft = ''; compose(); } }, glyph('spark'), 'Crear otro'),
    );
  }

  if (!external) el.replaceChildren(h('div', { class: 'notice' }, h('p', null, 'En esta vista previa no se puede conectar con Venice. En la app publicada describes un sonido y se crea en unos segundos con tu clave.')));
  else if (settings.get('venice')) compose(); else askKey();
  return { el, leave: () => { alive = false; } };
}

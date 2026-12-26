// Elegir el modelo de Venice: «Modelo · nombre», que se abre para ver los demás con lo que cuesta cada uno.
import { chooseModel } from '../models.js';
import { h, loading, press } from './dom.js';

export const cents = (dollars) => { const n = dollars * 100; return n < 0.95 ? 'menos de 1 céntimo' : n > 99.5 ? `unos ${dollars.toFixed(2).replace('.', ',')} $` : `unos ${Math.ceil(n - 0.05)} céntimos`.replace('unos 1 céntimos', '1 céntimo'); };

/** El elegido para cada cosa. Si es el recomendado no se guarda: si un día cambia, cambia. */
export const chosenModel = ({ settings }, kind) => settings.get('models')[kind];

/**
 * `language()`: el idioma en el que tiene que hablar, si es para una frase. `guess(m)`: lo que costará, según la lista; `price(id)`: el precio oficial.
 * `onready(m)`: ya se sabe cuál se va a usar; `onpick(m)`: se ha elegido otro.
 */
export function modelList(app, kind, { language = () => undefined, price, guess, onready, onpick }) {
  const { ai, settings } = app, chosen = () => chosenModel(app, kind), name = h('span'), box = h('div', { class: 'field', role: 'group', 'aria-label': 'Modelo' }); let rows = [];
  const el = h('details', { class: 'models', ontoggle: () => { if (el.open) { el.scrollIntoView({ block: 'nearest' }); costs(); } } }, h('summary', null, name), box), title = (m) => name.replaceChildren(m ? `Modelo · ${m.name}` : 'Modelo');
  const costs = () => rows.forEach(({ m, cost }) => { const show = (p) => { if (p) cost.replaceChildren(cents(p).replace('unos ', '')); }; show(guess(m)); if (el.open && !m.now) price(m.id).then(show); });

  function take(m) {
    rows.forEach((r) => press(r.button, r.m === m)); title(m); el.open = false; el.firstChild.focus({ preventScroll: true });
    const { [kind]: _, ...others } = settings.get('models'); settings.set('models', m.best ? others : { ...others, [kind]: m.id }); onpick(m);
  }
  function option(m, now) {
    const cost = h('span', { class: 'cost' }), button = h('button', { type: 'button', 'aria-pressed': String(m === now), onclick: () => take(m) }, h('strong', null, m.name), cost, h('small', null, [m.best && 'Recomendado', m.note].filter(Boolean).join(' · ')));
    return { m, cost, button };
  }

  async function load() {
    const usual = chooseModel(kind, null); if (!rows.length) { if (!chosen() || chosen() === usual.id) { title(usual); onready(usual); } else title(null); box.replaceChildren(loading()); }
    try {
      const models = await ai.models(kind, language()), now = chooseModel(kind, models, chosen(), language()), same = models.find((m) => m.id === now.id);
      rows = models.map((m) => option(m, same)); box.replaceChildren(...rows.map((r) => r.button)); title(same); onready(same); costs();
    } catch { rows = []; box.replaceChildren(h('p', { class: 'hint' }, 'No ha llegado la lista de modelos de Venice.'), h('div', { class: 'wrap' }, h('button', { type: 'button', class: 'chip', onclick: load }, 'Reintentar'))); }
  }
  load(); return { el, costs, reload: load };
}

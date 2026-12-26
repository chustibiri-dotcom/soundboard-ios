// Crear un botón con la clave de Venice: un sonido que se describe o una frase que se dice. El precio se ve antes, y el modelo se puede elegir.
import { ideasFor } from '../ai.js';
import { MINE } from '../board.js';
import { estimate, secondsFor } from '../models.js';
import { h, glyph, loading, pick, toggle } from './dom.js';
import { phraseFields } from './frase.js';
import { veniceForm } from './keys.js';
import { cents, chosenModel, modelList } from './modelos.js';
import { toast } from './toast.js';
import { createVersions } from './versiones.js';

const KINDS = [['sonido', 'Un sonido'], ['frase', 'Una frase']], ASK = { sonido: '¿Qué quieres oír?', frase: '¿Qué tiene que decir?' }, LENGTHS = [2, 5, 10, 20];
const drafts = { sonido: '', frase: '' }; // lo que se estaba escribiendo, por si se cierra sin crear
let last = 'sonido';

/** `text`: lo que se ha buscado sin suerte. `again`: con qué se hizo un botón ({ kind, text… }), para pedir otra versión. */
export function createView(app, { text, again: made, sheet }) {
  const { settings, ai, maker, player, external } = app, draft = made ? { sonido: '', frase: '', [made.kind]: made.text } : drafts, el = h('div', { class: 'results' });
  let kind = made?.kind ?? (text ? 'sonido' : last), seconds = made?.seconds, loop = made?.loop, phrase = null, versions = null, wanted = '', creating = null, cost = null, asking = 0, alive = true;
  if (text) draft.sonido = text;
  const button = h('button', { type: 'button', class: 'key go', onclick: make }), done = h('button', { type: 'button', class: 'key', onclick: () => sheet.close() }, 'Listo');

  function askKey() {
    const form = veniceForm(app, { onsaved: (key) => { if (key) { toast('Venice está conectado'); compose(); } } }); sheet.foot.replaceChildren();
    el.replaceChildren(h('p', null, 'Describe un sonido o escribe una frase, y Venice los crea en unos segundos. Hace falta tu clave de Venice, que solo se pone una vez.'), form.el, form.help);
  }

  // —— Abajo: el botón, con lo que cuesta, y las versiones que han ido llegando ——
  /** Con otro texto, o en otro idioma, ya no es otra versión: es otro botón, y el anterior se queda. */
  const wish = () => `${phrase?.language ?? ''} ${draft[kind].trim()}`, repeats = () => Boolean(versions?.any && wish() === wanted);
  function paint() {
    const again = repeats(), price = cost && cents(cost); button.disabled = Boolean(creating) || draft[kind].trim().length < 2; button.classList.toggle('two', again && !creating);
    button.replaceChildren(...(creating ? ['Creando…'] : again ? ['Otra versión', ...(price ? [h('small', null, price)] : [])] : [glyph('spark'), price ? `Crear · ${price}` : 'Crear']));
  }
  function progress({ pad }) {
    if (!pad?.job) return loading(); const bar = h('i'), paint = () => bar.style.setProperty('--p', Math.max(0.04, maker.progress(pad.id) ?? 0)); paint();
    const tick = setInterval(() => { if (alive && creating?.pad === pad) paint(); else clearInterval(tick); }, 300); return h('div', { class: 'meter' }, bar);
  }
  function foot(error) {
    const some = Boolean(versions?.any), lines = []; paint();
    if (error) lines.push(h('p', { class: 'error', role: 'alert' }, error)); else if (creating) lines.push(progress(creating), h('p', { class: 'hint', role: 'status' }, 'Suena en cuanto llegue. Si cierras, aparecerá en Mis sonidos.'));
    else if (some) lines.push(h('div', { class: 'row' }, versions.note, versions.pad && h('button', { type: 'button', class: 'chip', onclick: edit }, 'Cambiar')));
    if (some) lines.push(versions.strip); sheet.foot.replaceChildren(lines.length ? h('div', { class: 'stack' }, lines, h('div', { class: 'pair' }, button, some && done)) : button);
  }
  function edit() { const mine = versions; app.edit(mine.pad.id, { again: false })?.dialog.addEventListener('close', () => mine.check()); }
  /** Lo que se haga ahora es otra cosa: lo anterior se queda como esté. */
  function settle() { versions = null; creating = null; }

  function compose() {
    const ideas = h('div', { class: 'scroll', role: 'group', 'aria-label': 'Ideas' }), hint = h('p', { class: 'hint' }, 'Escríbela en español o en inglés: la dirá en inglés.');
    phrase = kind === 'frase' ? phraseFields(app, { made: made?.kind === 'frase' ? made : null, onlanguage: () => { speak(); paint(); list.reload().then(quote); }, onchange: () => { quote(); } }) : null;
    const area = h('textarea', { id: 'prompt', rows: 2, maxlength: phrase ? 280 : 400, enterkeyhint: 'done', value: draft[kind], oninput: () => write(area.value) }), wipe = h('button', { type: 'button', class: 'wipe', 'aria-label': 'Borrar lo escrito', hidden: !draft[kind], onclick: () => { write(''); area.focus(); } }, glyph('close'));
    function write(words) { draft[kind] = words; if (area.value !== words) area.value = words; wipe.hidden = !words; paint(); if (phrase) { phrase.listen(words); quote(); } }
    function speak() { const all = ideasFor(kind, phrase?.language); area.placeholder = all[0]; hint.hidden = phrase?.language !== 'en'; ideas.replaceChildren(...all.map((idea) => h('button', { type: 'button', class: 'chip', onclick: () => write(idea) }, idea))); ideas.scrollLeft = 0; }

    const price = (model) => ai.price({ kind, text: area.value, seconds, model, ...phrase?.order() }).catch(() => null);
    async function quote() { const mine = ++asking, found = await price(chosenModel(app, kind)); if (mine === asking && alive) { cost = found; paint(); } }

    /** Lo que cambia con el modelo: las duraciones que admite, o las voces y cómo lo dice. */
    const own = h('div', { class: 'field' }), repeat = toggle('Que se repita sin parar', Boolean(loop), (on) => { loop = on || undefined; }, 'Para lluvia, motores, murmullos…');
    function fit(m) {
      if (phrase) { phrase.fit(m); return; } const able = [...new Set(LENGTHS.map((s) => secondsFor(kind, m, { asked: s })))], now = seconds ? String(secondsFor(kind, m, { asked: seconds })) : '';
      own.replaceChildren(h('span', null, 'Duración'), pick([['', 'Auto'], ...able.map((s) => [String(s), `${s} s`])], now, (v) => { seconds = v ? Number(v) : undefined; quote(); list.costs(); }, { 'aria-label': 'Duración' }));
    }
    const list = modelList(app, kind, { language: () => phrase?.language, price, guess: (m) => estimate(m, { seconds: secondsFor(kind, m, { asked: seconds }), characters: phrase ? area.value.trim().length || 1 : null }), onready: (m) => { fit(m); quote(); }, onpick: (m) => { fit(m); quote(); } });

    speak(); cost = null;
    el.replaceChildren(
      pick(KINDS, kind, (v) => { settle(); last = kind = v; compose(); }, { 'aria-label': 'Qué crear' }),
      h('div', { class: 'field' }, h('div', { class: 'line' }, h('label', { class: 'grow', for: 'prompt' }, ASK[kind]), phrase?.languages), h('div', { class: 'typing' }, area, wipe), hint, ideas),
      ...(phrase ? [phrase.el] : [own, repeat]), list.el);
    foot(); quote();
  }

  async function make() {
    const words = draft[kind].trim(), model = chosenModel(app, kind); if (!repeats()) versions = null; wanted = wish();
    const mine = versions ??= createVersions(app, { onchoose: () => { if (still()) foot(); } }), still = () => alive && versions === mine; app.engine.unlock(); creating = {}; foot();
    try {
      const { pad, plan, said, done: arrives } = await maker.create({ kind, text: words, model, ...(phrase ? phrase.order() : { seconds, loop, plan: mine.plan }) });
      mine.plan = plan; if (still()) { creating = { pad }; app.show(MINE); foot(); } // si ahora se cierra la hoja, se ve cómo se va creando
      const ready = await arrives; if (still()) creating = null; if (!ready) { if (still()) foot(); return; } // lo han eliminado mientras se creaba
      app.added(ready, { show: still() }); if (still()) mine.add(ready, said); else toast(`«${ready.name}» ya está en Mis sonidos`, { action: 'Tocar', onaction: () => player.launch(ready.id) });
    } catch (problem) {
      app.refresh(); if (!still()) { toast(problem.message); return; }
      creating = null; if (problem.kind === 'key') { settle(); askKey(); toast(problem.message); } else foot(problem.message);
    }
  }

  if (!external) el.replaceChildren(h('div', { class: 'notice' }, h('p', null, 'En esta vista previa no se puede conectar con Venice. En la app publicada describes un sonido o escribes una frase, y se crea en unos segundos con tu clave.')));
  else if (settings.get('venice')) compose(); else askKey();
  return { el, leave: () => { alive = false; if (versions?.any) draft[kind] = ''; } };
}

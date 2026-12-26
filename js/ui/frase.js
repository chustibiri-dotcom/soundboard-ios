// Una frase hablada: en qué idioma, cómo se dice, con qué acento y con qué voz. Lo que se elige se recuerda.
import { LANGUAGES, accentsFor, isEnglish, readHow, voiceIn, voicesFor, waysFor, writeHow } from '../voices.js';
import { h, pick, press } from './dom.js';

const last = { way: null, own: '' }, GROUPS = { Mujer: 'Voz de mujer', Hombre: 'Voz de hombre', Otras: 'Otras voces', Voces: 'Voces' };
const chip = (name, on, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick }, name);
/** Si lo elegido queda fuera de la tira, se acerca. */
const reveal = (strip) => { const on = strip.querySelector('[aria-pressed=true]'); if (on && on.offsetLeft + on.offsetWidth > strip.offsetLeft + strip.clientWidth) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - 40; };

/**
 * `onlanguage()`: ha cambiado el idioma, y con él los modelos que valen. `onchange()`: ha cambiado algo que puede cambiar el precio.
 * `made`: con qué se hizo una frase, para pedir otra versión: se empieza como estaba, sin cambiar los gustos guardados.
 */
export function phraseFields(app, { made, onlanguage, onchange }) {
  const { settings } = app, el = h('div', { style: 'display:contents' }), draft = made ? readHow(made.how) : last; let language = made?.language ?? settings.get('language'), touched = Boolean(made), m = null, shown = '', before = made;
  const languages = pick(LANGUAGES, language, (id) => { touched = true; settings.set('language', id); speak(id); }, { 'aria-label': 'Idioma' });
  /** La voz elegida para este idioma o, si no se ha elegido, la del otro: casi todos los modelos usan las mismas. */
  const voiceKey = (id = language) => `${m.id}·${id}`, liked = () => { const all = settings.get('voices'); return all[voiceKey()] ?? LANGUAGES.map(([id]) => all[voiceKey(id)]).find(Boolean); }, voice = () => voiceIn(m, language, before?.voice ?? liked()), accent = () => { const all = accentsFor(m, language), saved = before?.accent ?? settings.get('accents')[language]; return (all.find(([id]) => id === saved) ?? all[0])?.[0] ?? null; };
  function speak(id) { if (id === language) return; language = id; languages.set(id); onlanguage(); }

  function how() {
    const ways = waysFor(m); if (!ways.length) return h('p', { class: 'hint' }, `${m.name} habla a su manera: no se le puede decir cómo.`);
    const chips = ways.map(([id, name]) => chip(name, id === draft.way, () => { draft.way = draft.way === id ? null : id; chips.forEach((c, i) => press(c, ways[i][0] === draft.way)); warn(); onchange(); })), note = h('p', { class: 'hint' }), warn = () => { note.textContent = ways.find(([id]) => id === draft.way)?.[4] ?? ''; note.hidden = !note.textContent; }; warn();
    const input = h('input', { type: 'text', id: 'how', maxlength: 160, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'A tu manera: como un pirata cansado…', value: draft.own, oninput: () => { draft.own = input.value; }, onkeydown: (e) => { if (e.key === 'Enter') input.blur(); } });
    return h('div', { class: 'field' }, h('label', { for: 'how' }, '¿Cómo lo dice?'), h('div', { class: 'scroll two', role: 'group', 'aria-label': 'Cómo lo dice' }, chips), note, input);
  }

  /** Una tira con su nombre delante: «Acento», «Mujer», «Hombre». */
  const line = (name, label, chips) => h('div', { class: 'line' }, name && h('small', null, name), h('div', { class: 'scroll', role: 'group', 'aria-label': label }, chips));
  function cast() {
    const accents = accentsFor(m, language), groups = voicesFor(m, language), lines = [], voices = [];
    if (accents.length > 1) { const chips = accents.map(([id, name]) => chip(name, id === accent(), (e) => { before = before && { ...before, accent: null }; settings.set('accents', { ...settings.get('accents'), [language]: id }); chips.forEach((c) => press(c, c === e.currentTarget)); onchange(); })); lines.push(line('Acento', 'Acento', chips)); }
    for (const { name, voices: all } of groups) { const chips = all.map(([id, label]) => chip(label, id === voice(), (e) => { before = before && { ...before, voice: null }; settings.set('voices', { ...settings.get('voices'), [voiceKey()]: id }); voices.forEach((c) => press(c, c === e.currentTarget)); })); voices.push(...chips); lines.push(line(groups.length > 1 && name, GROUPS[name], chips)); }
    return lines.length ? h('div', { class: 'field cast' }, h('h3', null, 'Voz'), lines) : null;
  }

  return {
    el, languages, get language() { return language; },
    /** Si se escribe en inglés y no se ha tocado el idioma, se pone solo. */
    listen(text) { if (!touched) speak(isEnglish(text) ? 'en' : settings.get('language')); },
    fit(next) {
      const mark = JSON.stringify([next.id, language, next.voices]); if (mark === shown) return; m = next; shown = mark;
      el.replaceChildren(...[how(), cast()].filter(Boolean)); requestAnimationFrame(() => el.querySelectorAll('.scroll').forEach(reveal));
    },
    /** Lo elegido, sin lo que este modelo no admite. */
    order() { const ways = m ? waysFor(m) : []; return { language, ...(m && { how: ways.length ? writeHow(ways.some(([id]) => id === draft.way) ? draft.way : null, draft.own) : '', accent: accent(), voice: voice() }) }; },
  };
}

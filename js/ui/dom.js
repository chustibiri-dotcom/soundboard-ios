// Ayudas para construir la pantalla. Todo el texto entra como texto, nunca como HTML.
const SVG = 'http://www.w3.org/2000/svg';

export const $ = (selector, root = document) => root.querySelector(selector);

/** h('button', { class: 'key', onclick }, 'Texto') */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else if (key === 'style') el.style.cssText = value; // como atributo no lo deja la política de seguridad de la página
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(3).filter((c) => c !== undefined && c !== null && c !== false));
  return el;
}

function drawing(symbol, cls) {
  const svg = document.createElementNS(SVG, 'svg'), use = document.createElementNS(SVG, 'use');
  svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#${symbol}`);
  svg.append(use);
  return svg;
}
/** Dibujo de un botón de sonido. */
export const icon = (id) => drawing(`i-${id}`, 'icon');
/** Símbolo de la propia app (parar, buscar…). */
export const glyph = (name) => drawing(`g-${name}`, 'glyph');

export const press = (el, on) => el.setAttribute('aria-pressed', String(Boolean(on)));

/** «3,2 s» o «1:05» */
export function clock(seconds) {
  if (seconds === null || seconds === undefined) return '';
  if (seconds < 9.95) return `${seconds.toFixed(1).replace('.', ',')} s`;
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Interruptor con texto. */
export function toggle(label, checked, onchange, note) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked, onchange: () => onchange(input.checked) });
  return h('label', { class: 'switch' }, h('span', null, label, note && h('small', null, note)), input);
}

/** Selector de una opción entre pocas. */
export function pick(options, value, onpick, props = {}) {
  const buttons = options.map(([id, ...content]) => {
    const button = h('button', { type: 'button', 'aria-pressed': String(id === value), 'data-value': id, onclick: () => { set(id); onpick(id); } }, ...content);
    return button;
  });
  const set = (id) => buttons.forEach((b) => press(b, b.dataset.value === String(id)));
  return Object.assign(h('div', { ...props, class: `pick ${props.class ?? ''}`, role: 'group' }, buttons), { set });
}

/**
 * En el iPhone un deslizador solo se mueve si se agarra justo por el tirador.
 * Así responde en cualquier punto; el <input> sigue ahí para el teclado y VoiceOver.
 */
export function dragAnywhere(area, input) {
  const send = (type) => input.dispatchEvent(new Event(type));
  const move = (e) => {
    const box = area.getBoundingClientRect(), min = Number(input.min), max = Number(input.max);
    const value = min + Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * (max - min), before = input.value;
    input.value = value;
    if (input.value !== before) send('input');
  };
  let held = false;
  area.addEventListener('pointerdown', (e) => { if (e.button) return; held = true; area.setPointerCapture(e.pointerId); move(e); });
  area.addEventListener('pointermove', (e) => { if (held) move(e); });
  for (const type of ['pointerup', 'pointercancel']) area.addEventListener(type, () => { if (held) { held = false; send('change'); } });
}

/** Deslizador que pinta su recorrido. */
export function slider({ min, max, step, value, label, oninput, onchange, ...rest }) {
  const paint = () => input.style.setProperty('--v', `${((input.value - min) / (max - min)) * 100}%`);
  const input = h('input', {
    type: 'range', class: 'slider', min, max, step, 'aria-label': label, value, ...rest,
    oninput: () => { paint(); oninput?.(Number(input.value)); }, onchange: () => onchange?.(Number(input.value)),
  });
  paint();
  const area = h('div', { class: 'range' }, input);
  dragAnywhere(area, input);
  return area;
}

export const loading = () => h('div', { class: 'loading', 'aria-label': 'Cargando' }, h('i'), h('i'), h('i'));

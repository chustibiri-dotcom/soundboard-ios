// Las pestañas y los botones de sonido.
import { FAVORITES, MINE } from '../board.js';
import { arrange, isPhone } from '../layout.js';
import { createPresses } from '../press.js';
import { $, h, icon, glyph } from './dom.js';

export function createGrid({ board, engine, player, maker, onEdit, onAdd, onShow, onNote }) {
  const root = $('#board'), grid = $('#grid'), bar = $('#tabs');
  const elements = new Map(); // id → botón en pantalla
  let tab = FAVORITES, editing = false, sorter = null, still = false;

  function padElement(pad) {
    const el = h('button', { type: 'button', class: 'pad', 'data-id': pad.id, 'data-color': pad.color }, h('i', { class: 'sweep' }), icon(pad.icon), h('span', { class: 'mark' }, h('span', { class: 'time' })), h('b', null, pad.name));
    const mark = el.querySelector('.mark');
    if (editing) mark.replaceChildren(glyph('pencil'), h('span', { class: 'time', hidden: true }));
    else if (pad.job) { el.classList.add('making'); el.setAttribute('aria-label', `${pad.name}, creándose`); }
    else if (pad.loop) mark.prepend(glyph('loop'));
    if (editing) el.setAttribute('aria-label', `Editar ${pad.name}`);
    return el;
  }

  function renderTabs() {
    bar.replaceChildren(...board.tabs().map((t) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(t.id === tab), 'aria-controls': 'grid', 'data-tab': t.id, onclick: () => show(t.id) }, t.name)));
  }

  const emptyFavorites = () => h('div', { class: 'empty' }, h('h2', null, 'Aún no hay favoritos'), h('p', null, 'Toca «Editar», elige un botón de cualquier pestaña y márcalo como favorito.'));
  const emptyMine = () => h('div', { class: 'empty' }, h('h2', null, 'Pon aquí tus propios sonidos'), h('p', null, 'Búscalos, descríbelos para que los cree la inteligencia artificial, grábalos o cárgalos desde un archivo.'),
    h('div', { class: 'wrap' }, [['buscar', 'search', 'Buscar'], ['crear', 'spark', 'Crear con IA'], ['grabar', 'mic', 'Grabar'], ['archivo', 'folder', 'Archivo']].map(([way, g, label]) => h('button', { type: 'button', class: 'key', onclick: () => onAdd(way) }, glyph(g), label))));

  function render() {
    const pads = board.pads(tab);
    elements.clear();
    const nodes = pads.map((pad) => { const el = padElement(pad); elements.set(pad.id, el); return el; });
    grid.replaceChildren(...nodes);
    if (!nodes.length) grid.append(tab === MINE ? emptyMine() : tab === FAVORITES ? emptyFavorites() : h('div', { class: 'empty' }, h('p', null, 'Has quitado todos los botones de esta pestaña. Puedes recuperarlos en Ajustes.')));
    document.body.classList.toggle('editing', editing);
    for (const pad of pads) if (pad.job) paintMaking(pad.id);
    measure(); setSorter(); onShow(pads);
  }

  /** Reparte los botones. Si todo cabe sin desplazar, responden al apoyar el dedo. */
  function measure() {
    still = false;
    if (elements.size) {
      const style = getComputedStyle(grid), width = root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), height = root.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const plan = arrange({ count: elements.size, width, height, size: document.documentElement.dataset.size, phone: isPhone(innerWidth, innerHeight) });
      grid.style.setProperty('--columns', plan.columns); grid.style.setProperty('--tall', `${plan.height}px`); grid.style.setProperty('--gap', `${plan.gap}px`);
      still = plan.fits && !editing;
    }
    root.classList.toggle('still', still);
  }

  function show(id, { highlight } = {}) {
    const changed = id !== tab;
    tab = id;
    for (const button of bar.children) button.setAttribute('aria-selected', String(button.dataset.tab === id));
    bar.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    render();
    if (changed) root.scrollTop = 0;
    const el = highlight && elements.get(highlight);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('fresh'); el.addEventListener('animationend', () => el.classList.remove('fresh'), { once: true }); }
  }

  function paintMaking(id) {
    const el = elements.get(id), p = maker.progress(id);
    if (!el?.classList.contains('making')) return;
    el.style.setProperty('--p', p ?? 0);
    el.querySelector('.time').textContent = p === null ? '…' : `${Math.round(p * 100)} %`;
  }

  async function setSorter() {
    sorter?.destroy(); sorter = null;
    if (!editing || !elements.size) return;
    const { default: Sortable } = await import('../../vendor/sortable.js');
    if (!editing || sorter) return;
    sorter = Sortable.create(grid, {
      draggable: '.pad', animation: 160, delay: 110, delayOnTouchOnly: true, touchStartThreshold: 6, forceFallback: true, fallbackTolerance: 6,
      onEnd: () => board.arrange(tab, [...grid.querySelectorAll('.pad:not(.sortable-fallback)')].map((el) => el.dataset.id)),
    });
  }

  // Tocar
  const presses = createPresses({ instant: () => engine.instant, scrolls: () => !still, unlock: engine.unlock, launch: player.launch });
  const at = (e) => ({ x: e.clientX, y: e.clientY, pointerId: e.pointerId });
  const idOf = (e) => e.target.closest?.('.pad')?.dataset.id;
  grid.addEventListener('pointerdown', (e) => { const id = idOf(e); if (id && !editing && e.button === 0) presses.down(id, at(e)); });
  grid.addEventListener('pointerup', (e) => { const id = idOf(e); if (id && !editing) presses.up(id, at(e)); });
  grid.addEventListener('pointercancel', (e) => presses.cancel(at(e)));
  grid.addEventListener('click', (e) => {
    const id = idOf(e);
    if (!id) return;
    if (editing) onEdit(id); else presses.click(id);
  });
  grid.addEventListener('contextmenu', (e) => e.preventDefault());
  new ResizeObserver(() => measure()).observe(root);

  function setEditing(value) {
    editing = value;
    render();
    onNote(editing);
  }

  renderTabs();
  return { render, renderTabs, measure, show, setEditing, paintMaking, element: (id) => elements.get(id), get tab() { return tab; }, get editing() { return editing; } };
}

// Hojas que suben desde abajo (iPhone) o se abren en el centro (iPad).
import { h, glyph } from './dom.js';

/** El teclado del iPhone tapa la pantalla sin avisar: la hoja se ajusta a lo que queda a la vista. */
function fitToKeyboard(dialog) {
  const view = globalThis.visualViewport;
  if (!view) return () => {};
  const fit = () => { dialog.style.setProperty('--top', `${view.offsetTop}px`); dialog.style.setProperty('--height', `${view.height}px`); };
  view.addEventListener('resize', fit); view.addEventListener('scroll', fit);
  return () => { view.removeEventListener('resize', fit); view.removeEventListener('scroll', fit); };
}

/** `extra`: un botón más en la cabecera, junto al de cerrar. */
export function openSheet({ title, tall = false, done, extra, onclose }) {
  const body = h('div', { class: 'body' }), foot = h('div', { class: 'foot' });
  const heading = h('h2', null, title);
  const closer = h('button', { type: 'button', class: `close ${done ? 'done' : ''}`, 'aria-label': done ? undefined : 'Cerrar', onclick: () => dialog.close() }, done ?? glyph('close'));
  const header = h('header', null, heading, extra, closer);
  const card = h('div', { class: 'card' }, header, body, foot);
  const dialog = h('dialog', { class: `sheet ${tall ? 'tall' : ''}`, 'aria-label': title }, card);

  // Si la hoja se abre con el dedo aún apoyado, el clic que llega al levantarlo no es para ella.
  let touched = false;
  dialog.addEventListener('pointerdown', () => { touched = true; }, true);
  dialog.addEventListener('click', (e) => { if (!touched && e.detail) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { release(); moveToasts(); dialog.remove(); onclose?.(); });

  // Arrastrar la cabecera hacia abajo cierra la hoja, como en el resto del iPhone.
  let from = null;
  header.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { from = e.clientY; header.setPointerCapture(e.pointerId); } });
  header.addEventListener('pointermove', (e) => { if (from !== null) card.style.transform = `translateY(${Math.max(0, e.clientY - from)}px)`; });
  const drop = (e) => { if (from === null) return; const moved = e.clientY - from; from = null; card.style.transform = ''; if (e.type === 'pointerup' && moved > 90) dialog.close(); };
  header.addEventListener('pointerup', drop); header.addEventListener('pointercancel', drop);

  document.body.append(dialog);
  const release = fitToKeyboard(dialog);
  dialog.showModal();
  closer.blur();
  moveToasts(dialog);
  return { dialog, body, foot, close: () => dialog.close(), title: (text) => { heading.textContent = text; } };
}

/** Los avisos tienen que verse por encima de la hoja abierta. */
function moveToasts(dialog) {
  const toasts = document.getElementById('toasts');
  const open = dialog ?? [...document.querySelectorAll('dialog[open]')].pop();
  (open ?? document.body).append(toasts);
}

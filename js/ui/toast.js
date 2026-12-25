// Avisos breves, con una acción opcional («Deshacer», «Editar»…).
import { h } from './dom.js';

export function toast(message, { action, onaction, ms = action ? 6000 : 3200 } = {}) {
  const box = document.getElementById('toasts');
  const close = () => { clearTimeout(timer); el.remove(); };
  const el = h('div', { class: 'toast' }, h('span', null, message), action && h('button', { type: 'button', onclick: () => { close(); onaction(); } }, action));
  while (box.children.length > 1) box.firstChild.remove();
  box.append(el);
  const timer = setTimeout(close, ms);
  return close;
}

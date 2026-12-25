// Grabar un sonido con el micrófono.
import { startRecording, LIMIT } from '../recorder.js';
import { h, glyph } from './dom.js';
import { toast } from './toast.js';

const START = `Toca para empezar y toca otra vez para acabar. Hasta ${LIMIT} segundos.`;

export function recordView(app, { close }) {
  const { engine, importer, board } = app;
  if (!app.external) return { el: h('div', { class: 'results' }, h('div', { class: 'notice' }, h('p', null, 'En esta vista previa no se puede grabar. En la app publicada tocas el micrófono, grabas y se guarda como un botón más.'))) };
  const time = h('p', { class: 'clock' }, '0:00'), meter = h('i'), hint = h('p', { class: 'hint' }, START);
  const button = h('button', { type: 'button', class: 'record', 'aria-label': 'Grabar', onclick: () => (session ? finish() : begin()) }, glyph('mic'));
  let session = null, busy = false, left = false;

  function idle() { hint.textContent = START; session = null; busy = false; button.classList.remove('on'); button.setAttribute('aria-label', 'Grabar'); button.replaceChildren(glyph('mic')); time.textContent = '0:00'; meter.style.setProperty('--level', '0%'); engine.recording = false; }

  async function begin() {
    if (busy) return;
    busy = true;
    engine.stopAll(); engine.recording = true;
    try {
      session = await startRecording({ onLevel: (level, seconds) => {
        const db = level > 0 ? 20 * Math.log10(level) : -60;
        meter.style.setProperty('--level', `${Math.min(100, Math.max(0, 100 + db * 1.9)).toFixed(0)}%`);
        time.textContent = `0:${String(Math.floor(seconds)).padStart(2, '0')}`;
        if (seconds >= LIMIT && session) finish();
      } });
      busy = false;
      if (left) { session.cancel(); idle(); return; }
      button.classList.add('on'); button.setAttribute('aria-label', 'Parar y guardar'); button.replaceChildren(glyph('stop')); hint.textContent = 'Grabando. Toca para acabar y guardarlo.';
    } catch (error) { idle(); toast(error.message); }
  }

  async function finish() {
    if (busy) return;
    busy = true;
    const current = session; session = null;
    try {
      const sound = await current.stop();
      const count = board.mine().filter((p) => p.kind === 'grabado').length + 1;
      const pad = await importer.add({ ...sound, kind: 'grabado', name: `Grabación ${count}`, icon: 'studio-microphone' });
      idle(); app.added(pad); close(); app.edit(pad.id);
    } catch (error) { idle(); toast(error.message); }
  }

  return {
    el: h('div', { class: 'recorder' }, button, time, h('div', { class: 'vu', 'aria-hidden': 'true' }, meter), hint),
    leave: () => { left = true; if (session) { session.cancel(); idle(); } },
  };
}

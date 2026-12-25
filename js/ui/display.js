// El visor: qué suena, el nivel y el avance de cada botón.
import { $ } from './dom.js';

const FLOOR = -42; // dB que ya no encienden ningún segmento

export function createDisplay({ engine, get, padElement }) {
  const now = $('#now'), vu = $('#vu'), stop = $('#stop');
  let frame = 0, shown = 0, note = '', lit = new Set();

  function names() {
    const playing = engine.playing.map((id) => get(id)?.name).filter(Boolean);
    if (playing.length > 2) return `${playing.length} sonidos a la vez`;
    return playing.join(' + ') || 'Botonera';
  }

  /** Botones que suenan, texto del visor y tecla de parar. */
  function refresh() {
    const playing = new Set(engine.playing);
    for (const id of lit) if (!playing.has(id)) { const el = padElement(id); el?.classList.remove('on'); el?.style.removeProperty('--p'); if (el) el.querySelector('.time').textContent = ''; }
    for (const id of playing) padElement(id)?.classList.add('on');
    lit = playing;
    stop.classList.toggle('live', playing.size > 0);
    const text = note || names();
    if (now.textContent !== text) now.textContent = text;
    now.classList.toggle('note', Boolean(note));
    if (!frame && playing.size) frame = requestAnimationFrame(draw);
  }

  function draw() {
    const level = engine.level(), db = level > 0 ? 20 * Math.log10(level) : FLOOR;
    shown = Math.max(Math.min(1, Math.max(0, 1 - db / FLOOR)), shown - 0.035);
    vu.style.setProperty('--level', `${(shown * 100).toFixed(1)}%`);
    for (const id of engine.playing) {
      const el = padElement(id), p = engine.progress(id);
      if (!el || !p) continue;
      el.style.setProperty('--p', (p.elapsed / p.length).toFixed(3));
      if (!p.loop) { const time = el.querySelector('.time'), left = String(Math.max(1, Math.ceil(p.length - p.elapsed))); if (time.textContent !== left) time.textContent = left; }
    }
    frame = engine.playing.length || shown > 0 ? requestAnimationFrame(draw) : 0;
  }

  return { refresh, note(text) { note = text ?? ''; refresh(); } };
}

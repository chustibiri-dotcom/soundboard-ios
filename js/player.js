// Qué pasa al tocar un botón: sonar, volver a empezar, pararse o esperar a que se cargue.
import { playback } from './pad.js';

export function createPlayer({ engine, sounds, get, solo = () => false, onError = () => {}, onBusy = () => {} }) {
  const pending = new Set(); // botones tocados cuyo sonido aún se está cargando

  function start(pad, buffer) {
    if (solo()) engine.stopAll();
    engine.play(pad, buffer);
  }

  async function launch(id) {
    const pad = get(id);
    if (!pad) return;
    if (pad.job) { onBusy(pad); return; }
    const stops = playback(pad).again === 'stop';
    if (engine.isPlaying(id) && stops) { engine.stop(id); return; }
    const ready = sounds.peek(pad);
    if (ready) { start(pad, ready); return; }
    if (pending.has(id)) { if (stops) pending.delete(id); return; }
    pending.add(id);
    try {
      const buffer = await sounds.get(pad);
      if (pending.has(id)) start(pad, buffer);
    } catch (error) { onError(error, pad); } finally { pending.delete(id); }
  }

  function stopAll(fade) { pending.clear(); engine.stopAll(fade); }

  return { launch, stopAll };
}

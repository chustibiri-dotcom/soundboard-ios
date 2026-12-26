// Crea botones con Venice. Encolar cuesta dinero, así que el botón se guarda con su
// recibo (job) antes de esperar: si se cierra la app, al volver se recoge sin pagar otra vez.
// Las frases que se dicen al momento no dejan recibo: llegan en segundos o se piden otra vez.
import { makePad } from './pad.js';

const LOST = ['content', 'server', 'expired', 'forbidden', 'request']; // ya no va a llegar

export function createMaker({ venice, ai, board, importer, onChange = () => {}, newId = () => globalThis.crypto.randomUUID?.() ?? `ia-${Date.now()}` }) {
  const progress = new Map(); // botones que se están creando → avance de 0 a 1

  /** El botón que se había preparado, ya con su sonido: las medidas las pone el importador. */
  const complete = ({ job, duration, start, end, gain, ...fields }, sound) => importer.add({ ...sound, ...fields });

  async function follow(pad) {
    progress.set(pad.id, 0); onChange(pad.id);
    try {
      const sound = await venice.collect(pad.job, { onProgress: (p) => { progress.set(pad.id, p); onChange(pad.id); } });
      const now = board.get(pad.id); // puede haber cambiado de nombre o haberse eliminado mientras tanto
      if (!now) { venice.finish(pad.job); return null; }
      const finished = await complete(now, sound);
      venice.finish(pad.job);
      return finished;
    } catch (error) {
      if (LOST.includes(error.kind)) await board.remove(pad.id);
      throw error;
    } finally { progress.delete(pad.id); onChange(pad.id); }
  }

  /**
   * Prepara, encarga y sigue un botón. `done` se cumple cuando ya se puede tocar.
   * Lo que se dice al momento no entra en el tablero hasta que llega: así no puede quedar un botón mudo.
   */
  async function create(order) {
    const { job, speech, plan, said, pad: raw } = await ai.order(order), fields = { id: newId(), kind: 'ia', ...raw, created: Date.now() };
    if (speech) { const pad = makePad(fields); return { pad, said, done: venice.speak(speech).then((sound) => complete(pad, sound)) }; }
    const pad = await board.add({ ...fields, job });
    return { pad, plan, said, done: follow(pad) };
  }

  /** Recoge los que quedaron a medias. */
  const resume = () => Promise.allSettled(board.mine().filter((p) => p.job && !progress.has(p.id)).map(follow));

  return { create, resume, progress: (id) => progress.get(id) ?? null };
}

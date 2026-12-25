// Crea sonidos con Venice. Encolar cuesta dinero, así que el botón se guarda con su
// recibo (job) antes de esperar: si se cierra la app, al volver se recoge sin pagar otra vez.
const LOST = ['content', 'server', 'expired', 'forbidden', 'request']; // ya no va a llegar

export function createMaker({ venice, board, importer, onChange = () => {}, newId = () => globalThis.crypto.randomUUID?.() ?? `ia-${Date.now()}`, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const progress = new Map(); // botones que se están creando → avance de 0 a 1
  let chosen;

  /** El mejor modelo de efectos. Solo se recuerda si se ha encontrado. */
  const model = () => (chosen ??= findModel().catch((error) => { chosen = undefined; throw error; }));

  async function findModel() {
    for (let attempt = 0; attempt < 3; attempt++) { // alguna vez la lista de Venice llega sin ellos
      if (attempt) await wait(800);
      const [best] = await venice.effectModels();
      if (best) return best;
    }
    throw new Error('Venice no ofrece ahora mismo ningún modelo de efectos de sonido.');
  }

  async function follow(pad) {
    progress.set(pad.id, 0); onChange(pad.id);
    try {
      const sound = await venice.collect(pad.job, { onProgress: (p) => { progress.set(pad.id, p); onChange(pad.id); } });
      const now = board.get(pad.id); // puede haber cambiado de nombre o haberse eliminado mientras tanto
      if (!now) { venice.finish(pad.job); return null; }
      const { job, duration, start, end, gain, ...fields } = now;
      const finished = await importer.add({ ...sound, ...fields });
      venice.finish(pad.job);
      return finished;
    } catch (error) {
      if (LOST.includes(error.kind)) await board.remove(pad.id);
      throw error;
    } finally { progress.delete(pad.id); onChange(pad.id); }
  }

  /** Prepara, encarga y sigue un sonido. `done` se cumple cuando ya se puede tocar. */
  async function create({ text, seconds, loop, plan }) {
    const best = await model();
    plan ??= await venice.plan(text);
    const settings = { ...plan, seconds: seconds ?? plan.seconds, loop: loop ?? plan.loop };
    const job = await venice.queue({ model: best, prompt: settings.prompt, seconds: settings.seconds, loop: settings.loop });
    const pad = await board.add({ id: newId(), kind: 'ia', name: plan.name, icon: plan.icon, prompt: text, loop: settings.loop, duration: settings.seconds, job, created: Date.now() });
    return { pad, plan, done: follow(pad) };
  }

  /** Recoge los que quedaron a medias. */
  const resume = () => Promise.allSettled(board.mine().filter((p) => p.job && !progress.has(p.id)).map(follow));

  return { create, resume, price: async (seconds) => venice.price(await model(), seconds), progress: (id) => progress.get(id) ?? null };
}

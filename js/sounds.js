// Carga y descodifica los sonidos, y guarda en memoria los más usados.
const MB = 1024 * 1024;

/** Descodifica sin despertar el audio, así se puede hacer antes del primer toque. */
export async function decodeAudio(bytes) {
  const Offline = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  return new Offline(2, 1, 48000).decodeAudioData(bytes);
}

export function createSounds({ store, fetch = (...a) => globalThis.fetch(...a), decode = decodeAudio, budget = 140 * MB, lanes = 3 }) {
  const ready = new Map();   // id → sonido listo; el último usado va al final
  const loading = new Map(); // id → promesa
  let round = 0;

  const size = (buffer) => buffer.length * buffer.numberOfChannels * 4;

  function keep(id, buffer) {
    ready.delete(id); ready.set(id, buffer);
    let total = [...ready.values()].reduce((sum, b) => sum + size(b), 0);
    for (const [old, b] of ready) {
      if (total <= budget || old === id) break;
      ready.delete(old); total -= size(b);
    }
  }

  async function bytesOf(pad) {
    if (pad.file) {
      const response = await fetch(pad.file);
      if (!response.ok) throw new Error('No se ha podido descargar el sonido.');
      return response.arrayBuffer();
    }
    const audio = await store.getAudio(pad.id);
    if (!audio) throw new Error('Este sonido ya no está en el dispositivo.');
    return audio.bytes;
  }

  function peek(pad) {
    const buffer = ready.get(pad.id);
    if (buffer) { ready.delete(pad.id); ready.set(pad.id, buffer); }
    return buffer;
  }

  function get(pad) {
    const known = peek(pad);
    if (known) return Promise.resolve(known);
    if (!loading.has(pad.id)) {
      loading.set(pad.id, bytesOf(pad).then(decode).then((buffer) => { keep(pad.id, buffer); return buffer; }).finally(() => loading.delete(pad.id)));
    }
    return loading.get(pad.id);
  }

  /** Deja listos los sonidos de una pestaña. Si se cambia de pestaña, abandona la anterior. */
  async function warm(pads) {
    const mine = ++round, queue = pads.filter((p) => !p.job && !ready.has(p.id));
    await Promise.all(Array.from({ length: lanes }, async () => {
      while (queue.length && mine === round) await get(queue.shift()).catch(() => {});
    }));
  }

  return { peek, get, warm, keep, forget: (id) => { ready.delete(id); } };
}

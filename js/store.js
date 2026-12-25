// Lo que se guarda en el dispositivo: sonidos propios (IndexedDB) y ajustes (localStorage).
const NAME = 'botonera';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('pads', { keyPath: 'id' });
      request.result.createObjectStore('audio');
      request.result.createObjectStore('state');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** iOS a veces no contesta al abrir la base de datos: mejor un aviso que quedarse esperando. */
const within = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(reject, ms, new Error('sin respuesta')))]);

const explain = (error) => new Error(error?.name === 'QuotaExceededError' ? 'No queda sitio en el dispositivo para guardar más sonidos.' : 'El dispositivo no deja abrir los sonidos guardados. Cierra la app y vuelve a abrirla.', { cause: error });

export async function openStore({ patience = 4000 } = {}) {
  let db = null, saved;

  /** Ejecuta una operación. iOS cierra la base de datos en segundo plano: si pasa, se abre otra vez. */
  async function run(name, mode, action, retry = true) {
    try {
      db ??= await within(open(), patience);
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(name, mode), request = action(tx.objectStore(name));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = tx.onerror = () => reject(tx.error ?? request.error);
      });
    } catch (error) {
      if (!retry || error?.name === 'QuotaExceededError') throw explain(error);
      db = null;
      return run(name, mode, action, false);
    }
  }

  try {
    db = await within(open(), patience);
    const [state, pads] = await within(Promise.all([run('state', 'readonly', (s) => s.get('board')), run('pads', 'readonly', (s) => s.getAll())]), patience);
    saved = { state, pads };
  } catch (error) { return memoryStore({ lost: error?.name !== 'SecurityError' }); }

  return {
    persistent: true, lost: false,
    /** Lo que había guardado al abrir. */
    saved,
    saveState: (state) => run('state', 'readwrite', (s) => s.put(structuredClone(state), 'board')),
    putPad: (pad) => run('pads', 'readwrite', (s) => s.put(pad)),
    deletePad: (id) => run('pads', 'readwrite', (s) => s.delete(id)),
    putAudio: (id, audio) => run('audio', 'readwrite', (s) => s.put(audio, id)),
    getAudio: (id) => run('audio', 'readonly', (s) => s.get(id)),
    /** Borra los audios que ya no tienen botón. Se hace al abrir, para que «Deshacer» siempre funcione. */
    async sweep(ids) {
      const known = new Set(ids), keys = await run('audio', 'readonly', (s) => s.getAllKeys());
      for (const key of keys) if (!known.has(key)) await run('audio', 'readwrite', (s) => s.delete(key));
    },
  };
}

/** Si no se puede guardar, la app funciona igual pero olvida al cerrarse. `lost`: había algo y no se ha podido leer. */
function memoryStore({ lost }) {
  const audio = new Map();
  return {
    persistent: false, lost, saved: { state: undefined, pads: [] }, saveState: async () => {}, putPad: async () => {}, deletePad: async () => {},
    putAudio: async (id, a) => { audio.set(id, a); }, getAudio: async (id) => audio.get(id), sweep: async () => {},
  };
}

/** Ajustes sencillos. Las claves se quedan aquí, en el dispositivo, y no salen en las copias. */
export function openSettings(defaults, storage) {
  const PREFIX = 'botonera.', values = { ...defaults };
  try { storage ??= globalThis.localStorage; } catch { /* prohibido: los ajustes duran hasta cerrar */ }
  for (const key of Object.keys(defaults)) {
    try { const saved = storage.getItem(PREFIX + key); if (saved !== null) values[key] = JSON.parse(saved); } catch { /* se queda el valor por defecto */ }
  }
  return {
    get: (key) => values[key],
    set(key, value) { values[key] = value; try { storage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; } },
  };
}

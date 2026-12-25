// Guarda la app y sus sonidos para que funcionen sin conexión.
const SOUNDS = 'botonera-sonidos';

export async function registerWorker() {
  if (!('serviceWorker' in navigator) || !globalThis.isSecureContext) return false;
  try {
    const registration = await navigator.serviceWorker.register('sw.js');
    let last = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 3600e3) { last = Date.now(); registration.update().catch(() => {}); } });
    await navigator.serviceWorker.ready;
    return true;
  } catch { return false; }
}

const path = (file) => new URL(file, document.baseURI).href;

/** Cuántos de estos archivos están ya guardados. */
export async function countSaved(files) {
  if (!('caches' in globalThis)) return 0;
  const saved = new Set((await (await caches.open(SOUNDS)).keys()).map((r) => r.url));
  return files.filter((f) => saved.has(path(f))).length;
}

/** Descarga lo que falta, poco a poco, sin estorbar a lo que se está usando. */
export async function saveForOffline(files, onProgress = () => {}) {
  const cache = await caches.open(SOUNDS), saved = new Set((await cache.keys()).map((r) => r.url));
  const queue = files.filter((f) => !saved.has(path(f)));
  let done = files.length - queue.length, misses = 0;
  onProgress(done);
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length && misses < 5) {
      const file = queue.shift();
      try { const response = await fetch(file); if (!response.ok) throw new Error(file); await cache.put(path(file), response); onProgress(++done); } catch { misses++; }
    }
  }));
  return done;
}

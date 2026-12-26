// Hace que la botonera funcione sin conexión.
// VERSION y SHELL los escribe «npm run preparar»; no se tocan a mano.
const VERSION = '2997fff8be66';
const SHELL = [
 "./",
 "manifest.webmanifest",
 "catalogo.json",
 "biblioteca/indice.json",
 "css/app.css",
 "fuentes/sofia-500.woff2",
 "fuentes/sofia-600.woff2",
 "fuentes/sofia-700.woff2",
 "fuentes/sofia-800.woff2",
 "iconos/app-180.png",
 "iconos/app-192.png",
 "iconos/app-512.png",
 "iconos/sprite.svg",
 "js/ai.js",
 "js/app.js",
 "js/backup.js",
 "js/banks.js",
 "js/board.js",
 "js/engine.js",
 "js/finder.js",
 "js/icons.js",
 "js/importer.js",
 "js/layout.js",
 "js/maker.js",
 "js/models.js",
 "js/offline.js",
 "js/pad.js",
 "js/pcm.js",
 "js/player.js",
 "js/press.js",
 "js/preview.js",
 "js/recorder.js",
 "js/sounds.js",
 "js/store.js",
 "js/translate.js",
 "js/ui/add.js",
 "js/ui/create.js",
 "js/ui/display.js",
 "js/ui/dom.js",
 "js/ui/edit.js",
 "js/ui/file.js",
 "js/ui/frase.js",
 "js/ui/grid.js",
 "js/ui/keys.js",
 "js/ui/modelos.js",
 "js/ui/record.js",
 "js/ui/search.js",
 "js/ui/settings.js",
 "js/ui/sheet.js",
 "js/ui/toast.js",
 "js/ui/versiones.js",
 "js/venice.js",
 "js/voices.js",
 "vendor/sortable.js"
];

const APP = `botonera-app-${VERSION}`, SOUNDS = 'botonera-sonidos';
const isSound = (path) => /\/(sonidos|biblioteca)\/[^/]+\.mp3$/.test(path);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP);
    await cache.addAll(SHELL.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('botonera-app-') && name !== APP) await caches.delete(name);
    await self.clients.claim();
  })());
});

/** Safari pide los audios a trozos y no acepta otra cosa que un trozo como respuesta. */
async function slice(response, range) {
  const bytes = await response.arrayBuffer(), [, from, to] = /bytes=(\d*)-(\d*)/.exec(range) ?? [], size = bytes.byteLength;
  const start = from ? Number(from) : Math.max(0, size - Number(to)), end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (!(start <= end)) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(bytes.slice(start, end + 1), { status: 206, headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

async function sound(request) {
  const range = request.headers.get('range'), url = request.url, cache = await caches.open(SOUNDS);
  const saved = await cache.match(url);
  if (saved) return range ? slice(saved, range) : saved;
  const response = await fetch(url);
  if (response.status !== 200) return response;
  await cache.put(url, response.clone()).catch(() => {}); // sin sitio: suena igual, pero no se guarda
  return range ? slice(response, range) : response;
}

async function shell(request) {
  const cache = await caches.open(APP);
  const saved = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
  return saved ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return; // los bancos y Venice van directos
  event.respondWith(isSound(url.pathname) ? sound(request) : shell(request));
});

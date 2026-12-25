import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../js/player.js';
import { createSounds } from '../js/sounds.js';
import { makePad } from '../js/pad.js';

const pads = Object.fromEntries([
  { id: 'perro', name: 'Perro', duration: 1 }, { id: 'lluvia', name: 'Lluvia', duration: 10, loop: true }, { id: 'nuevo', name: 'Nuevo', duration: 0, job: { model: 'm', queue_id: 'q' } },
].map((p) => [p.id, makePad(p)]));

function setup({ ready = true, solo = false } = {}) {
  const log = [], waiting = [];
  const playing = new Set();
  const engine = {
    isPlaying: (id) => playing.has(id), play(pad) { playing.add(pad.id); log.push(`play ${pad.id}`); },
    stop(id) { playing.delete(id); log.push(`stop ${id}`); }, stopAll(f) { playing.clear(); log.push(f ? `stopAll ${f}` : 'stopAll'); },
  };
  const sounds = { peek: (pad) => (ready ? { pad } : undefined), get: (pad) => new Promise((resolve, reject) => waiting.push({ resolve: () => resolve({ pad }), reject })) };
  const player = createPlayer({ engine, sounds, get: (id) => pads[id], solo: () => solo, onError: (e, pad) => log.push(`error ${pad?.id ?? ''}`), onBusy: (pad) => log.push(`busy ${pad.id}`) });
  return { player, log, waiting };
}

test('un efecto corto vuelve a empezar; uno en bucle se para', () => {
  const { player, log } = setup();
  player.launch('perro'); player.launch('perro'); player.launch('lluvia'); player.launch('lluvia');
  assert.deepEqual(log, ['play perro', 'play perro', 'play lluvia', 'stop lluvia']);
});

test('de uno en uno: cada botón corta los demás', () => {
  const { player, log } = setup({ solo: true });
  player.launch('lluvia'); player.launch('perro');
  assert.deepEqual(log, ['stopAll', 'play lluvia', 'stopAll', 'play perro']);
});

test('si aún no está cargado, suena en cuanto lo esté y una sola vez', async () => {
  const { player, log, waiting } = setup({ ready: false });
  const first = player.launch('perro'); player.launch('perro');
  waiting.forEach((w) => w.resolve()); await first;
  assert.deepEqual(log, ['play perro']);
});

test('«Parar todo» también anula lo que estaba cargando', async () => {
  const { player, log, waiting } = setup({ ready: false });
  const first = player.launch('perro'); player.stopAll();
  waiting[0].resolve(); await first;
  assert.deepEqual(log, ['stopAll']);
});

test('volver a tocar un bucle que está cargando lo anula', async () => {
  const { player, log, waiting } = setup({ ready: false });
  const first = player.launch('lluvia'); player.launch('lluvia');
  waiting[0].resolve(); await first;
  assert.deepEqual(log, []);
});

test('avisa si un sonido no se puede cargar o si todavía se está creando', async () => {
  const { player, log, waiting } = setup({ ready: false });
  const first = player.launch('perro'); waiting[0].reject(new Error('x')); await first;
  player.launch('nuevo'); player.launch('no-existe');
  assert.deepEqual(log, ['error perro', 'busy nuevo']);
});

const fakeBuffer = (seconds) => ({ length: seconds * 48000, numberOfChannels: 1, duration: seconds });

test('los sonidos se descargan una vez y quedan listos', async () => {
  let fetches = 0;
  const sounds = createSounds({ fetch: async () => { fetches++; return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; }, store: {}, decode: async () => fakeBuffer(1) });
  const pad = makePad({ id: 'a', name: 'a', file: 'sonidos/a.mp3', kind: 'serie' });
  assert.equal(sounds.peek(pad), undefined);
  await Promise.all([sounds.get(pad), sounds.get(pad)]);
  assert.equal(fetches, 1); assert.equal(sounds.peek(pad).duration, 1);
});

test('los sonidos propios salen de lo guardado en el dispositivo', async () => {
  const sounds = createSounds({ fetch: () => assert.fail('no hay que descargar'), store: { getAudio: async (id) => ({ bytes: new ArrayBuffer(id.length) }) }, decode: async (b) => fakeBuffer(b.byteLength) });
  assert.equal((await sounds.get(makePad({ id: 'mio', name: 'x' }))).duration, 3);
  const empty = createSounds({ store: { getAudio: async () => undefined }, decode: async () => fakeBuffer(1) });
  await assert.rejects(empty.get(makePad({ id: 'mio', name: 'x' })));
});

test('un fallo no se queda guardado: se puede volver a intentar', async () => {
  let ok = false;
  const sounds = createSounds({ fetch: async () => ({ ok, arrayBuffer: async () => new ArrayBuffer(1) }), store: {}, decode: async () => fakeBuffer(1) });
  const pad = makePad({ id: 'a', name: 'a', file: 'a.mp3' });
  await assert.rejects(sounds.get(pad)); ok = true;
  assert.equal((await sounds.get(pad)).duration, 1);
});

test('la memoria tiene tope: se olvidan los que hace más que no se usan', async () => {
  const sounds = createSounds({ fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }), store: {}, decode: async () => fakeBuffer(1), budget: 48000 * 4 * 2.5 });
  const pad = (id) => makePad({ id, name: id, file: `${id}.mp3` });
  await sounds.get(pad('a')); await sounds.get(pad('b')); sounds.peek(pad('a')); await sounds.get(pad('c'));
  assert.ok(sounds.peek(pad('a')) && sounds.peek(pad('c'))); assert.equal(sounds.peek(pad('b')), undefined);
});

test('preparar una pestaña se abandona al cambiar a otra', async () => {
  const order = [];
  const sounds = createSounds({ fetch: async (f) => { order.push(f); return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }; }, store: {}, decode: async () => fakeBuffer(1), lanes: 1 });
  const pad = (id) => makePad({ id, name: id, file: `${id}.mp3` });
  const first = sounds.warm([pad('a'), pad('b'), pad('c')]); const second = sounds.warm([pad('x'), pad('y')]);
  await Promise.all([first, second]);
  assert.deepEqual(order, ['a.mp3', 'x.mp3', 'y.mp3']);
});

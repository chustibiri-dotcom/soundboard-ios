import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, createImporter, nameFromFile } from '../js/importer.js';

const sr = 48000;
function sound({ before = 0.5, length = 1, after = 0.5, level = 0.05 } = {}) {
  const n = Math.round((before + length + after) * sr), data = new Float32Array(n);
  for (let i = Math.round(before * sr); i < (before + length) * sr; i++) data[i] = level * Math.sin((2 * Math.PI * 1000 * i) / sr);
  return { duration: n / sr, sampleRate: sr, numberOfChannels: 1, length: n, getChannelData: () => data };
}

test('al entrar un sonido se le quita el silencio y se iguala el volumen', () => {
  const m = measure(sound());
  assert.ok(Math.abs(m.start - 0.5) < 0.02); assert.ok(m.end > 1.5 && m.end < 1.65); assert.equal(m.duration, 2); assert.ok(m.gain > 1.5);
});

test('un archivo mudo se rechaza con un mensaje claro', () => {
  assert.throws(() => measure(sound({ level: 0 })), /no se oye nada/);
});

test('guarda primero el audio y después el botón', async () => {
  const log = [];
  const importer = createImporter({
    decode: async () => sound(), store: { putAudio: async (id, a) => { log.push(`audio ${id} ${a.mime}`); } },
    board: { add: async (pad) => { log.push(`pad ${pad.id}`); return pad; } }, newId: () => 'id1',
  });
  const pad = await importer.add({ bytes: new ArrayBuffer(4), mime: 'audio/mpeg', name: 'Lobo', kind: 'buscado' });
  assert.deepEqual(log, ['audio id1 audio/mpeg', 'pad id1']); assert.equal(pad.name, 'Lobo'); assert.ok(pad.gain > 1);
});

test('un archivo que no es audio da un mensaje claro', async () => {
  const importer = createImporter({ decode: async () => { throw new Error('EncodingError'); }, store: {}, board: {} });
  await assert.rejects(importer.add({ bytes: new ArrayBuffer(4), name: 'x' }), /no puede abrir este archivo/);
});

test('un sonido larguísimo se rechaza', async () => {
  const importer = createImporter({ decode: async () => ({ ...sound(), duration: 1200 }), store: {}, board: {} });
  await assert.rejects(importer.add({ bytes: new ArrayBuffer(4), name: 'x' }), /10 minutos/);
});

test('el nombre sale del archivo, sin extensión ni guiones', () => {
  assert.equal(nameFromFile('risa_malvada-final.MP3'), 'Risa malvada final');
  assert.equal(nameFromFile('.wav'), 'Mi sonido');
});

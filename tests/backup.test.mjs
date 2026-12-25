import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packBackup, readBackup } from '../js/backup.js';
import { createBoard, FAVORITES, MINE } from '../js/board.js';
import { makePad } from '../js/pad.js';

const bytes = (...n) => new Uint8Array(n).buffer;
const pads = [makePad({ id: 'u1', name: 'Bocina de camión', duration: 2, kind: 'archivo' }), makePad({ id: 'u2', name: 'Lluvia', duration: 9, loop: true, kind: 'ia' })];
const audio = new Map([['u1', { bytes: bytes(1, 2, 3), mime: 'audio/mpeg' }], ['u2', { bytes: bytes(9, 8, 7, 6), mime: 'audio/wav' }]]);
const state = { favorites: ['u2', 'perro'], order: { mios: ['u2', 'u1'] }, edits: { perro: { name: 'Toby' } }, hidden: ['gato'] };
const file = (extra) => new Blob(packBackup({ pads, audio, state, ...extra })).arrayBuffer();

test('la copia devuelve los mismos botones, sonidos y ajustes', async () => {
  const copy = readBackup(await file());
  assert.deepEqual(copy.pads, pads); assert.deepEqual(copy.state, state);
  assert.deepEqual([...new Uint8Array(copy.audio.get('u1').bytes)], [1, 2, 3]); assert.equal(copy.audio.get('u1').mime, 'audio/mpeg');
  assert.deepEqual([...new Uint8Array(copy.audio.get('u2').bytes)], [9, 8, 7, 6]);
});

test('un botón sin sonido guardado (a medio crear) no entra en la copia', async () => {
  const copy = readBackup(await file({ pads: [...pads, makePad({ id: 'u3', name: 'A medias', kind: 'ia', job: { model: 'x', queue_id: 'q' } })] }));
  assert.deepEqual(copy.pads.map((p) => p.id), ['u1', 'u2']);
});

test('un archivo que no es una copia, o que está cortado, se rechaza con un aviso claro', async () => {
  const good = await file();
  const wrongVersion = good.slice(0); new Uint8Array(wrongVersion)[8] = 99;
  for (const bad of [new ArrayBuffer(0), bytes(1, 2, 3), new TextEncoder().encode('{"hola":1}'.repeat(20)).buffer, good.slice(0, good.byteLength - 2), good.slice(0, 30)]) {
    assert.throws(() => readBackup(bad), /copia de la Botonera|incompleta/);
  }
  assert.throws(() => readBackup(wrongVersion), /versión/);
});

test('lo que llega en una copia se revisa como cualquier otro sonido', async () => {
  const copy = readBackup(await file({ pads: [{ ...pads[0], icon: '"><img>', color: 'x', credit: { page: 'javascript:alert(1)' } }] }));
  assert.equal(copy.pads[0].credit.page, null); assert.notEqual(copy.pads[0].icon, '"><img>');
});

const catalog = { tabs: [{ id: 'animales', name: 'Animales' }], favorites: ['perro', 'gato'], pads: ['perro', 'gato', 'gallo'].map((id) => ({ id, tab: 'animales', name: id, file: `sonidos/${id}.mp3`, duration: 1 })) };
const quiet = { saveState: async () => {}, putPad: async () => {}, deletePad: async () => {} };
const ids = (board, tab) => board.pads(tab).map((p) => p.id);

test('en un dispositivo sin estrenar, la copia deja todo igual que en el otro', async () => {
  const board = createBoard({ catalog, store: quiet, state: null });
  assert.equal(await board.merge(readBackup(await file())), 2);
  assert.deepEqual(ids(board, FAVORITES), ['u2', 'perro']); assert.deepEqual(ids(board, MINE), ['u2', 'u1']);
  assert.equal(board.get('perro').name, 'Toby'); assert.equal(board.get('gato'), undefined);
});

test('en un dispositivo ya usado, la copia suma sin pisar nada', async () => {
  const board = createBoard({ catalog, store: quiet, state: { favorites: ['gallo'], edits: { perro: { name: 'Rex' } } }, mine: [makePad({ id: 'u1', name: 'Mi nombre', duration: 2 }), makePad({ id: 'u7', name: 'Otro', duration: 1 })] });
  assert.equal(await board.merge(readBackup(await file())), 1, 'u1 ya estaba');
  assert.equal(board.get('u1').name, 'Mi nombre'); assert.equal(board.get('perro').name, 'Rex');
  assert.deepEqual(ids(board, FAVORITES), ['gallo', 'u2', 'perro']); assert.deepEqual(ids(board, MINE).sort(), ['u1', 'u2', 'u7']);
});

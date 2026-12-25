import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, FAVORITES, MINE } from '../js/board.js';
import { makePad, COLORS, playback } from '../js/pad.js';

const catalog = {
  tabs: [{ id: 'animales', name: 'Animales' }, { id: 'humor', name: 'Humor' }],
  favorites: ['risa', 'perro'],
  pads: [
    { id: 'perro', tab: 'animales', name: 'Perro', icon: 'dog-face', color: 'naranja', file: 'sonidos/perro.mp3', duration: 1.2 },
    { id: 'gato', tab: 'animales', name: 'Gato', icon: 'cat-face', color: 'hueso', file: 'sonidos/gato.mp3', duration: 1 },
    { id: 'gallo', tab: 'animales', name: 'Gallo', icon: 'rooster', color: 'rojo', file: 'sonidos/gallo.mp3', duration: 2 },
    { id: 'risa', tab: 'humor', name: 'Risas', icon: 'face-with-tears-of-joy', color: 'amarillo', file: 'sonidos/risa.mp3', duration: 4 },
  ],
};

function memory({ state = null, pads = [] } = {}) {
  const store = { state, pads: new Map(pads.map((p) => [p.id, p])), audio: new Set(pads.map((p) => p.id)) };
  store.saveState = async (s) => { store.state = structuredClone(s); };
  store.putPad = async (p) => { store.pads.set(p.id, structuredClone(p)); };
  store.deletePad = async (id) => { store.pads.delete(id); };
  store.reopen = () => createBoard({ catalog, store, state: store.state, mine: [...store.pads.values()] });
  return store;
}
const open = (saved) => { const store = memory(saved); return { store, board: store.reopen() }; };
const ids = (board, tab) => board.pads(tab).map((p) => p.id);
const own = (id, more) => makePad({ id, name: `Sonido ${id}`, duration: 1, kind: 'archivo', ...more });

test('las pestañas son favoritos, las categorías y los sonidos propios', () => {
  assert.deepEqual(open().board.tabs().map((t) => [t.id, t.name]), [[FAVORITES, 'Favoritos'], ['animales', 'Animales'], ['humor', 'Humor'], [MINE, 'Mis sonidos']]);
});

test('sin haber tocado nada se ven los favoritos y el orden de serie', () => {
  const { board } = open();
  assert.deepEqual(ids(board, FAVORITES), ['risa', 'perro']);
  assert.deepEqual(ids(board, 'animales'), ['perro', 'gato', 'gallo']);
  assert.deepEqual(ids(board, MINE), []);
});

test('marcar y quitar favoritos se conserva al volver a abrir', async () => {
  const { store, board } = open();
  assert.equal(board.isFavorite('gato'), false);
  await board.toggleFavorite('gato'); await board.toggleFavorite('risa');
  assert.deepEqual(ids(store.reopen(), FAVORITES), ['perro', 'gato']);
});

test('el orden elegido se conserva y los sonidos nuevos van al final', async () => {
  const { store, board } = open();
  await board.arrange('animales', ['gallo', 'gato', 'inexistente']);
  assert.deepEqual(ids(store.reopen(), 'animales'), ['gallo', 'gato', 'perro']);
  await board.arrange(FAVORITES, ['perro', 'risa']);
  assert.deepEqual(ids(store.reopen(), FAVORITES), ['perro', 'risa']);
});

test('cambiar un sonido de serie no toca el catálogo y se puede volver al original', async () => {
  const { store, board } = open();
  await board.edit('perro', { name: 'Toby', color: 'azul', volume: 1.5 });
  const again = store.reopen();
  assert.equal(again.get('perro').name, 'Toby'); assert.equal(again.get('perro').volume, 1.5); assert.equal(again.get('perro').icon, 'dog-face');
  assert.equal(again.isEdited('perro'), true); assert.equal(catalog.pads[0].name, 'Perro');
  await again.reset('perro');
  assert.equal(store.reopen().get('perro').name, 'Perro'); assert.equal(store.reopen().isEdited('perro'), false);
});

test('los sonidos propios se añaden al final, se editan y se quedan guardados', async () => {
  const { store, board } = open();
  await board.add(own('u1')); await board.add(own('u2'), { favorite: true });
  assert.deepEqual(ids(board, MINE), ['u1', 'u2']); assert.deepEqual(ids(board, FAVORITES), ['risa', 'perro', 'u2']);
  await board.edit('u1', { name: 'Bocina de feria' });
  assert.equal(store.reopen().get('u1').name, 'Bocina de feria');
  assert.deepEqual(ids(store.reopen(), MINE), ['u1', 'u2']);
});

test('quitar un sonido de serie lo esconde en todas partes y se puede deshacer', async () => {
  const { store, board } = open();
  const undo = await board.remove('perro');
  assert.deepEqual(ids(store.reopen(), 'animales'), ['gato', 'gallo']); assert.deepEqual(ids(store.reopen(), FAVORITES), ['risa']);
  await undo();
  assert.deepEqual(ids(store.reopen(), 'animales'), ['perro', 'gato', 'gallo']); assert.deepEqual(ids(store.reopen(), FAVORITES), ['risa', 'perro']);
});

test('quitar un sonido propio y deshacer lo deja en el mismo sitio', async () => {
  const { store, board } = open();
  for (const id of ['u1', 'u2', 'u3']) await board.add(own(id));
  await board.toggleFavorite('u2');
  const undo = await board.remove('u2');
  assert.equal(store.pads.has('u2'), false); assert.deepEqual(ids(store.reopen(), MINE), ['u1', 'u3']); assert.equal(board.get('u2'), undefined);
  await undo();
  assert.deepEqual(ids(store.reopen(), MINE), ['u1', 'u2', 'u3']); assert.equal(store.reopen().isFavorite('u2'), true);
});

test('se pueden recuperar todos los sonidos de serie quitados sin perder los propios', async () => {
  const { store, board } = open();
  await board.add(own('u1')); await board.remove('perro'); await board.remove('risa'); await board.edit('gato', { name: 'Micifuz' });
  assert.equal(board.hiddenCount(), 2);
  await board.restoreHidden();
  const again = store.reopen();
  assert.deepEqual(ids(again, 'animales'), ['perro', 'gato', 'gallo']); assert.equal(again.get('gato').name, 'Micifuz');
  assert.deepEqual(ids(again, MINE), ['u1']); assert.equal(again.hiddenCount(), 0);
});

test('un estado guardado con datos raros no impide abrir la app', () => {
  const { board } = open({ state: { favorites: ['gato', 'fantasma', 'gato'], order: { animales: 'no' }, edits: { perro: null, fantasma: { name: 'x' } }, hidden: 'no' } });
  assert.deepEqual(ids(board, FAVORITES), ['gato']); assert.deepEqual(ids(board, 'animales'), ['perro', 'gato', 'gallo']);
});

test('find busca en la botonera sin importar tildes ni mayúsculas', async () => {
  const { board } = open();
  await board.add(own('u1', { name: 'Camión de bomberos' }));
  assert.deepEqual(board.find('CAMION').map((p) => p.id), ['u1']);
  assert.deepEqual(board.find('gallos').map((p) => p.id), ['gallo']);
  assert.deepEqual(board.find('').map((p) => p.id), []);
});

test('makePad completa lo que falta y corrige lo que no vale', () => {
  const pad = makePad({ id: 'u9', name: '  Una   puerta que chirría  ', duration: 3 });
  assert.equal(pad.name, 'Una puerta que chirría'); assert.equal(pad.icon, 'door'); assert.ok(COLORS.includes(pad.color));
  assert.equal(pad.volume, 1); assert.equal(pad.loop, false); assert.equal(pad.gain, 1);
  const odd = makePad({ id: 'u9', name: '', icon: '<svg>', color: 'url(x)', volume: 99, gain: NaN, duration: '7', start: -3, end: 900, loop: 'sí', credit: { author: 5, page: 'javascript:alert(1)' } });
  assert.equal(odd.name, 'Sin nombre'); assert.equal(odd.icon, 'speaker-high-volume'); assert.equal(odd.volume, 2); assert.equal(odd.gain, 1);
  assert.equal(odd.duration, 7); assert.equal(odd.start, 0); assert.equal(odd.end, null); assert.equal(odd.loop, false); assert.equal(odd.credit.page, null);
  assert.ok(COLORS.includes(odd.color));
});

test('al volver a tocar, lo corto empieza otra vez y lo largo o en bucle se para, salvo que se elija otra cosa', () => {
  assert.equal(playback(makePad({ id: 'a', name: 'a', duration: 2 })).again, 'restart');
  assert.equal(playback(makePad({ id: 'a', name: 'a', duration: 12 })).again, 'stop');
  assert.equal(playback(makePad({ id: 'a', name: 'a', duration: 2, loop: true })).again, 'stop');
  assert.equal(playback(makePad({ id: 'a', name: 'a', duration: 12, again: 'restart' })).again, 'restart');
  assert.equal(playback(makePad({ id: 'a', name: 'a', duration: 12, start: 2, end: 5 })).length, 3);
  assert.equal(playback(makePad({ id: 'a', name: 'a', duration: 12, start: 2, end: 5 })).again, 'restart');
});

test('buscar también encuentra por lo que representa el dibujo', () => {
  const board = createBoard({ catalog: { tabs: [], favorites: [], pads: [{ id: 'toc', tab: 'x', name: 'Toc, toc', icon: 'door', color: 'rojo', file: 'a.mp3', duration: 1 }] }, store: {} });
  assert.deepEqual(board.find('puerta').map((p) => p.id), ['toc']);
});

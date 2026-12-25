import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFinder, IDEAS } from '../js/finder.js';

function setup({ key = '', external = true } = {}) {
  const calls = [];
  const bank = (name) => async (query, options) => { calls.push(`${name} ${query} p${options.page}${options.long ? ' largo' : ''}${options.key ? ' clave' : ''}`); return { sounds: [], more: false }; };
  const finder = createFinder({
    loadIndex: async () => ({ sources: [], sounds: [] }), getKey: () => key, external,
    banks: { searchLibrary: (es, en, index, o) => { calls.push(`biblioteca ${es}/${en} p${o.page}`); return { sounds: [], more: false }; }, searchFreesound: bank('freesound'), searchOpenverse: bank('openverse'), searchCommons: bank('commons') },
  });
  return { finder, calls };
}

test('busca en español en la biblioteca y en inglés en los bancos', async () => {
  const { finder, calls } = setup({ key: 'abc' });
  const { sections } = finder.search('lobo');
  assert.deepEqual(sections.map((s) => [s.id, s.auto]), [['biblioteca', true], ['freesound', true], ['wikimedia', true]]);
  for (const s of sections) await s.load(1);
  assert.deepEqual(calls, ['biblioteca lobo/wolf howl p1', 'freesound wolf howl p1 clave', 'commons wolf howl p1']);
});

test('sin clave de Freesound no se gastan las pocas búsquedas gratuitas sin pedirlo', () => {
  const { finder } = setup();
  assert.deepEqual(finder.search('lobo').sections.map((s) => [s.id, s.auto]), [['biblioteca', true], ['openverse', false], ['wikimedia', true]]);
});

test('en la vista previa solo está la biblioteca', () => {
  const { finder } = setup({ external: false, key: 'abc' });
  assert.deepEqual(finder.search('lobo').sections.map((s) => s.id), ['biblioteca']);
});

test('los largos y las páginas siguientes llegan a los bancos', async () => {
  const { finder, calls } = setup({ key: 'k' });
  await finder.search('lluvia', { long: true }).sections[1].load(2);
  assert.deepEqual(calls, ['freesound rain p2 largo clave']);
});

test('una búsqueda nueva cancela la anterior', async () => {
  let signal;
  const finder = createFinder({ loadIndex: async () => ({ sources: [], sounds: [] }), getKey: () => 'k', banks: { searchFreesound: (q, o) => { signal = o.signal; return new Promise(() => {}); } } });
  finder.search('lobo').sections[1].load(1); assert.equal(signal.aborted, false);
  finder.search('perro'); assert.equal(signal.aborted, true);
});

test('si el índice no se puede leer se vuelve a intentar la próxima vez', async () => {
  let tries = 0;
  const finder = createFinder({ loadIndex: async () => { if (!tries++) throw new Error('x'); return { sources: [], sounds: [] }; }, getKey: () => '' });
  await assert.rejects(finder.search('lobo').sections[0].load(1));
  assert.deepEqual(await finder.search('lobo').sections[0].load(1), { sounds: [], more: false });
});

test('lo que propone el buscador siempre encuentra algo en la biblioteca, sin conexión', async () => {
  const index = JSON.parse(await readFile(new URL('../biblioteca/indice.json', import.meta.url)));
  const finder = createFinder({ loadIndex: async () => index, getKey: () => '', external: false });
  assert.ok(IDEAS.length >= 8);
  for (const idea of IDEAS) { const [library] = finder.search(idea).sections; assert.ok((await library.load(1)).sounds.length > 0, idea); }
});

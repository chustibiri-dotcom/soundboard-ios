import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchFreesound, searchOpenverse, searchCommons, searchLibrary, license, BankError } from '../js/banks.js';

// fetch de mentira: guarda las direcciones pedidas y responde lo que toque en cada llamada.
function fakeFetch(...answers) {
  const calls = [];
  const fetch = async (url) => {
    calls.push(new URL(url));
    const a = answers[Math.min(calls.length, answers.length) - 1];
    if (a instanceof Error) throw a;
    return new Response(JSON.stringify(a.body ?? a), { status: a.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

const FREESOUND = { count: 41, next: 'https://freesound.org/apiv2/search/?page=2', previous: null, results: [
  { id: 277021, name: 'Applause_01.wav', duration: 7.4213, username: 'sandermotions', license: 'https://creativecommons.org/licenses/by/4.0/', url: 'https://freesound.org/people/sandermotions/sounds/277021/', previews: { 'preview-hq-mp3': 'https://cdn.freesound.org/previews/277/277021_1402315-hq.mp3', 'preview-lq-mp3': 'https://cdn.freesound.org/previews/277/277021_1402315-lq.mp3' } },
] };
const EMPTY = { count: 0, next: null, previous: null, results: [] };

test('Freesound: pide sonidos cortos, no explícitos y con los datos justos', async () => {
  const { fetch, calls } = fakeFetch(FREESOUND);
  const { sounds, more } = await searchFreesound('applause', { key: 'abc', fetch });
  const q = calls[0].searchParams;
  assert.equal(calls[0].origin + calls[0].pathname, 'https://freesound.org/apiv2/search/');
  assert.equal(q.get('query'), 'applause'); assert.equal(q.get('token'), 'abc');
  assert.match(q.get('filter'), /duration:\[0\.05 TO 20\]/); assert.match(q.get('filter'), /is_explicit:false/);
  for (const f of ['id', 'name', 'duration', 'username', 'license', 'url', 'previews']) assert.ok(q.get('fields').split(',').includes(f), f);
  assert.equal(more, true);
  assert.deepEqual(sounds[0], {
    id: 'freesound:277021', bank: 'Freesound', title: 'Applause 01', duration: 7.4213, author: 'sandermotions',
    license: { label: 'CC BY', url: 'https://creativecommons.org/licenses/by/4.0/' },
    page: 'https://freesound.org/people/sandermotions/sounds/277021/', audio: 'https://cdn.freesound.org/previews/277/277021_1402315-hq.mp3',
  });
});

test('Freesound: con «largos» busca ambientes', async () => {
  const { fetch, calls } = fakeFetch(FREESOUND);
  await searchFreesound('rain', { key: 'abc', long: true, fetch });
  assert.match(calls[0].searchParams.get('filter'), /duration:\[20 TO 180\]/);
});

test('Freesound: si con todas las palabras no hay nada, prueba con menos', async () => {
  const { fetch, calls } = fakeFetch(EMPTY, FREESOUND);
  const { sounds } = await searchFreesound('door old creak', { key: 'abc', fetch });
  assert.deepEqual(calls.map((c) => c.searchParams.get('query')), ['door old creak', 'door old']);
  assert.equal(sounds.length, 1);
});

test('Freesound: no encadena peticiones sin fin cuando no existe nada', async () => {
  const { fetch, calls } = fakeFetch(EMPTY);
  const { sounds, more } = await searchFreesound('one two three four five', { key: 'abc', fetch });
  assert.deepEqual([sounds.length, more], [0, false]); assert.ok(calls.length <= 3);
});

test('Freesound: distingue clave mala, límite agotado y sin conexión', async () => {
  const kind = async (answer) => { try { await searchFreesound('x', { key: 'abc', fetch: fakeFetch(answer).fetch }); } catch (e) { assert.ok(e instanceof BankError); return e.kind; } };
  assert.equal(await kind({ status: 401, body: { detail: 'Invalid token' } }), 'key');
  assert.equal(await kind({ status: 429, body: {} }), 'limit');
  assert.equal(await kind({ status: 503, body: {} }), 'server');
  assert.equal(await kind(new TypeError('Load failed')), 'network');
});

test('una búsqueda cancelada no se disfraza de error de conexión', async () => {
  const abort = new DOMException('cancelada', 'AbortError');
  await assert.rejects(searchFreesound('x', { key: 'abc', fetch: fakeFetch(abort).fetch }), { name: 'AbortError' });
});

const OPENVERSE = { result_count: 1, page_count: 1, page_size: 20, page: 1, results: [
  { id: 'a1', title: 'Door creak 3.wav', foreign_landing_url: 'https://freesound.org/s/9/', url: 'https://cdn.freesound.org/previews/9/9_1-hq.mp3', creator: 'inspectorj', license: 'cc0', license_url: 'https://creativecommons.org/publicdomain/zero/1.0/', source: 'freesound', duration: 2150, alt_files: null },
  { id: 'a2', title: null, foreign_landing_url: 'https://freesound.org/s/10/', url: 'https://cdn.freesound.org/previews/10/10_1-hq.mp3', creator: null, license: 'by', license_url: null, source: 'freesound', duration: null, alt_files: null },
] };

test('Openverse: busca en Freesound sin clave y pasa la duración a segundos', async () => {
  const { fetch, calls } = fakeFetch(OPENVERSE);
  const { sounds, more } = await searchOpenverse('door creak', { fetch });
  const q = calls[0].searchParams;
  assert.equal(calls[0].origin + calls[0].pathname, 'https://api.openverse.org/v1/audio/');
  assert.equal(q.get('source'), 'freesound'); assert.equal(q.get('length'), 'shortest'); assert.equal(q.get('page_size'), '20');
  assert.equal(sounds[0].duration, 2.15); assert.equal(sounds[0].title, 'Door creak 3'); assert.equal(sounds[0].license.label, 'CC0');
  assert.equal(sounds[0].bank, 'Freesound'); assert.equal(more, false);
});

test('Openverse: aguanta resultados con campos vacíos', async () => {
  const { sounds } = await searchOpenverse('door', { fetch: fakeFetch(OPENVERSE).fetch });
  assert.equal(sounds[1].title, 'Sin título'); assert.equal(sounds[1].author, 'Anónimo'); assert.equal(sounds[1].duration, null); assert.equal(sounds[1].license.label, 'CC BY');
});

const COMMONS = { batchcomplete: true, continue: { gsroffset: 30, continue: 'gsroffset||' }, query: { pages: [
  { pageid: 2, ns: 6, title: 'File:Thunder far.ogg', index: 2, videoinfo: [{ size: 1, duration: 12.5, url: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Thunder_far.ogg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Thunder_far.ogg', mime: 'application/ogg', extmetadata: { LicenseShortName: { value: 'CC BY-SA 3.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/3.0' }, Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Bob">Bob &amp; co</a>' } }, derivatives: [{ src: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Thunder_far.ogg', type: 'audio/ogg; codecs="vorbis"' }, { src: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b2/Thunder_far.ogg/Thunder_far.ogg.mp3', type: 'audio/mpeg', transcodekey: 'mp3' }] }] },
  { pageid: 1, ns: 6, title: 'File:Thunder.wav', index: 1, videoinfo: [{ size: 1, duration: 4, url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Thunder.wav', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Thunder.wav', mime: 'audio/wav', extmetadata: { LicenseShortName: { value: 'Public domain' } }, derivatives: [] }] },
  { pageid: 3, ns: 6, title: 'File:Spoken article thunder.ogg', index: 3, videoinfo: [{ size: 1, duration: 900, url: 'https://upload.wikimedia.org/x.ogg', mime: 'application/ogg', derivatives: [] }] },
  { pageid: 4, ns: 6, title: 'File:Raro.ogg', index: 4, videoinfo: [{ size: 1, duration: 3, url: 'https://upload.wikimedia.org/y.ogg', mime: 'application/ogg', derivatives: [] }] },
] } };

test('si un banco no contesta no se le echa la culpa a la conexión: a veces es el banco', async () => {
  await assert.rejects(searchCommons('lobo', { fetch: async () => { throw new TypeError('Load failed'); } }), { kind: 'network', message: 'No se ha podido conectar con este banco.' });
});

test('Wikimedia: saturado no es lo mismo que «sin resultados»', async () => {
  let calls = 0; // respuesta real del 25/12/2026: estado 200 con el error dentro
  const fetch = async () => { calls++; return Response.json({ error: { code: 'cirrussearch-too-busy-error', info: 'Search is currently too busy. Please try again later.' }, servedby: 'mw' }); };
  await assert.rejects(searchCommons('aullido de lobo', { fetch }), { kind: 'server', message: 'El banco de sonidos no responde ahora mismo.' }); assert.equal(calls, 1);
});

test('Wikimedia: respeta el orden de relevancia y prefiere la versión MP3', async () => {
  const { fetch, calls } = fakeFetch(COMMONS);
  const { sounds, more } = await searchCommons('thunder', { fetch });
  const q = calls[0].searchParams;
  assert.equal(calls[0].origin + calls[0].pathname, 'https://commons.wikimedia.org/w/api.php');
  assert.equal(q.get('origin'), '*'); assert.match(q.get('gsrsearch'), /thunder/); assert.match(q.get('gsrsearch'), /filetype:audio/);
  assert.deepEqual(sounds.map((s) => s.title), ['Thunder', 'Thunder far']);
  assert.match(sounds[1].audio, /\.mp3$/); assert.equal(sounds[1].author, 'Bob & co'); assert.equal(sounds[1].license.label, 'CC BY-SA');
  assert.equal(sounds[0].license.label, 'Dominio público'); assert.equal(more, true);
});

test('Wikimedia: descarta grabaciones largas y formatos que el iPhone no abre', async () => {
  const { sounds } = await searchCommons('thunder', { fetch: fakeFetch(COMMONS).fetch });
  assert.ok(!sounds.some((s) => /Spoken|Raro/.test(s.title)));
});

test('Wikimedia: sin resultados devuelve una lista vacía', async () => {
  assert.deepEqual(await searchCommons('zzz', { fetch: fakeFetch({ batchcomplete: true }).fetch }), { sounds: [], more: false });
});

const LIBRARY = { sources: [{ name: 'ESC-50', base: 'https://raw.example/esc/', page: 'https://freesound.org/s/{ref}/' }, { name: 'SFX Kit', base: 'https://raw.example/sfx/', page: 'https://github.com/wyzowl/sfx-kit', author: 'Wyzowl' }], sounds: [
  ['Perro', 'dog bark', 0, '1.wav', 1.2, 'nfrae', '100032'],
  ['Gato', 'cat meow', 0, '2.wav', 2, 'ana', '5'],
  ['Aplausos grandes', 'applause big celebration', 1, 'celebration/applause-big.wav', 4, null, null],
  ['Aplausos', 'applause clapping', 0, '3.wav', 5, 'leo', '7'],
] };

test('biblioteca libre: busca en español o en inglés, sin conexión', () => {
  assert.deepEqual(searchLibrary('perro', 'dog', LIBRARY).sounds.map((s) => s.title), ['Perro']);
  assert.deepEqual(searchLibrary('meow', 'meow', LIBRARY).sounds.map((s) => s.title), ['Gato']);
  assert.equal(searchLibrary('aplausos', 'applause', LIBRARY).sounds.length, 2);
});

test('biblioteca libre: da la dirección del audio, el autor y la licencia', () => {
  const dog = searchLibrary('perro', 'dog', LIBRARY).sounds[0];
  assert.equal(dog.audio, 'https://raw.example/esc/1.wav'); assert.equal(dog.author, 'nfrae'); assert.equal(dog.page, 'https://freesound.org/s/100032/'); assert.equal(dog.license.label, 'CC0');
  assert.equal(searchLibrary('grandes', 'big', LIBRARY).sounds[0].author, 'Wyzowl');
});

test('biblioteca libre: primero lo que cumple todas las palabras', () => {
  assert.equal(searchLibrary('aplausos grandes', 'applause big', LIBRARY).sounds[0].title, 'Aplausos grandes');
  assert.equal(searchLibrary('', '', LIBRARY).sounds.length, 0);
});

test('biblioteca libre: a igualdad, primero lo que lo lleva en el nombre', () => {
  const index = { sources: LIBRARY.sources, sounds: [['Llamarada', 'fire dragon', 0, 'a.wav', 1, 'x', '1'], ['Dragón', 'dragon roar', 0, 'b.wav', 1, 'x', '2']] };
  assert.deepEqual(searchLibrary('dragón', 'dragon', index).sounds.map((s) => s.title), ['Dragón', 'Llamarada']);
});

test('license entiende las direcciones de Creative Commons', () => {
  const label = (u) => license(u).label;
  assert.equal(label('http://creativecommons.org/publicdomain/zero/1.0/'), 'CC0');
  assert.equal(label('http://creativecommons.org/licenses/by-nc/3.0/'), 'CC BY-NC');
  assert.equal(label('http://creativecommons.org/licenses/sampling+/1.0/'), 'Sampling+');
  assert.equal(label(undefined), 'Licencia sin indicar');
});

test('no acepta direcciones que no sean https en datos de fuera', async () => {
  const bad = structuredClone(FREESOUND); bad.results[0].url = 'javascript:alert(1)';
  assert.equal((await searchFreesound('x', { key: 'k', fetch: fakeFetch(bad).fetch })).sounds[0].page, null);
  bad.results[0].previews['preview-hq-mp3'] = 'javascript:alert(1)';
  assert.equal((await searchFreesound('x', { key: 'k', fetch: fakeFetch(bad).fetch })).sounds.length, 0);
});

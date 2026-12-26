import test from 'node:test';
import assert from 'node:assert/strict';
import { WAYS, ACCENTS, readHow, writeHow, waysFor, accentsFor, voicesFor, voiceIn, speaksIn, tells, isEnglish, delivery } from '../js/voices.js';
import { realModels as real } from './helpers.mjs';

const named = (id) => real.find((m) => m.id === id), gemini = named('tts-gemini-3-8-flash'), eleven = named('elevenlabs-tts-v4-turbo'), xai = named('tts-xai-v1'), ids = (list) => list.map(([id]) => id), all = (m, lang) => voicesFor(m, lang).flatMap((g) => ids(g.voices));

test('hay muchas maneras de decirlo, con nombre corto y una indicación en inglés', () => {
  assert.ok(WAYS.length >= 20); assert.equal(new Set(ids(WAYS)).size, WAYS.length); assert.equal(new Set(WAYS.map(([, name]) => name)).size, WAYS.length);
  for (const [id, name, told, tag] of WAYS) { assert.ok(name.length <= 17 && !name.includes(','), name); assert.ok(told.length > 20 && told.length <= 150 && /\.$/.test(told), id); assert.ok(tag === null || /^[a-zA-Z ,-]{5,50}$/.test(tag), id); }
  for (const lang of ['es', 'en']) for (const [id, name, told] of ACCENTS[lang]) assert.ok(name.length <= 12 && told.length <= 260, id);
});

test('lo escrito se entiende como una de las maneras, como algo propio o como las dos cosas', () => {
  assert.deepEqual(readHow(''), { way: null, own: '' }); assert.deepEqual(readHow('Gritando'), { way: 'grito', own: '' }); assert.deepEqual(readHow('  gritando '), { way: 'grito', own: '' }); assert.deepEqual(readHow('RIENDOSE'), { way: 'risa', own: '' }, 'también sin tilde');
  assert.deepEqual(readHow('como un pirata cansado'), { way: null, own: 'como un pirata cansado' }); assert.deepEqual(readHow('Susurrando, como una bruja, muy lento'), { way: 'susurro', own: 'como una bruja, muy lento' }); assert.deepEqual(readHow('gritando mucho'), { way: null, own: 'gritando mucho' }, 'lo que no es exactamente una opción se respeta');
});

test('una manera de la lista y lo escrito a mano van juntos, y se vuelven a separar', () => {
  assert.equal(writeHow(null, ''), ''); assert.equal(writeHow('grito', ''), 'Gritando'); assert.equal(writeHow(null, '  como un pirata, muy lento '), 'como un pirata, muy lento'); assert.equal(writeHow('grito', 'como un pirata'), 'Gritando, como un pirata'); assert.equal(writeHow('no existe', 'x'), 'x');
  for (const [way, own] of [['canto', ''], [null, 'muy lento'], ['susurro', 'como una bruja, muy lento']]) assert.deepEqual(readHow(writeHow(way, own)), { way, own }); assert.deepEqual(readHow('Susurrando, gritando al final, riéndose'), { way: 'susurro', own: 'gritando al final, riéndose' }, 'solo una es la elegida; lo demás no se pierde');
});

test('solo se ofrecen las maneras que a cada modelo le salen', () => {
  assert.deepEqual(waysFor(gemini), WAYS); const tagged = ids(waysFor(eleven)); assert.ok(tagged.length >= 12); for (const id of ['grito', 'susurro', 'risa', 'locutor']) assert.ok(tagged.includes(id), id); for (const id of ['canto', 'rap', 'robot', 'opera']) assert.ok(!tagged.includes(id), id);
  assert.deepEqual(waysFor(xai), []); assert.deepEqual(waysFor(named('tts-elevenlabs-turbo-v2-5')), [], 'leería las etiquetas en voz alta'); assert.equal(tells(gemini), 'prompt'); assert.equal(tells(eleven), 'tag'); assert.equal(tells(xai), null);
  assert.equal(ids(accentsFor(gemini, 'es'))[0], 'espana'); assert.ok(ids(accentsFor(gemini, 'es')).length >= 5); assert.equal(ids(accentsFor(gemini, 'en'))[0], 'eeuu'); assert.ok(ids(accentsFor(gemini, 'en')).includes('jamaica')); assert.deepEqual(accentsFor(xai, 'es'), []);
});

test('las voces salen ordenadas en mujer y hombre, con su carácter, y no se pierde ninguna', () => {
  const groups = voicesFor(gemini, 'es'); assert.deepEqual(groups.map((g) => g.name), ['Mujer', 'Hombre']); assert.deepEqual(groups[0].voices[0], ['Kore', 'Kore · firme']); assert.equal(all(gemini, 'es').length, 30); assert.equal(new Set(all(gemini, 'es')).size, 30);
  assert.deepEqual(all(gemini, 'en'), all(gemini, 'es')); assert.equal(all(eleven, 'es').length, 20); assert.equal(all(eleven, 'es')[0], 'Laura'); assert.deepEqual(voicesFor(eleven, 'es').at(-1), { name: 'Otras', voices: [['River', 'River']] }); assert.equal(all(xai, 'es').length, 26);
  for (const m of real.filter((x) => x.voices)) for (const lang of ['es', 'en']) for (const [id, name] of voicesFor(m, lang).flatMap((g) => g.voices)) { assert.ok(m.voices.includes(id), `${m.id}: ${id}`); assert.ok(/^\p{Lu}/u.test(name) && !/_|[a-z][A-Z]/.test(name) && name.length <= 26, `${id} → ${name}`); }
});

test('cuando un modelo tiene voces para cada idioma, salen solo las de ese idioma', () => {
  const gradium = named('tts-gradium-v1'), kokoro = named('tts-kokoro'); assert.deepEqual(all(gradium, 'es'), ['Valentina', 'Sergio']); assert.deepEqual(all(gradium, 'en'), ['Emma', 'Eva', 'Kent', 'Jack']);
  assert.ok(all(kokoro, 'es').every((id) => /^e[fm]_/.test(id)) && all(kokoro, 'es').length === 3); assert.ok(all(kokoro, 'en').every((id) => /^[ab][fm]_/.test(id)) && all(kokoro, 'en').length === 28);
});

test('una voz de otro modelo no vale: se usa la primera', () => { assert.equal(voiceIn(gemini, 'es', 'Puck'), 'Puck'); assert.equal(voiceIn(gemini, 'es', 'Laura'), 'Kore'); assert.equal(voiceIn(named('tts-gradium-v1'), 'en', 'Valentina'), 'Emma'); assert.equal(voiceIn({ id: 'x' }, 'es', 'y'), null); });

test('hay modelos que solo hablan bien inglés', () => {
  for (const id of ['tts-inworld-1-5-max', 'tts-chatterbox-hd', 'tts-qwen3-1-7b']) { assert.equal(speaksIn(named(id), 'es'), false, id); assert.equal(speaksIn(named(id), 'en'), true, id); } for (const m of [gemini, eleven, xai]) assert.ok(speaksIn(m, 'es') && speaksIn(m, 'en'));
});

test('se sabe si una frase está en inglés', () => {
  for (const text of ["Let's go!", 'Put your hands up', 'Make some noise', "Don't stop the music", 'We are the night', 'Turn it up', 'Are you ready?', 'Let’s go everybody']) assert.equal(isEnglish(text), true, text);
  for (const text of ['Dale al play', '¡Fuego!', 'Compás en directo', 'Una más y nos vamos', 'Come y baila', 'No pares', 'Todo el mundo a bailar', 'DJ, sube el volumen', '', 'Que suene la party']) assert.equal(isEnglish(text), false, text);
});

test('a un modelo que obedece se le dice todo en la indicación, sin tocar la frase', () => {
  const plain = delivery(gemini, { say: '¡Dale!', language: 'es' }); assert.equal(plain.input, '¡Dale!'); assert.equal(plain.language, 'Spanish (Spain)'); assert.match(plain.prompt, /Castilian.*Madrid/, 'sin decirlo, sale con acento latino');
  const shout = delivery(gemini, { say: '¡Dale!', language: 'es', way: 'grito' }); assert.match(shout.prompt, /^Castilian Spanish speaker, born and raised in Madrid: shouting at/, 'el origen delante: detrás se pierde'); assert.equal(shout.input, '¡Dale!'); assert.match(plain.prompt, /Madrid\.$/); assert.match(delivery(gemini, { say: 'x', language: 'es', way: 'rap' }).prompt, /Madrid: MC on the mic/, 'las siglas no se tocan');
  assert.deepEqual(delivery(gemini, { say: "Let's go!", language: 'en' }), { input: "Let's go!", language: 'English (US)' }); assert.match(delivery(gemini, { say: 'Hey', language: 'en', accent: 'jamaica' }).prompt, /Kingston/); assert.equal(delivery(gemini, { say: 'Hola', language: 'es', accent: 'mexico' }).language, 'Spanish (Mexico)'); assert.equal(delivery(gemini, { say: 'Hola', language: 'es', accent: 'latino' }).prompt, undefined);
  const own = delivery(gemini, { say: 'Hola', language: 'es', way: 'grito', told: { how: 'Drunken pirate, slurred and loud.', tag: 'drunk pirate' } }); assert.match(own.prompt, /Madrid: drunken pirate, slurred and loud\.$/); assert.doesNotMatch(own.prompt, /shouting/i); const born = delivery(gemini, { say: 'Hola', language: 'es', told: { how: 'The speaker was born and raised in Cuba.', tag: 'Cuban', accent: true } }); assert.doesNotMatch(born.prompt, /Madrid/, 'manda el acento que se ha escrito');
  assert.ok(delivery(gemini, { say: 'x', language: 'es', way: 'futbol', told: { how: 'y'.repeat(900) } }).prompt.length <= 500);
});

test('cada acento se pide por cómo suena, y va siempre delante', () => {
  const asked = (language, accent) => delivery(gemini, { say: 'x', language, accent, way: 'grito' }).prompt;
  for (const [language, list] of Object.entries(ACCENTS)) for (const [id, name, origin] of list) { if (origin) assert.ok(asked(language, id).startsWith(`${origin}: shouting`), name); else assert.match(asked(language, id), /^Shouting/, name); }
  assert.match(asked('es', 'andalucia'), /aspirating every s/); assert.match(asked('es', 'argentina'), /ll and y as sh/); assert.match(asked('en', 'australia'), /Aussie/);
});

test('lo que solo sale a ratos lleva su aviso', () => { assert.match(WAYS.find(([id]) => id === 'rap')[4], /a ratos/); assert.equal(WAYS.filter((w) => w[4]).length, 1); });

test('a ElevenLabs se le dice con etiquetas delante de la frase, y a los demás no se les dice', () => {
  assert.deepEqual(delivery(eleven, { say: '¡Dale!', language: 'es', way: 'grito' }), { prompt: '[shouting] ¡Dale!' }); assert.deepEqual(delivery(eleven, { say: '¡Dale!', language: 'es' }), { prompt: '¡Dale!' }); assert.deepEqual(delivery(eleven, { say: 'Hey', language: 'en', way: 'susurro', accent: 'londres' }), { prompt: '[whispers] [strong British accent] Hey' }); assert.deepEqual(delivery(eleven, { say: 'Hey', language: 'en', told: { how: 'long text.', tag: 'drunk pirate, [slurred]' } }), { prompt: '[drunk pirate, slurred] Hey' });
  assert.deepEqual(delivery(eleven, { say: 'La', language: 'es', way: 'canto' }), { prompt: 'La' }, 'no canta: mejor sin etiqueta'); assert.deepEqual(delivery(xai, { say: '¡Dale!', language: 'es', way: 'grito' }), { input: '¡Dale!', language: 'es' }); assert.deepEqual(delivery(named('tts-gradium-v1'), { say: 'Hey', language: 'en' }), { input: 'Hey' }); assert.deepEqual(delivery(named('tts-minimax-speech-02-hd'), { say: 'Hey', language: 'en' }), { input: 'Hey', language: 'English' });
  assert.deepEqual(delivery({ id: 'nuevo-tts', supports_language_code: true }, { say: 'Hey', language: 'en' }), { prompt: 'Hey', language_code: 'en' });
});

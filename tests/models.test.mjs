import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelsFor, chooseModel, secondsFor, estimate } from '../js/models.js';
import { voicesFor, waysFor } from '../js/voices.js';
import { realModels as real } from './helpers.mjs';

const ids = (kind, language, list = real) => modelsFor(kind, list, language).map((m) => m.id), named = (id) => real.find((m) => m.id === id);

test('de lo que Venice ofrece salen los que sirven para cada cosa, con el recomendado el primero', () => {
  assert.deepEqual(ids('sonido'), ['elevenlabs-sound-effects-v2', 'sonilo-v1-1-sound-effects', 'mmaudio-v2-text-to-audio', 'stable-audio-25']);
  assert.deepEqual(ids('frase'), ['tts-gemini-3-8-flash', 'elevenlabs-tts-v4-turbo', 'elevenlabs-tts-v4', 'tts-minimax-speech-02-hd', 'tts-xai-v1', 'tts-gradium-v1', 'tts-elevenlabs-turbo-v2-5', 'elevenlabs-tts-multilingual-v2', 'tts-kokoro', 'elevenlabs-tts-v3']);
  assert.deepEqual(modelsFor('frase', real).map((m) => m.best), ids('frase').map((_, i) => i === 0));
});

test('en inglés salen además los que solo saben inglés, y nunca los que no contestan', () => {
  assert.deepEqual(ids('frase', 'en').filter((id) => !ids('frase').includes(id)), ['tts-qwen3-1-7b', 'tts-inworld-1-5-max', 'tts-chatterbox-hd']);
  for (const language of ['es', 'en']) assert.ok(!ids('frase', language).some((id) => /orpheus|0-6b/.test(id)));
});

test('no sale nada que no sirva: ni música, ni cambiar la voz', () => {
  const all = [...ids('sonido'), ...ids('frase', 'en')];
  for (const m of real) if (/music|lyria|ace-step|voice-changer|seed-audio/.test(m.id)) assert.ok(!all.includes(m.id), m.id);
});

test('cada modelo conocido explica en pocas palabras para qué viene bien, y las versiones viejas se dicen', () => {
  for (const [kind, language] of [['sonido'], ['frase'], ['frase', 'en']]) for (const m of modelsFor(kind, real, language)) assert.ok(m.note.length > 5 && m.note.length <= 52, `${m.id}: «${m.note}»`);
  assert.match(modelsFor('frase', real).at(-1).note, /Versión anterior/);
});

test('un modelo nuevo sale solo donde encaja, aunque la app no lo conozca', () => {
  const list = [...real,
    { id: 'habla-2', created: 9e9, name: 'Habla', description: 'Natural voices.', pricing: { per_thousand_characters: { usd: 0.01 } }, voices: ['Ana'] },
    { id: 'ruido-1', created: 9e9, name: 'Ruido', description: 'Sound effects from text.', pricing: { generation: { usd: 0.02 } }, min_duration: 1, max_duration: 10 },
    { id: 'nuevo-1', created: 9e9, name: 'Nuevo', description: 'Next generation music and songs.', min_duration: 5, max_duration: 240 }];
  assert.ok(ids('frase', 'es', list).includes('habla-2')); assert.ok(ids('sonido', 'es', list).includes('ruido-1')); assert.ok(![...ids('sonido', 'es', list), ...ids('frase', 'es', list)].includes('nuevo-1'));
  assert.equal(ids('sonido', 'es', list)[0], 'elevenlabs-sound-effects-v2'); assert.equal(modelsFor('frase', list).find((m) => m.id === 'habla-2').note, '');
});

test('se usa el elegido; si Venice lo retira, el recomendado; y sin lista, el de siempre', () => {
  assert.equal(chooseModel('sonido', real, 'mmaudio-v2-text-to-audio').id, 'mmaudio-v2-text-to-audio'); assert.equal(chooseModel('sonido', real, 'ya-no-existe').id, 'elevenlabs-sound-effects-v2');
  assert.equal(chooseModel('frase', real, 'tts-inworld-1-5-max', 'es').id, 'tts-gemini-3-8-flash', 'no sabe español'); assert.equal(chooseModel('frase', real, 'tts-inworld-1-5-max', 'en').id, 'tts-inworld-1-5-max');
  for (const [kind, id] of [['sonido', 'elevenlabs-sound-effects-v2'], ['frase', 'tts-gemini-3-8-flash']]) {
    const usual = chooseModel(kind, null), now = chooseModel(kind, real); assert.equal(usual.id, id); assert.equal(now.id, id); assert.equal(usual.best, true);
    for (const key of ['supports_loop', 'min_duration', 'max_duration', 'prompt_character_limit', 'now']) assert.deepEqual(usual[key], now[key], `${id}: ${key}`);
    assert.deepEqual(voicesFor(usual), voicesFor(now)); assert.deepEqual(waysFor(usual), waysFor(now));
  }
});

test('la duración es la pedida, dentro de lo que admite cada uno; a una frase no se le dice', () => {
  const eleven = named('elevenlabs-sound-effects-v2'), stable = named('stable-audio-25');
  assert.equal(secondsFor('sonido', eleven, {}), 5); assert.equal(secondsFor('sonido', eleven, { asked: 3.4 }), 3); assert.equal(secondsFor('sonido', eleven, { asked: 40 }), 22); assert.equal(secondsFor('sonido', stable, { asked: 1 }), 5, 'no baja de cinco');
  assert.equal(secondsFor('sonido', { min_duration: 1, max_duration: 30, duration_options: [2, 5, 10] }, { asked: 8 }), 10); assert.equal(secondsFor('frase', named('elevenlabs-tts-v4'), { asked: 3 }), null);
});

test('el precio sale de la lista: los efectos, al céntimo de arriba; lo que se dice al momento, por letra', () => {
  assert.equal(estimate(named('elevenlabs-sound-effects-v2'), { seconds: 5 }), 0.02); assert.equal(estimate(named('mmaudio-v2-text-to-audio'), { seconds: 5 }), 0.01); assert.equal(estimate(named('stable-audio-25'), { seconds: 5 }), 0.19); assert.equal(estimate(named('elevenlabs-tts-v4-turbo'), { characters: 40 }), 0.01);
  assert.ok(Math.abs(estimate(named('tts-gemini-3-8-flash'), { characters: 93 }) - 0.00523125) < 1e-9); assert.equal(estimate({ id: 'x' }, { seconds: 3 }), null);
});

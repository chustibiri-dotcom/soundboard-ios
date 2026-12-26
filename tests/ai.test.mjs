import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAi, ideasFor } from '../js/ai.js';
import { modelsFor } from '../js/models.js';
import { isEnglish } from '../js/voices.js';
import { realModels, complaints } from './helpers.mjs';

const GOOD = { prompt: 'Old wooden door creaking open slowly', name: 'Puerta vieja', icon: 'door', seconds: 4, loop: false }, DOOR = 'una puerta vieja que chirría';
/** Venice de mentira, con su lista de modelos de verdad: apunta lo que se pide. `answer`: lo que contesta el modelo de texto. */
function fake(answer = GOOD, { fail, lists } = {}) {
  const orders = [], quotes = [], questions = [], asked = [], waits = []; let calls = 0;
  const venice = {
    ask: async (system, schema, text) => { questions.push(text); asked.push(schema.properties); if (fail) throw Object.assign(new Error('x'), { kind: fail }); return answer; },
    quote: async (body) => { quotes.push(body); return body.character_count ? 0.01 : body.duration_seconds * 0.0023; },
    models: async () => { const next = lists ? lists[Math.min(calls, lists.length - 1)] : realModels; calls++; if (next instanceof Error) throw next; return next; },
    queue: async (body) => { orders.push(body); return { model: body.model, queue_id: `q${orders.length}` }; },
  };
  return { ai: createAi({ venice, wait: async (ms) => { waits.push(ms); } }), orders, quotes, questions, asked, waits, get calls() { return calls; } };
}
const order = async (what, ...rest) => { const seen = fake(...rest), made = await seen.ai.order(what); return { ...made, ...seen }; };
const sound = (what, ...rest) => order({ kind: 'sonido', text: DOOR, ...what }, ...rest), say = (what, ...rest) => order({ kind: 'frase', text: '¡Que pase el siguiente!', ...what }, ...rest);

test('de unas palabras en español sale todo lo que necesita el botón', async () => {
  const { job, plan, pad, orders, questions } = await sound(); assert.deepEqual(questions, [DOOR]); assert.deepEqual(job, { model: 'elevenlabs-sound-effects-v2', queue_id: 'q1' }); assert.deepEqual(plan, GOOD);
  assert.deepEqual(orders[0], { model: 'elevenlabs-sound-effects-v2', prompt: GOOD.prompt, duration_seconds: 4 });
  assert.deepEqual(pad, { name: 'Puerta vieja', icon: 'door', prompt: DOOR, loop: false, duration: 4, made: { kind: 'sonido', text: DOOR } });
});

test('la duración, el bucle y el modelo elegidos a mano mandan, y se recuerdan para pedir otra versión', async () => {
  const { orders, pad } = await sound({ seconds: 12, loop: true }); assert.deepEqual(orders[0], { model: 'elevenlabs-sound-effects-v2', prompt: GOOD.prompt, duration_seconds: 12, loop: true }); assert.equal(pad.loop, true); assert.deepEqual(pad.made, { kind: 'sonido', text: DOOR, seconds: 12, loop: true });
  const mm = await sound({ seconds: 3.4, loop: true, model: 'mmaudio-v2-text-to-audio' }); assert.deepEqual(mm.orders[0], { model: 'mmaudio-v2-text-to-audio', prompt: GOOD.prompt, duration_seconds: 3 }, 'este no sabe cerrar un bucle: lo cierra la app'); assert.equal(mm.pad.loop, true);
});

test('otra versión no vuelve a preparar la descripción', async () => { const { questions, orders } = await sound({ plan: GOOD }); assert.equal(questions.length, 0); assert.equal(orders[0].prompt, GOOD.prompt); });

test('una descripción muy corta se alarga y una larga se recorta a lo que admite el modelo', async () => {
  const short = await sound({ model: 'stable-audio-25' }, { ...GOOD, prompt: 'boing' }); assert.match(short.orders[0].prompt, /^boing/); assert.ok(short.orders[0].prompt.length >= 10); assert.equal((await sound({}, { ...GOOD, prompt: 'a'.repeat(900) })).orders[0].prompt.length, 450);
});

test('los valores raros del modelo de texto se corrigen, y si falla se puede crear igual', async () => {
  const { plan } = await sound({}, { ...GOOD, name: 'Un nombre larguísimo que no cabe en ningún botón', icon: 'inventado', seconds: 900, loop: 'sí' }); assert.ok(plan.name.length <= 24); assert.equal(plan.icon, 'door'); assert.equal(plan.seconds, 22); assert.equal(plan.loop, false);
  for (const args of [[null, { fail: 'busy' }], [{}], [{ prompt: 'x' }]]) { const { orders, pad } = await sound({}, ...args); assert.match(orders[0].prompt, /door old creak/); assert.match(orders[0].prompt, /una puerta vieja que chirría/); assert.equal(pad.name, 'Puerta vieja que chirría'); assert.equal(pad.icon, 'door'); assert.equal(orders[0].duration_seconds, 5); }
});

test('sin clave o sin saldo no se sigue', async () => { for (const kind of ['key', 'balance']) { const { ai, orders } = fake(null, { fail: kind }); await assert.rejects(ai.order({ kind: 'sonido', text: DOOR }), { kind }); assert.equal(orders.length, 0); } });

test('a cada modelo se le pide solo lo que admite, y lo mismo al preguntar el precio', async () => {
  for (const kind of ['sonido', 'frase']) for (const { id } of modelsFor(kind, realModels, 'en').filter((m) => !m.now)) for (const prompt of [GOOD.prompt, 'x'.repeat(900), 'gong']) for (const seconds of [undefined, 1, 2, 10, 20]) for (const loop of [undefined, true]) {
    const { ai, orders, quotes } = fake({ ...GOOD, prompt }), what = { kind, text: 'Turn it up', model: id, seconds, loop, language: 'en', how: 'Gritando' }, name = `${id} · ${seconds} · ${loop}`; await ai.order(what); await ai.price(what);
    assert.equal(orders[0].model, id); assert.deepEqual(complaints(orders[0]), [], name); assert.deepEqual(complaints(quotes[0], { quote: true }), [], `precio: ${name}`); if (seconds) assert.equal(quotes[0].duration_seconds, orders[0].duration_seconds, 'el precio es de lo mismo que se pide');
  }
});

test('a los que hablan al momento, también, sea cual sea el idioma, la manera y el acento', async () => {
  for (const language of ['es', 'en']) for (const { id } of modelsFor('frase', realModels, language).filter((m) => m.now)) for (const how of ['', 'Cantando', 'como un pirata']) for (const accent of [undefined, 'mexico', 'jamaica']) {
    const { speech } = await say({ model: id, language, how, accent }, { say: 'Hey there', how: 'x'.repeat(900), tag: 'pirate', accent: false }); assert.equal(speech.model, id); assert.deepEqual(complaints(speech), [], `${id} · ${language} · ${how} · ${accent}`);
  }
});

test('una frase se dice tal cual, al momento y sin preguntar nada a nadie', async () => {
  const { speech, pad, orders, questions, job, said } = await say({ how: 'Gritando' }); assert.equal(job, undefined); assert.equal(orders.length, 0); assert.equal(questions.length, 0);
  assert.equal(speech.model, 'tts-gemini-3-8-flash'); assert.equal(speech.input, '¡Que pase el siguiente!'); assert.equal(speech.voice, 'Kore'); assert.equal(speech.language, 'Spanish (Spain)'); assert.match(speech.prompt, /Madrid: shouting/); assert.equal(said, '¡Que pase el siguiente!');
  assert.deepEqual(pad, { name: 'Que pase el siguiente', icon: 'speaking-head', prompt: '¡Que pase el siguiente!', loop: false, made: { kind: 'frase', text: '¡Que pase el siguiente!', language: 'es', how: 'Gritando', accent: null, voice: 'Kore' } });
});

test('en inglés, lo que está en español se traduce y lo que ya está en inglés no se toca', async () => {
  const es = await say({ language: 'en' }, { say: 'Next, please!' }); assert.equal(es.speech.input, 'Next, please!'); assert.equal(es.speech.language, 'English (US)'); assert.equal(es.pad.name, 'Next please'); assert.equal(es.said, 'Next, please!'); assert.equal(es.pad.made.text, '¡Que pase el siguiente!', 'para repetirla, lo que se escribió');
  const en = await say({ language: 'en', text: 'Turn it up' }); assert.equal(en.speech.input, 'Turn it up'); assert.equal(en.questions.length, 0);
  for (const answer of [{ say: '' }, {}, null]) await assert.rejects(say({ language: 'en' }, answer), /traducir/, 'ni se cobra ni se dice en el idioma que no es'); await assert.rejects(say({ language: 'en' }, null, { fail: 'key' }), { kind: 'key' });
});

test('lo que se escribe a mano se convierte en una indicación; si no se puede, va tal cual', async () => {
  const told = { how: 'Drunken pirate voice, slurred and loud.', tag: 'drunk pirate, slurred', accent: false }, own = await say({ how: 'Gritando, como un pirata borracho' }, told); assert.match(own.speech.prompt, /Madrid: drunken pirate voice/); assert.match(own.questions[0], /Gritando, como un pirata borracho/); assert.ok(!('say' in own.asked[0]), 'la frase no la cambia nadie');
  assert.match((await say({ how: 'como un pirata borracho' }, null, { fail: 'busy' })).speech.prompt, /Madrid: como un pirata borracho/); assert.equal((await say({ how: 'como un pirata', model: 'tts-xai-v1' })).questions.length, 0, 'no lo entendería: no se pregunta');
  const tagged = await say({ how: 'como un pirata borracho', model: 'elevenlabs-tts-v4-turbo' }, told); assert.deepEqual(tagged.orders[0], { model: 'elevenlabs-tts-v4-turbo', prompt: '[drunk pirate, slurred] ¡Que pase el siguiente!', voice: 'Laura' }); assert.equal(tagged.job.queue_id, 'q1'); assert.equal(tagged.speech, undefined);
});

test('el nombre de una frase es la propia frase, entera si cabe y sin quedarse a medias', async () => {
  const name = async (text) => (await say({ text })).pad.name; assert.equal(await name('¿Quieres café? Pues hazlo tú'), 'Quieres café'); assert.equal(await name('la cuenta, por favor'), 'La cuenta por favor'); assert.equal(await name('Señoras y señores, con todos ustedes, Manolo'), 'Señoras y señores'); assert.equal(await name('¡¡!!'), 'Frase'); assert.equal(await name('Supercalifragilisticoespialidoso'), 'Supercalifragilisticoesp');
});

test('la lista de Venice llega a veces sin los de efectos: se pregunta otra vez y solo se recuerda si está completa', async () => {
  const half = realModels.filter((m) => m.now), late = fake(GOOD, { lists: [[], half, realModels] }); assert.equal((await late.ai.models('sonido')).length, 4); assert.equal(late.calls, 3); assert.equal(late.waits.length, 2); await late.ai.models('frase', 'en'); assert.equal(late.calls, 3, 'la buena sí se recuerda');
  const never = fake(GOOD, { lists: [half] }); await assert.rejects(never.ai.models('sonido'), /lista de modelos/); assert.equal(never.calls, 3); await assert.rejects(never.ai.models('sonido')); assert.equal(never.calls, 6, 'y la próxima vez se vuelve a intentar');
});

test('si Venice no da su lista se usa el modelo de siempre, pero nunca se cambia el elegido por otro sin decirlo', async () => {
  const down = Object.assign(new Error('No hay conexión con Venice.'), { kind: 'network' });
  for (const lists of [[down], [[]], [null]]) { const { ai, orders } = fake(GOOD, { lists }); await ai.order({ kind: 'sonido', text: DOOR }); assert.equal(orders[0].model, 'elevenlabs-sound-effects-v2'); await ai.order({ kind: 'sonido', text: DOOR, model: 'elevenlabs-sound-effects-v2' }); assert.equal(orders.length, 2); await assert.rejects(ai.order({ kind: 'sonido', text: DOOR, model: 'stable-audio-25' })); assert.equal(orders.length, 2, 'no se cobra nada'); }
});

test('el precio se sabe antes, y hay ideas para empezar', async () => {
  const { ai, quotes } = fake(); assert.ok(Math.abs(await ai.price({ kind: 'sonido', seconds: 10 }) - 0.023) < 1e-9); assert.deepEqual(quotes[0], { model: 'elevenlabs-sound-effects-v2', duration_seconds: 10 }); await ai.price({ kind: 'sonido' }); assert.equal(quotes[1].duration_seconds, 5, 'sin decir nada, el de cinco segundos');
  assert.ok(Math.abs(await ai.price({ kind: 'frase', text: ' hola ', how: 'Gritando' }) - 4 * 56.25 / 1e6) < 1e-12, 'la indicación no se cobra'); assert.equal(quotes.length, 2, 'se sabe sin preguntar'); assert.equal(await ai.price({ kind: 'frase', text: 'hola', model: 'elevenlabs-tts-v4' }), 0.01);
  for (const kind of ['sonido', 'frase']) for (const language of ['es', 'en']) assert.ok(ideasFor(kind, language).length >= 6); assert.ok(ideasFor('frase', 'en').every(isEnglish)); assert.ok(!ideasFor('frase', 'es').some(isEnglish));
});

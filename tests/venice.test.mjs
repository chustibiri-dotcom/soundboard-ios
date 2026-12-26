import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVenice, VeniceError, shortName, pickPlanner, lineName } from '../js/venice.js';
import { veniceList, voiceList, realModels } from './helpers.mjs';

const spec = (o) => ({ offline: false, privacy: 'anonymized', ...o });
const MUSIC = { data: [
  { id: 'mmaudio-v2-text-to-audio', model_spec: spec({ name: 'MMAudio V2', min_duration: 1, max_duration: 30, default_duration: 8, supports_loop: false, min_prompt_length: 10, prompt_character_limit: 2000, pricing: { per_second: { usd: 0.00092 } } }) },
  { id: 'elevenlabs-music', model_spec: spec({ name: 'ElevenLabs Music', min_duration: 5, max_duration: 300 }) },
  { id: 'elevenlabs-tts-v4', model_spec: spec({ name: 'ElevenLabs TTS v4', voices: ['Rachel'] }) },
  { id: 'elevenlabs-voice-changer', model_spec: spec({ name: 'Voice Changer', voice_changer: true }) },
  { id: 'viejo-sound-effects', model_spec: spec({ name: 'Viejo', offline: true }) },
  { id: 'elevenlabs-sound-effects-v2', model_spec: spec({ name: 'ElevenLabs Sound Effects', min_duration: 1, max_duration: 22, default_duration: 5, supports_loop: true, min_prompt_length: 10, prompt_character_limit: 450, pricing: { per_second: { usd: 0.0023 } } }) },
] };
const TEXT = { data: [
  { id: 'caro', model_spec: spec({ capabilities: { supportsResponseSchema: true, supportsReasoning: false }, pricing: { input: { usd: 5 }, output: { usd: 15 } } }) },
  { id: 'barato-sin-json', model_spec: spec({ capabilities: { supportsResponseSchema: false }, pricing: { input: { usd: 0.01 }, output: { usd: 0.02 } } }) },
  { id: 'bueno', model_spec: spec({ capabilities: { supportsResponseSchema: true, supportsReasoning: true, supportsReasoningEffort: true, reasoningEffortOptions: ['none', 'high'] }, pricing: { input: { usd: 0.2 }, output: { usd: 0.6 } } }) },
  { id: 'siempre-razona', model_spec: spec({ capabilities: { supportsResponseSchema: true, supportsReasoning: true, reasoningEffortOptions: ['low', 'high'] }, pricing: { input: { usd: 0.1 }, output: { usd: 0.3 } } }) },
] };

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const audio = (bytes = [1, 2, 3]) => new Response(Uint8Array.from(bytes), { status: 200, headers: { 'content-type': 'audio/mpeg' } });

/** Venice de mentira. `routes` da la respuesta de cada ruta; una lista se consume en orden y repite la última. */
function setup(routes = {}, key = 'clave-de-prueba') {
  const calls = [], waits = [], used = {};
  const all = { 'GET /models?type=music': json(MUSIC), 'GET /models?type=text': json(TEXT), ...routes };
  const fetch = async (url, init = {}) => {
    const name = `${init.method ?? 'GET'} ${String(url).replace('https://api.venice.ai/api/v1', '')}`;
    calls.push({ name, headers: init.headers ?? {}, signal: init.signal, body: init.body ? JSON.parse(init.body) : undefined });
    const list = [].concat(all[name] ?? json({ error: 'no existe' }, 404)); const n = used[name] = (used[name] ?? -1) + 1;
    const answer = list[Math.min(n, list.length - 1)];
    if (answer instanceof Error) throw answer;
    return answer.clone();
  };
  const venice = createVenice({ getKey: () => key, fetch, wait: async (ms) => { waits.push(ms); } });
  return { venice, calls, waits, of: (name) => calls.filter((c) => c.name === name) };
}

test('la lista junta los modelos de sonido y los que hablan al momento, sin repetir ninguno', async () => {
  const ids = realModels.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['elevenlabs-sound-effects-v2', 'elevenlabs-tts-v4-turbo', 'tts-gemini-3-8-flash', 'tts-kokoro']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.some((id) => id.endsWith('-studio')), 'los «studio» son los mismos, pero por encargo');
  assert.ok(!ids.includes('elevenlabs-voice-changer')); assert.equal(realModels.filter((m) => m.now).length, voiceList.data.length);
  const alone = veniceList.data.find((m) => m.id === 'tts-xai-v1-studio'), { venice } = setup({ 'GET /models?type=music': json({ data: [alone] }), 'GET /models?type=tts': json({ data: [] }) });
  assert.deepEqual((await venice.models()).map((m) => m.id), ['tts-xai-v1-studio'], 'si solo está por encargo, se queda');
});

test('lo que Venice tiene apagado no se ofrece', async () => {
  const ids = (await setup({ 'GET /models?type=tts': json({ data: [] }) }).venice.models()).map((m) => m.id);
  assert.ok(ids.includes('elevenlabs-sound-effects-v2')); assert.ok(!ids.includes('viejo-sound-effects')); assert.ok(!ids.includes('elevenlabs-voice-changer'));
});

const PRICE = { model: 'elevenlabs-sound-effects-v2', duration_seconds: 5 }, RAIN = { ...PRICE, prompt: 'Heavy rain on a window' };

test('quote pregunta el precio exacto y no repite la misma pregunta', async () => {
  const { venice, of } = setup({ 'POST /audio/quote': json({ quote: 0.0115 }) });
  assert.equal(await venice.quote(PRICE), 0.0115); assert.equal(await venice.quote(PRICE), 0.0115);
  assert.equal(of('POST /audio/quote').length, 1); assert.deepEqual(of('POST /audio/quote')[0].body, PRICE);
  assert.equal(await setup({ 'POST /audio/quote': json({}, 500) }).venice.quote(PRICE), null, 'si no se sabe, no se inventa');
});

test('queue no se repite sola si falla: podría cobrarse dos veces', async () => {
  const { venice, of } = setup({ 'POST /audio/queue': new TypeError('Load failed') });
  await assert.rejects(venice.queue(RAIN), { kind: 'network' });
  assert.equal(of('POST /audio/queue').length, 1);
});

const wav = () => new Response(Uint8Array.from([82, 73, 70, 70]), { headers: { 'content-type': 'audio/wav; charset=binary' } });

test('speak manda la petición tal cual y devuelve el audio', async () => {
  const { venice, calls } = setup({ 'POST /audio/speech': wav() }), order = { model: 'tts-gemini-3-8-flash', voice: 'Kore', input: 'Hola', language: 'Spanish (Spain)' }, sound = await venice.speak(order);
  assert.equal(sound.mime, 'audio/wav'); assert.equal(sound.bytes.byteLength, 4); assert.deepEqual(calls[0].body, order); assert.equal(calls[0].headers.Authorization, 'Bearer clave-de-prueba');
});

test('si Venice está lleno, speak espera y lo pide otra vez, porque no lo ha cobrado; pero no sin fin', async () => {
  const full = json({ error: 'Rate limit exceeded' }, 429), { venice, calls, waits } = setup({ 'POST /audio/speech': [full, json({}, 503), wav()] });
  assert.equal((await venice.speak({})).bytes.byteLength, 4); assert.equal(calls.length, 3); assert.ok(waits.length === 2 && waits.every((ms) => ms >= 1500));
  const never = setup({ 'POST /audio/speech': full }); await assert.rejects(never.venice.speak({}), { kind: 'limit' }); assert.equal(never.calls.length, 3);
});

test('lo que no va a cambiar por insistir se dice a la primera', async () => {
  for (const [status, kind] of [[401, 'key'], [402, 'balance'], [400, 'request'], [422, 'content'], [500, 'server']]) { const { venice, calls } = setup({ 'POST /audio/speech': json({ error: 'x' }, status) }); await assert.rejects(venice.speak({}), { kind }); assert.equal(calls.length, 1, kind); }
  const off = setup({ 'POST /audio/speech': new TypeError('Load failed') }); await assert.rejects(off.venice.speak({}), { kind: 'network' }); assert.equal(off.calls.length, 1, 'puede que lo haya cobrado');
  await assert.rejects(setup({ 'POST /audio/speech': json({ message: 'hola' }) }).venice.speak({}), { kind: 'server' }, 'eso no es audio');
});

test('a un modelo que no contesta no se le espera para siempre', async () => {
  const { venice, calls } = setup({ 'POST /audio/speech': Object.assign(new Error('signal timed out'), { name: 'TimeoutError' }) });
  await assert.rejects(venice.speak({}), (e) => e.kind === 'silent' && /otro modelo/.test(e.message)); assert.ok(calls[0].signal, 'lleva un límite de tiempo');
});

const JOB = { model: 'elevenlabs-sound-effects-v2', queue_id: 'q1' };
const working = json({ status: 'PROCESSING', average_execution_time: 8000, execution_duration: 1000 });

test('collect espera hasta que el sonido está listo y lo devuelve', async () => {
  const { venice, waits, of } = setup({ 'POST /audio/retrieve': [working, working, audio([7, 8])] });
  const progress = [];
  const { bytes, mime } = await venice.collect(JOB, { onProgress: (p) => progress.push(p) });
  assert.deepEqual([...new Uint8Array(bytes)], [7, 8]); assert.equal(mime, 'audio/mpeg');
  assert.equal(waits.length, 2); assert.ok(waits.every((ms) => ms >= 2000), 'no machaca el servidor');
  assert.ok(progress.length && progress.every((p) => p >= 0 && p < 1));
  assert.deepEqual(of('POST /audio/retrieve')[0].body, JOB);
});

test('collect aguanta cortes de red y avisos de «demasiadas peticiones» sin perder el sonido pagado', async () => {
  const { venice, of } = setup({ 'POST /audio/retrieve': [new TypeError('Load failed'), json({}, 429), new TypeError('Load failed'), json({}, 502), audio()] });
  assert.equal((await venice.collect(JOB)).bytes.byteLength, 3);
  assert.equal(of('POST /audio/queue').length, 0);
});

test('collect no borra el sonido del servidor hasta que se avisa de que está guardado', async () => {
  const { venice, of } = setup({ 'POST /audio/retrieve': audio(), 'POST /audio/complete': json({ success: true }) });
  await venice.collect(JOB);
  assert.equal(of('POST /audio/complete').length, 0); assert.ok(!('delete_media_on_completion' in of('POST /audio/retrieve')[0].body));
  await venice.finish(JOB);
  assert.deepEqual(of('POST /audio/complete')[0].body, JOB);
});

test('finish no molesta si falla la limpieza', async () => {
  await setup({ 'POST /audio/complete': new TypeError('Load failed') }).venice.finish(JOB);
});

test('los errores se explican en español y con su tipo', async () => {
  const kind = async (status, body = {}) => { try { await setup({ 'POST /audio/retrieve': json(body, status) }).venice.collect(JOB); } catch (e) { assert.ok(e instanceof VeniceError, String(e)); assert.ok(e.message.length > 10); return e.kind; } };
  assert.equal(await kind(401), 'key'); assert.equal(await kind(402), 'balance'); assert.equal(await kind(404), 'expired');
  assert.equal(await kind(422), 'content'); assert.equal(await kind(500), 'server'); assert.equal(await kind(403), 'forbidden');
});

test('sin clave no se llega a llamar a Venice', async () => {
  const { venice, calls } = setup({}, '');
  await assert.rejects(venice.queue(RAIN), { kind: 'key' }); await assert.rejects(venice.speak({ input: 'Hola' }), { kind: 'key' });
  assert.equal(calls.length, 0);
});

test('la clave viaja solo en la cabecera de autorización', async () => {
  const { venice, calls } = setup({ 'POST /audio/queue': json({ model: 'x', queue_id: 'q1' }) });
  assert.deepEqual(await venice.queue(RAIN), { model: RAIN.model, queue_id: 'q1' });
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer clave-de-prueba');
  assert.ok(calls.every((c) => !c.name.includes('clave-de-prueba') && !JSON.stringify(c.body ?? {}).includes('clave-de-prueba')));
});

const chat = (content) => json({ choices: [{ message: { content }, finish_reason: 'stop' }] });
const SHAPE = { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string' } } };

test('ask pregunta al modelo de texto y entiende su respuesta aunque venga con adornos', async () => {
  const { venice, of } = setup({ 'POST /chat/completions': chat('```json\n{"name":"Puerta"}\n``` ¡listo!') });
  assert.deepEqual(await venice.ask('Pon nombre.', SHAPE, 'una puerta vieja'), { name: 'Puerta' });
  const { body } = of('POST /chat/completions')[0];
  assert.equal(body.model, 'bueno', 'el más barato que devuelve JSON y puede ir sin razonar');
  assert.equal(body.reasoning_effort, 'none'); assert.equal(body.venice_parameters.include_venice_system_prompt, false); assert.deepEqual(body.response_format.json_schema.schema, SHAPE);
  assert.deepEqual(body.messages.map((m) => m.content), ['Pon nombre.', 'una puerta vieja']);
  await assert.rejects(setup({ 'POST /chat/completions': chat('no sé') }).venice.ask('x', SHAPE, 'y')); await assert.rejects(setup({ 'POST /chat/completions': json({}, 402) }).venice.ask('x', SHAPE, 'y'), { kind: 'balance' });
});

test('para preparar la descripción elige el modelo que mejor lo hace, sin versiones sin filtro ni caras', () => {
  const text = (id, usd, created = 1, more = {}) => ({ id, created, model_spec: spec({ name: id, privacy: 'private', capabilities: { supportsResponseSchema: true, supportsReasoning: false }, pricing: { input: { usd }, output: { usd: usd * 3 } }, ...more }) });
  const cheap = text('glm-4.7-flash-heretic', 0.01), free = text('deepseek-v4-1-flash-uncensored', 0.02, 9), mistral = text('mistral-small', 0.05), luna = text('luna', 0.02, 1, { privacy: 'anonymized' });
  const gemma = text('google-gemma-4-31b-it', 0.1), old = text('deepseek-v4-flash', 0.1, 2), fresh = text('deepseek-v5-flash', 0.2, 3), dear = text('deepseek-v6-flash', 20, 4);
  const best = (...list) => pickPlanner(list)?.id;
  assert.equal(best(cheap, free, mistral, gemma, old, fresh, dear), 'deepseek-v5-flash', 'el más nuevo de la familia que mejor lo hace, si es barato');
  assert.equal(best(cheap, free, mistral, gemma), 'google-gemma-4-31b-it');
  assert.equal(best(cheap, luna, mistral), 'mistral-small', 'si no están, el privado más barato');
  assert.equal(best(cheap, luna), 'luna'); assert.equal(best(cheap, free), undefined);
});

test('el nombre del botón es corto y no se queda a medias', () => {
  const cases = {
    'el sonido de un trombón triste': 'Trombón triste',
    'una puerta vieja que chirriaba en un castillo': 'Puerta vieja',
    'Aplausos': 'Aplausos', '  «lluvia» sobre un tejado de chapa  ': 'Lluvia sobre un tejado',
    'supercalifragilisticoespialidoso': 'Supercalifragilisticoesp',
  };
  for (const [text, name] of Object.entries(cases)) assert.equal(shortName(text), name);
});

test('balance comprueba la clave y suma lo que queda', async () => {
  const { venice } = setup({ 'GET /api_keys/rate_limits': json({ data: { accessPermitted: true, balances: { USD: 5.5, DIEM: 2, BUNDLED_CREDITS: 1 } } }) });
  assert.deepEqual(await venice.balance(), { usd: 6.5, diem: 2, allowed: true });
  const spent = setup({ 'GET /api_keys/rate_limits': json({ data: { accessPermitted: false, balances: { USD: 0 } } }) });
  assert.deepEqual(await spent.venice.balance(), { usd: 0, diem: 0, allowed: false });
  await assert.rejects(setup({ 'GET /api_keys/rate_limits': json({}, 401) }).venice.balance(), { kind: 'key' });
});

test('una frase se llama como lo que dice: entera, o hasta la última pausa que quepa, sin palabras sueltas al final', () => {
  const cases = {
    '¡Que pase el siguiente!': 'Que pase el siguiente', 'Se acabó la fiesta, cada uno a su casa': 'Se acabó la fiesta', '¡Que pase el siguiente, por favor!': 'Que pase el siguiente', 'Gracias, Zaragoza, os quiero mucho': 'Gracias Zaragoza',
    'Esta noche la ciudad es nuestra': 'Esta noche la ciudad', 'Hola, me llamo Juan y soy el presentador': 'Hola me llamo Juan', "don't let the party stop!": "Don't let the party stop", 'And the winner is... you!': 'And the winner is you', 'Ladies and gentlemen, welcome to the show': 'Ladies and gentlemen',
    'Supercalifragilisticoespialidoso total': 'Supercalifragilisticoesp', '¡¡!!': 'Frase', '': 'Frase',
  };
  for (const [say, name] of Object.entries(cases)) assert.equal(lineName(say), name);
});

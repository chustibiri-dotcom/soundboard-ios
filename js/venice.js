// Cliente de Venice para crear efectos de sonido.
// La clave la da la app en cada petición y solo viaja en la cabecera Authorization.
import { toEnglish, normalize } from './translate.js';
import { ICONS, isIcon, suggestIcon } from './icons.js';

const BASE = 'https://api.venice.ai/api/v1';
export const NAME_LENGTH = 24;

const MESSAGES = {
  key: 'Venice no acepta la clave. Revísala en Ajustes.',
  balance: 'No queda saldo en Venice, o la clave ha llegado a su límite de gasto.',
  forbidden: 'Tu clave no tiene permiso para usar este modelo de Venice.',
  expired: 'Venice ya no guarda este sonido.',
  content: 'Venice ha rechazado esta descripción. Prueba con otras palabras.',
  limit: 'Demasiadas peticiones seguidas. Espera un momento.',
  busy: 'Venice está saturado ahora mismo. Prueba dentro de un minuto.',
  server: 'Venice no ha podido crear el sonido. Cuando falla, no se cobra.',
  network: 'No hay conexión con Venice.',
  request: 'Venice no ha aceptado la petición.',
  slow: 'Venice está tardando más de lo normal. El sonido sigue en marcha.',
};
const BY_STATUS = { 400: 'request', 401: 'key', 402: 'balance', 403: 'forbidden', 404: 'expired', 408: 'busy', 422: 'content', 429: 'limit', 502: 'busy', 503: 'busy', 504: 'busy' };

export class VeniceError extends Error {
  constructor(kind, detail) { super(detail ? `${MESSAGES[kind]} (${detail})` : MESSAGES[kind]); this.name = 'VeniceError'; this.kind = kind; }
}

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

/** Nombre corto para un botón: sin artículo delante ni palabras sueltas al final. */
export function shortName(text) {
  const words = String(text).replace(/["«»“”.,;:]+/g, ' ').trim().replace(/^(el |un |efecto de )?(sonido|ruido|efecto) (de|del) /i, '').replace(/^(el|la|los|las|un|una|unos|unas) /i, '').split(/\s+/);
  let name = '';
  for (const w of words) { const next = name ? `${name} ${w}` : w; if (next.length > NAME_LENGTH) break; name = next; }
  if (words.join(' ') !== name) while (/ (que|de|del|la|el|los|las|un|una|y|en|con|a|al|no|se|por|para)$/i.test(name)) name = name.slice(0, name.lastIndexOf(' '));
  name ||= words[0].slice(0, NAME_LENGTH);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const PLANNER = `You turn a short description of a sound, usually in Spanish, into settings for a sound-effect generator and a soundboard button.
Reply with one JSON object and nothing else:
- "prompt": the sound in English for a text-to-sound-effects model. Say what makes the sound, how it evolves, the material, the space and the recording style. One sentence, 8 to 40 words. Only sounds, never images or story. No music unless asked. If they want someone to say words, quote those words in their original language.
- "name": label for the button in natural Spanish, keeping the small words, such as "Puerta de castillo" or "Ovni aterrizando". 1 to 4 words, at most ${NAME_LENGTH} characters, only the first letter uppercase.
- "icon": the one from this list that best shows what makes the sound: ${ICONS.map((i) => i.id).join(', ')}.
- "seconds": natural length of the sound, a whole number from 1 to 22. A single hit is 1 or 2, a short action 3 to 5, an ambience 12 to 20.
- "loop": true only for continuous ambiences or backgrounds that should repeat (rain, crowd murmur, engine idling).`;

const SCHEMA = {
  type: 'json_schema',
  json_schema: { name: 'boton', strict: true, schema: {
    type: 'object', additionalProperties: false, required: ['prompt', 'name', 'icon', 'seconds', 'loop'],
    properties: { prompt: { type: 'string' }, name: { type: 'string' }, icon: { type: 'string' }, seconds: { type: 'number' }, loop: { type: 'boolean' } },
  } },
};

// Las familias que mejor preparan estas descripciones: nombres naturales, icono acertado y menos de 2 segundos.
const PLANNERS = [/deepseek.*flash/i, /gemma/i];
const UNFILTERED = /uncensored|unrestricted|heretic|role-?play/i;
const MAX_PLAN_COST = 0.001; // dólares por descripción

/** El modelo de texto que prepara la descripción, elegido de la lista que Venice ofrece hoy. */
export function pickPlanner(models) {
  const cost = ({ model_spec: { pricing: p } }) => (p?.input && p?.output ? (1500 * p.input.usd + 120 * p.output.usd) / 1e6 : Infinity);
  const family = ({ id }) => { const i = PLANNERS.findIndex((r) => r.test(id)); return i < 0 ? PLANNERS.length : i; };
  const usable = models.filter((m) => {
    const { capabilities: c = {}, name = '', offline, deprecation } = m.model_spec;
    return !offline && !deprecation && !UNFILTERED.test(`${m.id} ${name}`) && cost(m) <= MAX_PLAN_COST
      && c.supportsResponseSchema && (!c.supportsReasoning || c.reasoningEffortOptions?.includes('none'));
  });
  const known = usable.filter((m) => family(m) < PLANNERS.length).sort((a, b) => family(a) - family(b) || b.created - a.created);
  const others = usable.sort((a, b) => (b.model_spec.privacy === 'private') - (a.model_spec.privacy === 'private') || cost(a) - cost(b));
  return known[0] ?? others[0];
}

export function createVenice({ getKey, fetch = (...a) => globalThis.fetch(...a), wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const prices = new Map();
  let textModel;

  async function call(path, { body, needsKey = true, signal } = {}) {
    const key = getKey();
    if (needsKey && !key) throw new VeniceError('key');
    let response;
    try {
      response = await fetch(BASE + path, {
        method: body ? 'POST' : 'GET', signal,
        headers: { ...(key && { Authorization: `Bearer ${key}` }), ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new VeniceError('network');
    }
    if (response.ok) return response;
    const kind = BY_STATUS[response.status] ?? 'server';
    const detail = kind === 'request' ? await response.json().then((b) => (typeof b.error === 'string' ? b.error : b.error?.message), () => undefined) : undefined;
    throw new VeniceError(kind, detail);
  }

  async function effectModels() {
    const { data } = await (await call('/models?type=music', { needsKey: false })).json();
    const rank = (id) => { const i = [/elevenlabs.*sound-effects/, /sound-?effects/, /mmaudio/].findIndex((r) => r.test(id)); return i < 0 ? 9 : i; };
    return data
      .filter(({ id, model_spec: s }) => /sound-?effects?|sfx|mmaudio|text-to-audio/i.test(id) && !s.offline && !s.voice_changer && !s.voices?.length)
      .sort((a, b) => rank(a.id) - rank(b.id))
      .map(({ id, model_spec: s }) => ({
        id, name: s.name ?? id, loop: s.supports_loop === true, options: s.duration_options,
        min: Math.ceil(s.min_duration ?? 1), max: Math.floor(s.max_duration ?? 22),
        timed: Boolean(s.min_duration || s.max_duration || s.duration_options?.length),
        minPrompt: s.min_prompt_length ?? 10, maxPrompt: s.prompt_character_limit ?? 450,
      }));
  }

  const secondsFor = (model, seconds) => (model.options?.length
    ? model.options.map(Number).reduce((a, b) => (Math.abs(b - seconds) < Math.abs(a - seconds) ? b : a))
    : clamp(Math.round(seconds), model.min, model.max));

  /** Precio en dólares de un sonido, o null si no se puede saber. */
  async function price(model, seconds) {
    const body = { model: model.id, ...(model.timed && { duration_seconds: secondsFor(model, seconds) }) };
    const id = JSON.stringify(body);
    if (!prices.has(id)) {
      try { prices.set(id, (await (await call('/audio/quote', { body, needsKey: false })).json()).quote); } catch { return null; }
    }
    return prices.get(id);
  }

  /** Encola un sonido. Se cobra aquí: nunca se reintenta solo. */
  async function queue({ model, prompt, seconds, loop = false }) {
    let text = prompt.trim();
    if (text.length < model.minPrompt) text = `${text} sound effect`;
    const response = await call('/audio/queue', { body: {
      model: model.id, prompt: text.slice(0, model.maxPrompt),
      ...(model.timed && { duration_seconds: secondsFor(model, seconds) }),
      ...(loop && model.loop && { loop: true }),
    } });
    const { queue_id } = await response.json();
    return { model: model.id, queue_id };
  }

  /** Espera a que el sonido esté listo. Los cortes de red no lo dan por perdido: ya está pagado. */
  async function collect({ model, queue_id }, { onProgress, signal } = {}) {
    for (let attempt = 0; attempt < 240; attempt++) {
      if (signal?.aborted) throw signal.reason;
      try {
        const response = await call('/audio/retrieve', { body: { model, queue_id }, signal });
        const mime = response.headers.get('content-type') ?? '';
        if (!mime.includes('json')) return { bytes: await response.arrayBuffer(), mime: mime.split(';')[0] };
        const status = await response.json();
        if (/fail|error/i.test(status.status ?? '')) throw new VeniceError('server');
        onProgress?.(clamp((status.execution_duration ?? attempt * 2500) / (status.average_execution_time || 15000), 0, 0.96));
      } catch (error) {
        if (!['network', 'limit', 'busy'].includes(error.kind)) throw error;
      }
      await wait(2500);
    }
    throw new VeniceError('slow');
  }

  /** Borra el sonido de los servidores de Venice, cuando ya está guardado aquí. */
  async function finish({ model, queue_id }) {
    try { await call('/audio/complete', { body: { model, queue_id } }); } catch { /* caduca solo */ }
  }

  async function planner() {
    if (!textModel) {
      const { data } = await (await call('/models?type=text', { needsKey: false })).json();
      const best = pickPlanner(data);
      textModel = { id: best?.id ?? 'default', reasons: Boolean(best?.model_spec.capabilities.supportsReasoning) };
    }
    return textModel;
  }

  /** De «una puerta vieja que chirría» a { prompt, name, icon, seconds, loop }. */
  async function plan(text) {
    const request = text.trim();
    const local = { prompt: `${toEnglish(request).text}. ${request}`, name: shortName(request), icon: suggestIcon(request), seconds: 5, loop: false };
    try {
      const model = await planner();
      const response = await call('/chat/completions', { signal: AbortSignal.timeout?.(15000), body: {
        model: model.id, temperature: 0.4, max_completion_tokens: 400, response_format: SCHEMA,
        ...(model.reasons && { reasoning_effort: 'none' }),
        venice_parameters: { include_venice_system_prompt: false, strip_thinking_response: true },
        messages: [{ role: 'system', content: PLANNER }, { role: 'user', content: request }],
      } });
      const content = (await response.json()).choices?.[0]?.message?.content ?? '';
      const found = JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1));
      if (typeof found.prompt !== 'string' || found.prompt.trim().length < 3) return local;
      return {
        prompt: found.prompt.trim(), name: typeof found.name === 'string' && normalize(found.name) ? shortName(found.name) : local.name,
        icon: isIcon(found.icon) ? found.icon : local.icon, seconds: clamp(Math.round(Number(found.seconds) || local.seconds), 1, 22), loop: found.loop === true,
      };
    } catch (error) {
      if (error.kind === 'key' || error.kind === 'balance') throw error;
      return local;
    }
  }

  /** Comprueba la clave y devuelve lo que se puede gastar con ella. */
  async function balance() {
    const { data } = await (await call('/api_keys/rate_limits')).json();
    const b = data?.balances ?? {};
    return { usd: (b.USD ?? 0) + (b.BUNDLED_CREDITS ?? 0), diem: b.DIEM ?? 0, allowed: data?.accessPermitted !== false };
  }

  return { effectModels, price, queue, collect, finish, plan, balance };
}

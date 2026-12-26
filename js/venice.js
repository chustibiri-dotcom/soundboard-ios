// Cliente de Venice: preguntar precio, encargar, recoger y ver el saldo. Qué se pide lo decide ai.js.
// La clave la da la app en cada petición y solo viaja en la cabecera Authorization.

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
  silent: 'Este modelo no contesta. Prueba otra vez o con otro modelo.',
};
const BY_STATUS = { 400: 'request', 401: 'key', 402: 'balance', 403: 'forbidden', 404: 'expired', 408: 'busy', 422: 'content', 429: 'limit', 502: 'busy', 503: 'busy', 504: 'busy' };

export class VeniceError extends Error {
  constructor(kind, detail) { super(detail ? `${MESSAGES[kind]} (${detail})` : MESSAGES[kind]); this.name = 'VeniceError'; this.kind = kind; }
}

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const PATIENCE = 75000, TRIES = 3; // milésimas que se espera a una voz, y veces que se pide si Venice está lleno

/** Nombre corto para un botón: sin artículo delante ni palabras sueltas al final. */
export function shortName(text) {
  const words = String(text).replace(/["«»“”.,;:]+/g, ' ').trim().replace(/^(el |un |efecto de )?(sonido|ruido|efecto) (de|del) /i, '').replace(/^(el|la|los|las|un|una|unos|unas) /i, '').split(/\s+/);
  let name = '';
  for (const w of words) { const next = name ? `${name} ${w}` : w; if (next.length > NAME_LENGTH) break; name = next; }
  if (words.join(' ') !== name) while (/ (que|de|del|la|el|los|las|un|una|y|en|con|a|al|no|se|por|para)$/i.test(name)) name = name.slice(0, name.lastIndexOf(' '));
  name ||= words[0].slice(0, NAME_LENGTH);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const LOOSE = /( (que|de|del|la|el|los|las|un|una|y|o|en|con|a|al|no|se|por|para|es|soy|su|mi|tu|me|te|lo|le|cada|como|si|the|an?|of|to|in|on|and|or|is|are|with|for|my|your|that))+$/i;
/** Una frase se llama como lo que dice: entera si cabe, y si no, hasta la última pausa que quepa. */
export function lineName(say) {
  const parts = String(say).replace(/["«»“”()]+/g, ' ').split(/[¡!¿?.…,;:]+/).map((part) => part.trim().replace(/\s+/g, ' ')).filter(Boolean), whole = parts.join(' ');
  const fit = (list) => { let name = ''; for (const x of list) { const next = name ? `${name} ${x}` : x; if (next.length > NAME_LENGTH) break; name = next; } return name; };
  let name = fit(parts); if (name.length < 10 && name !== whole) name = fit(whole.split(' ')).replace(LOOSE, '');
  name ||= whole.slice(0, NAME_LENGTH) || 'Frase'; return name.charAt(0).toUpperCase() + name.slice(1);
}

// Las familias que mejor preparan estas descripciones, y en menos de 2 segundos.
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
      throw new VeniceError(error.name === 'TimeoutError' ? 'silent' : 'network');
    }
    if (response.ok) return response;
    const kind = BY_STATUS[response.status] ?? 'server';
    const detail = kind === 'request' ? await response.json().then((b) => (typeof b.error === 'string' ? b.error : b.error?.message), () => undefined) : undefined;
    throw new VeniceError(kind, detail);
  }

  /** Los modelos de música, efectos y voz que Venice ofrece ahora mismo. `now`: contestan al momento, sin encargo. */
  async function models() {
    const list = async (type) => (await (await call(`/models?type=${type}`, { needsKey: false })).json()).data.filter(({ model_spec: s }) => !s.offline && !s.voice_changer).map(({ id, created, model_spec }) => ({ id, created, ...model_spec }));
    const [made, spoken] = await Promise.all([list('music'), list('tts')]), twice = new Set(spoken.map((m) => `${m.id}-studio`));
    return [...made.filter((m) => !twice.has(m.id)), ...spoken.map((m) => ({ ...m, now: true }))];
  }

  /** Dice una frase y devuelve el audio. Solo se insiste si Venice está lleno: entonces no la ha dicho ni la ha cobrado. */
  async function speak(body) {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await call('/audio/speech', { body, signal: AbortSignal.timeout?.(PATIENCE) }), mime = (response.headers.get('content-type') ?? '').split(';')[0];
        if (!/^(audio|application\/octet)/.test(mime)) throw new VeniceError('server');
        return { bytes: await response.arrayBuffer(), mime };
      } catch (error) { if (attempt >= TRIES || !['limit', 'busy'].includes(error.kind)) throw error; }
      await wait(2000 * attempt);
    }
  }

  /** Precio en dólares, o null si no se puede saber. */
  async function quote(body) {
    const id = JSON.stringify(body);
    if (!prices.has(id)) {
      try { prices.set(id, (await (await call('/audio/quote', { body, needsKey: false })).json()).quote); } catch { return null; }
    }
    return prices.get(id);
  }

  /** Encarga un sonido. Se cobra aquí: nunca se reintenta solo. */
  async function queue(body) {
    const { queue_id } = await (await call('/audio/queue', { body })).json();
    return { model: body.model, queue_id };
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

  /** Pregunta a un modelo de texto y devuelve su respuesta con la forma de `schema`. */
  async function ask(system, schema, text) {
    const model = await planner(), response = await call('/chat/completions', { signal: AbortSignal.timeout?.(15000), body: {
      model: model.id, temperature: 0.4, max_completion_tokens: 400, response_format: { type: 'json_schema', json_schema: { name: 'respuesta', strict: true, schema } },
      ...(model.reasons && { reasoning_effort: 'none' }),
      venice_parameters: { include_venice_system_prompt: false, strip_thinking_response: true },
      messages: [{ role: 'system', content: system }, { role: 'user', content: text }],
    } });
    const content = (await response.json()).choices?.[0]?.message?.content ?? '';
    return JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1));
  }

  /** Comprueba la clave y devuelve lo que se puede gastar con ella. */
  async function balance() {
    const { data } = await (await call('/api_keys/rate_limits')).json();
    const b = data?.balances ?? {};
    return { usd: (b.USD ?? 0) + (b.BUNDLED_CREDITS ?? 0), diem: b.DIEM ?? 0, allowed: data?.accessPermitted !== false };
  }

  return { models, speak, quote, queue, collect, finish, ask, balance };
}

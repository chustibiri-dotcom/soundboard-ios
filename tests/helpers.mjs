// La lista de modelos de Venice, tal como la contesta de verdad, y lo que Venice rechazaría de una petición.
import { readFileSync } from 'node:fs';
import { createVenice } from '../js/venice.js';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
export const veniceList = read('./modelos-venice.json'), voiceList = read('./voces-venice.json');
/** Esa lista, como la recibe la app. */
export const realModels = await createVenice({ getKey: () => '', fetch: async (url) => Response.json(url.includes('tts') ? voiceList : veniceList) }).models();

/** Lo que Venice rechazaría de una petición, según lo que cada modelo dice de sí mismo. */
export function complaints({ model, prompt, ...rest }, { quote = false } = {}) {
  const m = realModels.find((x) => x.id === model), out = [];
  if (m.now) return spoken(m, { prompt, ...rest });
  const fits = (s) => Number.isInteger(s) && s >= m.min_duration && s <= m.max_duration;
  const says = {
    loop: m.supports_loop, voice: m.voices?.includes(rest.voice), language_code: m.supports_language_code && /^[a-z]{2}$/.test(rest.language_code),
    character_count: quote && Boolean(m.pricing.per_thousand_characters), duration_seconds: m.duration_options ? m.duration_options.includes(rest.duration_seconds) : fits(rest.duration_seconds),
  };
  if (!quote && (prompt.trim().length < m.min_prompt_length || prompt.length > m.prompt_character_limit)) out.push(`texto de ${prompt.length}`);
  for (const [key, value] of Object.entries(rest)) if (!says[key]) out.push(`${key}: ${value}`);
  if (quote && m.pricing.per_thousand_characters && !rest.character_count) out.push('faltan las letras');
  return out;
}

/** Lo mismo, de /audio/speech. Medido con peticiones de verdad: solo estos entienden una indicación, y cada uno llama al idioma a su manera. */
function spoken(m, { prompt, input, voice, language, ...rest }) {
  const out = Object.keys(rest);
  const names = /gemini/.test(m.id) ? /^(Spanish \((Spain|Mexico)\)|English \((US|UK)\))$/ : /xai|turbo/.test(m.id) ? /^(es|en)$/ : /minimax|qwen/.test(m.id) ? /^(Spanish|English)$/ : /^$/;
  if (!input?.trim() || input.length > 4096) out.push(`texto de ${input?.length}`);
  if (!m.voices.includes(voice)) out.push(`voz ${voice}`);
  if (prompt !== undefined && (!/gemini|qwen3/.test(m.id) || prompt.length > 500 || !prompt)) out.push(`indicación de ${prompt.length}`);
  if (language !== undefined && !names.test(language)) out.push(`idioma ${language}`);
  return out;
}

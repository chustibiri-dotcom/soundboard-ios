// Qué modelos de Venice sirven para crear un sonido o decir una frase, qué admite cada uno y cuánto cuesta. Las voces van aparte, en voices.js.
// Todo sale de la lista que Venice ofrece en ese momento: aquí solo se dice cuál va delante y para qué viene bien.
import { speaksIn } from './voices.js';

const LONGEST = 22, USUALLY = 5; // segundos: lo más que se pide, y lo que se pide si no se dice nada

/** Lo que se sabe de cada familia, en el orden en que se enseñan. El primero que haya es el recomendado. */
const KNOWN = [
  [/^elevenlabs-sound-effects/, 'Efectos, golpes y ambientes de todo tipo'],
  [/^sonilo.*effects/, 'Efectos con licencia de uso comercial'],
  [/^mmaudio/, 'Sencillo y barato'],
  [/^stable-audio/, 'Ambientes y texturas; mínimo 5 segundos'],
  [/gemini.*tts|tts.*gemini/, 'Hace caso a lo que le digas, y también canta'],
  [/^elevenlabs-tts-v[\d-]+-turbo/, 'Muy natural: grita, susurra y se ríe'],
  [/^elevenlabs-tts-v/, 'Como Turbo, con más calidad'],
  [/minimax-speech/, 'Voces con mucho carácter'],
  [/-xai-/, 'Muchas voces, de tono tranquilo'],
  [/gradium/, 'Muy rápido, con pocas voces'],
  [/elevenlabs-turbo/, 'Lectura clara. En español, acento latino'],
  [/^elevenlabs-tts-multilingual/, 'Lectura tranquila, en 29 idiomas'],
  [/kokoro/, 'Casi gratis y sencillo'],
  [/qwen3/, 'Solo inglés. Hace caso a lo que le digas'],
  [/inworld/, 'Solo inglés, con voces de personaje'],
  [/chatterbox/, 'Solo inglés. Tarda unos 20 segundos'],
];
const OLDER = 'Versión anterior', NEVER = /orpheus|qwen3-0-6b/; // uno no contesta casi nunca; el otro es el pequeño de dos iguales

/** Los de siempre, por si la lista de Venice no llega. */
const USUAL = {
  sonido: { id: 'elevenlabs-sound-effects-v2', name: 'ElevenLabs Sound Effects', supports_loop: true, min_duration: 1, max_duration: 22, prompt_character_limit: 450 },
  frase: {
    id: 'tts-gemini-3-8-flash', name: 'Gemini 3.8 Flash TTS', now: true, pricing: { input: { usd: 56.25 } },
    voices: 'Achernar Achird Algenib Algieba Alnilam Aoede Autonoe Callirrhoe Charon Despina Enceladus Erinome Fenrir Gacrux Iapetus Kore Laomedeia Leda Orus Puck Pulcherrima Rasalgethi Sadachbia Sadaltager Schedar Sulafat Umbriel Vindemiatrix Zephyr Zubenelgenubi'.split(' '),
  },
};

const speaks = (m) => Boolean(m.now || m.pricing?.per_thousand_characters);
/** Si se le puede decir cuánto tiene que durar. */
const timed = (m) => Boolean(m.duration_options?.length || m.max_duration);
const SERVES = { sonido: (m) => !speaks(m) && timed(m) && /sound.?effects/i.test(`${m.id} ${m.name ?? ''} ${m.description ?? ''}`), frase: speaks };

/** «elevenlabs-tts-v3» y «elevenlabs-tts-v4» son el mismo modelo en dos versiones. La nueva es la última en llegar; si llegaron a la vez, la de número más alto. */
const VERSION = /-v?\d+(-\d+)*(?=-|$)/, family = (id) => id.replace(VERSION, '');
const age = (a, b) => b.created - a.created || (VERSION.exec(b.id)?.[0] ?? '').localeCompare(VERSION.exec(a.id)?.[0] ?? '', 'en', { numeric: true });

/** Los que sirven para un sonido o para una frase, cada uno con su nota: primero el recomendado y al final las versiones viejas. */
export function modelsFor(kind, list, language = 'es') {
  const useful = list.filter((m) => !NEVER.test(m.id) && SERVES[kind](m) && (kind !== 'frase' || speaksIn(m, language))), old = (m) => useful.some((n) => family(n.id) === family(m.id) && age(n, m) < 0);
  const found = useful.map((m) => { const at = KNOWN.findIndex(([id]) => id.test(m.id)); return { ...m, old: old(m), rank: at < 0 ? KNOWN.length : at, note: old(m) ? OLDER : KNOWN[at]?.[1] ?? '' }; });
  return found.sort((a, b) => a.old - b.old || a.rank - b.rank || age(a, b)).map(({ old: _, rank, ...m }, i) => ({ ...m, best: i === 0 }));
}

/** El elegido, si Venice lo sigue ofreciendo; si no, el recomendado. Los de voz «-studio» son los mismos por encargo. */
export function chooseModel(kind, list, id, language) {
  const all = list ? modelsFor(kind, list, language) : [], same = id?.replace(/-studio$/, '');
  return all.find((m) => m.id === id) ?? all.find((m) => m.id === same) ?? all[0] ?? { ...USUAL[kind], note: '', best: true };
}

/** Segundos que se le piden, o null si no se le puede decir. */
export function secondsFor(kind, m, { asked }) {
  if (kind === 'frase' || !timed(m)) return null;
  const s = asked ?? USUALLY, top = Math.min(LONGEST, m.max_duration ?? LONGEST);
  if (m.duration_options?.length) return m.duration_options.map(Number).reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a));
  return Math.min(top, Math.max(Math.ceil(m.min_duration ?? 1), Math.round(s)));
}

/** Dólares, redondeados al céntimo de arriba como hace Venice, o null si no se sabe. Lo que se dice al momento va por letra y sin redondear. */
export function estimate({ pricing: p }, { seconds, characters }) {
  if (p?.input) return characters ? p.input.usd * characters / 1e6 : null;
  const dollars = p?.generation?.usd ?? (characters ? p?.per_thousand_characters?.usd * characters / 1000 : p?.per_second?.usd * seconds);
  return dollars > 0 ? Math.max(1, Math.ceil(dollars * 100 - 1e-6)) / 100 : null;
}

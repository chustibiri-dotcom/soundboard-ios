// Qué se le pide a Venice para hacer un botón: un sonido que se describe o una frase que se dice.
// A cada modelo se le pide solo lo que admite (js/models.js): Venice rechaza la petición si sobra un campo.
import { toEnglish, normalize } from './translate.js';
import { ICONS, isIcon, suggestIcon } from './icons.js';
import { chooseModel, estimate, modelsFor, secondsFor } from './models.js';
import { NAME_LENGTH, lineName, shortName } from './venice.js';
import { delivery, isEnglish, readHow, tells, voiceIn } from './voices.js';

const KINDS = ['sonido', 'frase'], TRIES = 3; // veces que se pide la lista de modelos si llega incompleta

const IDEAS = {
  sonido: ['Un ovni aterrizando', 'Puerta de castillo abriéndose', 'Monstruo roncando', 'Multitud decepcionada', 'Nave que despega', 'Burbujas en un caldero'],
  frase: {
    es: ['¡Que pase el siguiente!', '¡Respuesta incorrecta!', '¡Y el ganador es…!', 'Se acabó el tiempo', '¡A comer!', 'Silencio, por favor', '¿Cómo dices?', '¡Esto es increíble!'],
    en: ['And the winner is…', 'Ladies and gentlemen, welcome!', 'Are you ready?', 'Get out of here!', 'What do you think?', "Let's do this!", 'I know, I know…', 'One more time!'],
  },
};
/** Con qué empezar si no se te ocurre nada. */
export const ideasFor = (kind, language = 'es') => IDEAS[kind][language] ?? IDEAS[kind];

const string = { type: 'string' }, bool = { type: 'boolean' }, shape = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

const PLANNER = `You turn a short description of a sound, usually in Spanish, into settings for a sound-effect generator and a soundboard button.
Reply with one JSON object and nothing else:
- "prompt": the sound in English for a text-to-sound-effects model. Say what makes the sound, how it evolves, the material, the space and the recording style. One sentence, 8 to 40 words. Only sounds, never images or story. No music unless asked. If they want someone to say words, quote those words in their original language.
- "name": label for the button in natural Spanish, keeping the small words, such as "Puerta de castillo" or "Ovni aterrizando". 1 to 4 words, at most ${NAME_LENGTH} characters, only the first letter uppercase.
- "icon": the one from this list that best shows what makes the sound: ${ICONS.map((i) => i.id).join(', ')}.
- "seconds": natural length of the sound, a whole number from 1 to 22. A single hit is 1 or 2, a short action 3 to 5, an ambience 12 to 20.
- "loop": true only for continuous ambiences or backgrounds that should repeat (rain, crowd murmur, engine idling).`;
const PLAN = shape({ prompt: string, name: string, icon: string, seconds: { type: 'number' }, loop: bool });

/** Lo que se le pregunta al modelo de texto antes de decir una frase: la traducción, cómo decirla, o las dos cosas de una vez. */
const SAY = '- "say": the line, translated into the short, natural English a native would say, shout or sing. Same meaning, similar length, same energy and punctuation. If it is already in English, copy it exactly.';
const HOW = `- "how": 6 to 30 words in English, telling the actor how to say it, from the "how" they give you, usually in Spanish: kind of voice, emotion, pace and volume. Say only what they ask for and what clearly goes with it. Never quote the line. If they want an accent, write "The speaker was born and raised in <place> and talks exactly like the locals". If they want it sung or rapped, add "Never spoken".
- "tag": the same in 1 to 5 plain English words, such as "drunk pirate, slurred".
- "accent": true if they ask for an accent, a nationality or a place of origin.`;
const actor = ({ translate, direct }) => ({ system: `You prepare a line for a voice actor. Reply with one JSON object and nothing else:\n${[translate && SAY, direct && HOW].filter(Boolean).join('\n')}`, schema: shape({ ...(translate && { say: string }), ...(direct && { how: string, tag: string, accent: bool }) }) });

const written = (x) => (typeof x === 'string' && x.trim() ? x.trim() : null), clamp = (x, min, max) => Math.min(max, Math.max(min, x));

export function createAi({ venice, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let list;
  /** La lista de Venice. Alguna vez llega sin los modelos de efectos: se pregunta otra vez, y solo se recuerda si está completa. */
  function load() {
    const ask = async () => { for (let attempt = 1; ; attempt++) { const all = await venice.models() ?? []; if (KINDS.every((kind) => modelsFor(kind, all).length)) return all; if (attempt === TRIES) throw new Error('Venice no ha dado su lista de modelos. Prueba otra vez.'); await wait(800); } };
    list ??= ask().catch((error) => { list = undefined; throw error; }); return list;
  }
  /** El modelo que se va a usar. Sin lista vale el de siempre, salvo que se haya elegido otro: entonces se dice, y no se gasta en uno que no se ha pedido. */
  async function find(kind, id, language) {
    try { return chooseModel(kind, await load(), id, language); } catch (error) { const usual = chooseModel(kind, null); if (id && id !== usual.id) throw error; return usual; }
  }

  /** De «una puerta vieja que chirría» a { prompt, name, icon, seconds, loop }. Si no llega ayuda, vale lo escrito. Sin clave o sin saldo no se sigue. */
  async function prepare(text) {
    const local = { prompt: `${toEnglish(text).text}. ${text}`, name: shortName(text), icon: suggestIcon(text), seconds: 5, loop: false }; let found;
    try { found = await venice.ask(PLANNER, PLAN, text); } catch (error) { if (error.kind === 'key' || error.kind === 'balance') throw error; }
    if (typeof found?.prompt !== 'string' || found.prompt.trim().length < 3) return local;
    return {
      prompt: found.prompt.trim(), name: typeof found.name === 'string' && normalize(found.name) ? shortName(found.name) : local.name, icon: isIcon(found.icon) ? found.icon : local.icon,
      seconds: clamp(Math.round(Number(found.seconds) || local.seconds), 1, 22), loop: found.loop === true,
    };
  }

  /** Lo que hay que saber antes de decir una frase: { say, told }. Solo se pregunta si hace falta traducir o si se ha escrito una manera propia. */
  async function rehearse(m, { text, language, how }) {
    const { own } = readHow(how), translate = language === 'en' && !isEnglish(text), direct = Boolean(own && tells(m)); if (!translate && !direct) return { say: text, told: null };
    let found = null; const { system, schema } = actor({ translate, direct });
    try { found = await venice.ask(system, schema, JSON.stringify({ line: text, ...(direct && { how }) })); } catch (error) { if (error.kind === 'key' || error.kind === 'balance') throw error; }
    if (translate && !written(found?.say)) throw new Error('No he podido traducirla. Prueba otra vez, o escríbela en inglés.'); // ni se cobra ni se dice en el idioma que no es
    const told = !direct ? null : written(found?.how) ? { how: written(found.how), tag: written(found.tag), accent: found.accent === true } : { how: tells(m) === 'prompt' ? how : '', tag: toEnglish(own).text, accent: /acento|accent/i.test(own) };
    return { say: translate ? written(found.say) : text, told };
  }

  const timed = (length) => length !== null && { duration_seconds: length };
  /** Venice no admite descripciones muy cortas en algunos modelos, ni demasiado largas en otros. */
  const fitted = (text, m) => (text.length < (m.min_prompt_length ?? 1) ? `${text} sound effect` : text).slice(0, m.prompt_character_limit ?? 450);

  /** Precio en dólares: el oficial o, si no llega, el de la lista. Null si no se sabe. */
  async function price({ kind, text = '', seconds, how, language, accent, model }) {
    const m = await find(kind, model, language), length = secondsFor(kind, m, { asked: seconds }), characters = kind !== 'frase' ? null : Math.max(1, m.now ? text.trim().length : delivery(m, { say: text.trim(), language, way: readHow(how).way, accent }).prompt.length);
    if (m.now) return estimate(m, { characters });
    return await venice.quote({ model: m.id, ...(characters && { character_count: characters }), ...timed(length) }) ?? estimate(m, { seconds: length, characters });
  }

  /** `plan`: la descripción ya preparada, si es otra versión de lo mismo. */
  async function sound({ text, seconds, loop, plan, model }) {
    const m = await find('sonido', model), idea = plan ?? await prepare(text), length = secondsFor('sonido', m, { asked: seconds ?? idea.seconds }), repeats = loop ?? idea.loop;
    const job = await venice.queue({ model: m.id, prompt: fitted(idea.prompt, m), ...timed(length), ...(repeats && m.supports_loop && { loop: true }) });
    return { job, plan: idea, pad: { name: idea.name, icon: idea.icon, prompt: text, loop: repeats, duration: length, made: { kind: 'sonido', text, ...(seconds && { seconds }), ...(loop && { loop }) } } };
  }

  /** Lo que contesta al momento se devuelve sin pedir, en `speech`; lo demás se encarga aquí. `said`: lo que va a decir, que puede ser una traducción. */
  async function phrase({ text, language = 'es', how = '', accent = null, voice: wanted, model }) {
    const m = await find('frase', model, language), voice = voiceIn(m, language, wanted), { say, told } = await rehearse(m, { text, language, how });
    const body = { model: m.id, ...(voice && { voice }), ...delivery(m, { say, language, way: readHow(how).way, accent, told }) };
    return { ...(m.now ? { speech: body } : { job: await venice.queue(body) }), said: say, pad: { name: lineName(say), icon: 'speaking-head', prompt: text, loop: false, made: { kind: 'frase', text, language, how, accent, voice } } };
  }

  return {
    price,
    /** Los modelos que sirven para algo, con el recomendado el primero. Falla si Venice no contesta. */
    models: async (kind, language) => modelsFor(kind, await load(), language),
    /** Encarga un botón (aquí se cobra) y dice cómo será: { job, plan, pad }, o { speech o job, said, pad } si es una frase. `pad.made`: con qué se ha hecho, para poder pedir otra versión. */
    order: ({ kind, text, ...rest }) => (kind === 'frase' ? phrase : sound)({ text: text.trim(), ...rest }),
  };
}

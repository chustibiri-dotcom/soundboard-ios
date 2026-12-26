// Las frases habladas: en qué idioma, con qué voz y cómo se dicen. Cada modelo se entera de una manera, y aquí se sabe cuál.

export const LANGUAGES = [['es', 'Español'], ['en', 'Inglés']];

/** Maneras de decirlo: [id, nombre, indicación para los modelos que obedecen, etiqueta de ElevenLabs, aviso]. Sin etiqueta: probado, y no le sale. */
export const WAYS = [
  ['animar', 'Animando', 'Hype MC firing up a festival crowd: huge energy, big smile, projecting the voice.', 'hype MC firing up a crowd'],
  ['grito', 'Gritando', 'Shouting at the top of the lungs, to be heard across a stadium.', 'shouting'],
  ['susurro', 'Susurrando', 'Whispering very close to the microphone, breathy, no voice at all.', 'whispers'],
  ['risa', 'Riéndose', 'Laughing out loud uncontrollably while speaking, can barely get the words out.', 'laughing hysterically'],
  ['canto', 'Cantando', 'Singing it as a catchy pop hook: clear melody, long held notes. Never spoken.', null],
  ['rap', 'Rapeando', 'MC on the mic, old-school hip hop verse at 95 BPM: rap flow, sing-song cadence, strong stress on the beat. It is a song, never plain speech.', null, 'Rapear le sale a ratos. Si no te convence, pide otra versión.'],
  ['locutor', 'De locutor', 'Late-night radio host: very deep, velvety, slow, close to the microphone.', 'deep slow late-night radio host voice'],
  ['trailer', 'De tráiler', 'Epic movie trailer narrator: gravelly, very deep, dramatic pauses.', 'epic movie trailer narrator, deep and gravelly'],
  ['robot', 'Como un robot', 'Old computer speech synthesizer: flat monotone robot, no emotion, every syllable the same length and pitch.', null],
  ['malvado', 'Con maldad', 'Evil movie villain: low, slow, menacing, relishing every word, with a dark chuckle.', 'evil villain, menacing'],
  ['misterio', 'Con misterio', 'Mysterious storyteller: hushed, slow, suspenseful pauses, as if telling a secret in the dark.', 'mysterious, hushed and slow'],
  ['seducir', 'Seduciendo', 'Slow, seductive, breathy, half smiling, very close to the microphone.', 'seductive, breathy'],
  ['enfado', 'Con enfado', 'Furious, yelling in someone\'s face, teeth clenched, spitting out every word. No smile, no warmth at all.', 'furious, yelling'],
  ['llanto', 'Llorando', 'Sobbing uncontrollably: voice breaking, sniffling.', 'sobbing, crying'],
  ['miedo', 'Con miedo', 'Terrified: trembling voice, stuttering, short scared breaths.', 'terrified, trembling'],
  ['aliento', 'Sin aliento', 'Exhausted and out of breath after running, panting between words.', 'exhausted, panting'],
  ['crio', 'Como un niño', 'A five-year-old kid: high-pitched child voice, excited, playful.', 'little kid voice, excited'],
  ['anciana', 'Voz anciana', 'A ninety-year-old: thin, shaky, creaky elderly voice, slow.', null],
  ['futbol', 'Narrando un gol', 'Football commentator screaming a goal: explosive, very fast, stretching the last vowels.', null],
  ['opera', 'En plan ópera', 'Dramatic opera singer: sung, powerful, long vibrato notes. Never spoken.', null],
];

/**
 * De dónde es quien habla: [id, nombre, origen, etiqueta de ElevenLabs, idioma para Gemini]. «Con acento de…» sale exagerado o no sale;
 * funciona decir de dónde es y qué hace con los sonidos. Sin decir nada, el español sale latino. Va delante de la manera: detrás se pierde.
 */
export const ACCENTS = {
  es: [
    ['espana', 'De España', 'Castilian Spanish speaker, born and raised in Madrid'], ['latino', 'Latino', ''], ['mexico', 'Mexicano', 'Mexican speaker, born and raised in Mexico City', 'strong Mexican accent', 'Spanish (Mexico)'],
    ['argentina', 'Argentino', 'Argentine speaker, born and raised in Buenos Aires, saying every ll and y as sh, with porteño intonation'], ['caribe', 'Caribeño', 'Puerto Rican speaker, born and raised in San Juan, dropping every final s and d, saying final r as l'],
    ['andalucia', 'Andaluz', 'Andalusian Spanish speaker, born and raised in Cádiz, aspirating every s and dropping final consonants'],
  ],
  en: [
    ['eeuu', 'Americano', ''], ['londres', 'Británico', 'British speaker, born and raised in London', 'strong British accent'], ['jamaica', 'Jamaicano', 'Sound system selector from Kingston, Jamaica, with a very thick Patois accent and dancehall melody'],
    ['australia', 'Australiano', 'Bloke from the Australian outback with a very thick, broad Aussie accent'],
  ],
};

/** Cómo se le habla a cada familia: con una indicación aparte (`prompt`) o con etiquetas (`tag`), con qué nombre pide el idioma y si solo le sale el inglés. */
const FAMILIES = [
  [/gemini/, { tells: 'prompt', es: 'Spanish (Spain)', en: 'English (US)', cast: ['Kore firme|Laomedeia animada|Sulafat cálida|Leda juvenil|Erinome clara|Gacrux madura|Zephyr brillante|Aoede ligera|Callirrhoe relajada|Autonoe alegre|Despina suave|Achernar delicada|Vindemiatrix dulce', 'Puck animada|Fenrir enérgica|Charon grave|Algenib rasposa|Orus firme|Enceladus susurrante|Iapetus clara|Umbriel relajada|Algieba suave|Rasalgethi de locutor|Alnilam decidida|Schedar serena|Achird amable|Zubenelgenubi informal|Sadachbia viva|Sadaltager sabia|Pulcherrima cercana'] }],
  [/^elevenlabs-tts-v[3-9]/, { tells: 'tag' }], [/elevenlabs-turbo/, { es: 'es', en: 'en' }],
  [/-xai-/, { es: 'es', en: 'en', cast: ['eve cálida|ara suave|carina juvenil|celeste de locutora|iris aguda|luna natural|ursa dulce', 'rex de locutor|altair grave|zagan profunda|perseus relajada|helios madura|leo clara|atlas juvenil|castor alegre|cosmo cercana|helix informal|kepler limpia|lumen joven|lux serena|naksh tranquila|orion cálida|rigel neutra|sal seria|sirius simpática|zenith desenfadada'] }],
  [/minimax-speech/, { es: 'Spanish', en: 'English', cast: ['CalmWoman =Tranquila|LivelyGirl =Animada|ExuberantGirl =Eufórica|SweetGirl =Dulce|LovelyGirl =Encantadora|InspirationalGirl =Soñadora|WiseWoman =Sabia|ImposingManner =Imponente', 'DeepVoiceMan =Grave|DeterminedMan =Decidida|CasualGuy =Informal|FriendlyPerson =Amable|ElegantMan =Elegante|PatientMan =Paciente|YoungKnight =Juvenil'] }],
  [/gradium/, { cast: { es: ['Valentina', 'Sergio'], en: ['Emma|Eva', 'Kent|Jack'] } }],
  [/kokoro/, { cast: { es: ['ef_dora latina', 'em_alex de España|em_santa =Santa · festiva'], en: ['af_heart cálida|af_bella viva|af_nicole susurrante|af_alloy|af_aoede|af_jadzia|af_jessica|af_kore|af_nova|af_river|af_sarah|af_sky|bf_emma británica|bf_alice británica|bf_lily británica', 'am_michael clara|am_fenrir enérgica|am_puck animada|am_adam|am_echo|am_eric|am_liam|am_onyx grave|am_santa|bm_george británica|bm_daniel británica|bm_fable británica|bm_lewis británica'] } }],
  [/qwen3/, { tells: 'prompt', only: 'en', en: 'English', cast: ['Serena|Vivian|Ono_Anna|Sohee', 'Ryan|Aiden|Eric|Dylan|Uncle_Fu'] }],
  [/inworld/, { only: 'en', cast: ['Ashley|Elizabeth|Luna|Olivia|Pixie infantil|Priya|Sarah', 'Alex|Craig|Edward|Hades de villano|Mark|Ronald|Theodore'] }],
  [/chatterbox/, { only: 'en', cast: ['Aurora|Britney|Siobhan|Vicky', 'Blade|Carl|Cliff|Richard|Rico'] }], [/orpheus/, { only: 'en' }],
];
/** Las voces de ElevenLabs, que son las mismas en todos sus modelos. Delante, las que mejor hablan español. */
const ELEVEN = ['Laura animada|Sarah suave|Charlotte seductora|Lily cálida|Aria expresiva|Jessica juvenil|Matilda amable|Alice clara|Rachel tranquila', 'Roger segura|Liam joven|Will simpática|Brian grave|Charlie informal|George cálida|Callum rasposa|Eric cercana|Chris natural|Daniel de locutor|Bill madura'];

const family = (m) => FAMILIES.find(([id]) => id.test(m.id))?.[1] ?? {}, find = (list, id) => list.find(([x]) => x === id) ?? null;
/** Cómo se le dice a un modelo la manera de hablar, o null si no se le puede decir. */
export const tells = (m) => family(m).tells ?? null;
export const speaksIn = (m, language) => (family(m).only ?? language) === language;
export const waysFor = (m) => (tells(m) === 'prompt' ? WAYS : tells(m) === 'tag' ? WAYS.filter(([, , , tag]) => tag) : []);
export const accentsFor = (m, language) => (tells(m) === 'prompt' ? ACCENTS[language] : tells(m) === 'tag' ? ACCENTS[language].filter(([, , , tag], i) => !i || tag).map(([id, name, ...rest], i) => [id, i ? name : 'Normal', ...rest]) : []);

const pretty = (id) => { const name = id.replace(/^[a-z]{2}_/, '').replace(/_/g, ' '); return name.charAt(0).toUpperCase() + name.slice(1); };
/** «Kore firme» → ['Kore', 'Kore · firme']; «CalmWoman =Tranquila» → ['CalmWoman', 'Tranquila'] */
function role(entry) { const at = entry.indexOf(' '), id = at < 0 ? entry : entry.slice(0, at), how = at < 0 ? '' : entry.slice(at + 1); return [id, how.startsWith('=') ? how.slice(1) : how ? `${pretty(id)} · ${how}` : pretty(id)]; }

/** Sus voces para un idioma, en grupos: [{ name: 'Mujer', voices: [[id, nombre]] }, …] */
export function voicesFor(m, language = 'es') {
  const has = m.voices ?? [], cast = family(m).cast ?? (/elevenlabs/.test(m.id) ? ELEVEN : []), split = !Array.isArray(cast), known = (split ? cast[language] : cast).map((list) => list.split('|').map(role).filter(([id]) => has.includes(id)));
  const rest = split ? [] : has.filter((id) => !known.flat().some(([x]) => x === id)).map((id) => [id, pretty(id)]);
  return [['Mujer', known[0] ?? []], ['Hombre', known[1] ?? []], [known.flat().length ? 'Otras' : 'Voces', rest]].filter(([, voices]) => voices.length).map(([name, voices]) => ({ name, voices }));
}
/** La voz elegida si el modelo la tiene; si no, la primera. Null si no se puede elegir. */
export function voiceIn(m, language, id) { const all = voicesFor(m, language).flatMap((g) => g.voices.map(([v]) => v)); return all.includes(id) ? id : all[0] ?? null; }

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase(), wayNamed = (s) => WAYS.find(([, name]) => plain(name) === plain(s))?.[0] ?? null;
/** «Cómo lo dice» en una sola línea: una manera de la lista, algo escrito a mano, o las dos cosas. */
export const writeHow = (way, own) => [find(WAYS, way)?.[1], String(own ?? '').trim()].filter(Boolean).join(', ');
/** Esa línea, entendida otra vez. */
export function readHow(text) { const parts = String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean), at = parts.findIndex(wayNamed); return { way: at < 0 ? null : wayNamed(parts[at]), own: parts.filter((_, i) => i !== at).join(', ') }; }

const ENGLISH = new Set("the you your we us they them let's lets go going goin' hands hand up down everybody everyone somebody people party are is am this that these those with come comin' coming on make some noise yeah yes love night tonight drop beat bass one two three four five ready steady put get got gonna wanna gotta it it's its my i i'm i'll and to of for all more time times dance dancing music back feel feeling right left now what what's who here there have want need can can't don't do does did won't will would should could stop stopping never ever always every how why when where which from out over under again keep turn move moving shake jump louder loud higher high low way world life heart baby girl boy man men woman women street city fire water light lights dark sky sun moon star stars dream dreams big small new old good bad best live play playing sound sounds check welcome ladies gentlemen house home king queen like just know think say said tell see look into about be been was were not nothing something everything another take taking give giving break breaking through only".split(' '));
/** Si una frase está claramente en inglés. */
export function isEnglish(text) { const words = String(text).toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? []; return words.length > 0 && !/[áéíóúüñ¡¿]/i.test(text) && words.filter((w) => ENGLISH.has(w)).length * 2 > words.length; }

const LIMIT = 500; // letras que caben en la indicación
/**
 * Lo que hay que pedirle a un modelo para que diga `say` de una manera.
 * `told`: { how, tag, accent } si alguien ha escrito la suya y ya está en inglés. Manda sobre la de la lista.
 */
export function delivery(m, { say, language = 'es', way = null, accent = null, told = null }) {
  const { es, en } = family(m), kind = tells(m), manner = find(WAYS, way), accents = accentsFor(m, language), from = told?.accent ? null : find(accents, accent) ?? accents[0], name = from?.[4] ?? { es, en }[language];
  const words = m.now ? 'input' : 'prompt';
  if (kind === 'tag') { const tags = [told?.tag?.replace(/[[\]]/g, '').trim() || manner?.[3], from?.[3]].filter(Boolean); return { [words]: `${tags.map((t) => `[${t}] `).join('')}${say}` }; }
  const origin = from?.[2] ?? '', how = (told?.how || manner?.[2] || '').slice(0, LIMIT - 2 - origin.length), low = /^[A-ZÁÉÍÓÚ][a-záéíóú]/.test(how) ? how.charAt(0).toLowerCase() + how.slice(1) : how;
  const prompt = kind !== 'prompt' ? '' : !origin ? how : how ? `${origin}: ${low}` : `${origin}.`;
  return { [words]: say, ...(prompt && { prompt }), ...(name && m.now && { language: name }), ...(m.supports_language_code && !m.now && { language_code: language }) };
}

// Qué es un botón: sus campos, sus valores por defecto y sus límites.
// Todo lo que entra (catálogo, bancos, copia importada) pasa por makePad.
import { isIcon, suggestIcon } from './icons.js';

export const COLORS = ['rojo', 'naranja', 'amarillo', 'verde', 'turquesa', 'azul', 'morado', 'rosa', 'hueso'];
export const MAX_VOLUME = 2;
export const NAME_MAX = 40;
const LONG = 6; // segundos: a partir de aquí, volver a tocar para el sonido
const KINDS = ['serie', 'buscado', 'ia', 'grabado', 'archivo'];

const number = (value, min, max, fallback) => {
  const n = typeof value === 'string' ? parseFloat(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const text = (value, max) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const link = (value) => (typeof value === 'string' && /^https:\/\//i.test(value) ? value.slice(0, 500) : null);

/** Color fijo para un nombre: el mismo nombre da siempre el mismo. */
function colorFor(name) {
  let hash = 7;
  for (const c of name) hash = (hash * 31 + c.codePointAt(0)) >>> 0;
  return COLORS[hash % (COLORS.length - 1)];
}

function makeCredit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    title: text(raw.title, 120), author: text(raw.author, 80) || 'Anónimo', bank: text(raw.bank, 40), page: link(raw.page),
    license: { label: text(raw.license?.label, 40) || 'Licencia sin indicar', url: link(raw.license?.url) },
  };
}

/** Con qué se pidió a la IA, para poder pedir otra versión. Lo que no se entienda se quita. */
function cleanMade(raw) {
  if (!['sonido', 'frase'].includes(raw?.kind) || !text(raw.text, 400)) return null;
  const words = raw.kind === 'frase' ? ['language', 'how', 'accent', 'voice'].filter((key) => typeof raw[key] === 'string').map((key) => [key, raw[key].slice(0, 160)]) : [];
  return { kind: raw.kind, text: text(raw.text, 400), ...Object.fromEntries(words), ...(Number.isFinite(raw.seconds) && { seconds: raw.seconds }), ...(raw.loop === true && { loop: true }) };
}

export function makePad(raw) {
  const name = text(raw.name, NAME_MAX) || 'Sin nombre';
  const duration = number(raw.duration, 0, 3600, 0);
  const start = number(raw.start, 0, Math.max(0, duration - 0.05), 0);
  const end = number(raw.end, start + 0.05, 3600, null);
  const seam = number(raw.seam, 0, 2, null);
  return {
    id: text(raw.id, 80), tab: text(raw.tab, 40) || null, kind: KINDS.includes(raw.kind) ? raw.kind : 'archivo', name,
    icon: isIcon(raw.icon) ? raw.icon : suggestIcon(name), color: COLORS.includes(raw.color) ? raw.color : colorFor(name),
    volume: number(raw.volume, 0, MAX_VOLUME, 1), loop: raw.loop === true, again: ['stop', 'restart'].includes(raw.again) ? raw.again : null,
    duration, start, end: end !== null && end < duration ? end : null, seam, gain: number(raw.gain, 0.01, 16, 1),
    file: typeof raw.file === 'string' && /^[\w./-]+$/.test(raw.file) ? raw.file : null,
    prompt: text(raw.prompt, 600) || null, made: cleanMade(raw.made), credit: makeCredit(raw.credit),
    job: typeof raw.job?.queue_id === 'string' && typeof raw.job?.model === 'string' ? { model: raw.job.model, queue_id: raw.job.queue_id } : null,
    created: number(raw.created, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

/** Cómo se reproduce: trozo que suena y qué pasa al volver a tocarlo. */
export function playback(pad) {
  const end = pad.end ?? pad.duration, length = Math.max(0, end - pad.start);
  return { start: pad.start, end, length, again: pad.again ?? (pad.loop || length > LONG ? 'stop' : 'restart') };
}

/** Trozo que se repite en un bucle y cuánto se funde el final con el principio, en segundos. */
export function loopRegion(pad, duration = pad.duration) {
  const EDGE = 0.06; // los MP3 llevan un poco de silencio en las puntas
  if (pad.seam !== null) return { start: pad.start, end: Math.min(pad.end ?? duration, duration), fade: pad.seam };
  const start = Math.max(pad.start, EDGE), end = Math.max(start + 0.05, Math.min(pad.end ?? duration, duration - EDGE));
  return { start, end, fade: Math.min(0.5, (end - start) / 5) };
}

/** Ganancia final: la que iguala el sonido por la que ha elegido el usuario (1 es la normal). */
export const padGain = (pad) => pad.gain * (pad.volume <= 1 ? pad.volume ** 2 : pad.volume);

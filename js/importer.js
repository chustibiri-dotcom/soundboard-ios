// Mete un sonido nuevo en la botonera: lo abre, le quita el silencio, iguala su volumen y lo guarda.
import { findBounds, loudness, normalGain } from './pcm.js';
import { decodeAudio } from './sounds.js';

const LONGEST = 600; // segundos

/** Lo que hay que saber de un sonido para que suene a la primera y al volumen de los demás. */
export function measure(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  if (loudness(channels, buffer.sampleRate) < -65) throw new Error('En este archivo no se oye nada.');
  return { duration: buffer.duration, ...findBounds(channels, buffer.sampleRate), gain: normalGain(channels, buffer.sampleRate) };
}

/** «risa_malvada-final.mp3» → «Risa malvada final» */
export function nameFromFile(file) {
  const name = file.replace(/\.[^.]*$/, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Mi sonido';
}

const randomId = () => globalThis.crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export function createImporter({ board, store, decode = decodeAudio, newId = randomId, onReady = () => {} }) {
  /** Abre un audio y comprueba que sirve. No guarda nada. */
  async function open(bytes) {
    let buffer;
    try { buffer = await decode(bytes.slice(0)); } catch { throw new Error('El dispositivo no puede abrir este archivo de sonido.'); }
    if (buffer.duration > LONGEST) throw new Error('Este sonido dura demasiado: el máximo son 10 minutos.');
    return { buffer, ...measure(buffer) };
  }

  /** Guarda un sonido y crea su botón. Primero el audio: así nunca queda un botón mudo. */
  async function add({ bytes, mime = 'audio/mpeg', opened, ...fields }, options) {
    const { buffer, ...measured } = opened ?? await open(bytes);
    const id = fields.id ?? newId();
    await store.putAudio(id, { bytes, mime });
    onReady(id, buffer);
    return board.add({ ...measured, ...fields, id, job: null }, options);
  }

  return { open, add };
}

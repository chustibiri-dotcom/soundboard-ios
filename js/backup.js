// Copia de los sonidos propios en un solo archivo, para pasarla de un dispositivo a otro.
// Formato: «BOTONERA» + versión (4 bytes) + tamaño del índice (4 bytes) + índice JSON + los audios seguidos.
// No incluye nunca las claves de Venice ni de Freesound.
import { makePad } from './pad.js';

const MAGIC = 'BOTONERA', VERSION = 1, HEAD = 16;

/** Trozos listos para new Blob(...). Solo entran los botones que ya tienen sonido. */
export function packBackup({ pads, audio, state }) {
  const ready = pads.filter((p) => audio.has(p.id));
  const index = new TextEncoder().encode(JSON.stringify({ pads: ready, state, audio: ready.map((p) => ({ mime: audio.get(p.id).mime, size: audio.get(p.id).bytes.byteLength })) }));
  const head = new DataView(new ArrayBuffer(HEAD));
  [...MAGIC].forEach((c, i) => head.setUint8(i, c.charCodeAt(0)));
  head.setUint32(8, VERSION, true); head.setUint32(12, index.byteLength, true);
  return [head.buffer, index, ...ready.map((p) => audio.get(p.id).bytes)];
}

export function readBackup(buffer) {
  const notOurs = () => new Error('Este archivo no es una copia de la Botonera.');
  if (buffer.byteLength < HEAD) throw notOurs();
  const head = new DataView(buffer);
  if ([...MAGIC].some((c, i) => head.getUint8(i) !== c.charCodeAt(0))) throw notOurs();
  if (head.getUint32(8, true) !== VERSION) throw new Error('Esta copia se hizo con otra versión de la Botonera.');
  let at = HEAD + head.getUint32(12, true), index;
  try { index = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(buffer, HEAD, at - HEAD))); } catch { throw new Error('La copia de la Botonera está incompleta.'); }
  const audio = new Map(), pads = [];
  index.pads.forEach((raw, i) => {
    const { size, mime } = index.audio[i];
    if (at + size > buffer.byteLength) throw new Error('La copia de la Botonera está incompleta.');
    const pad = makePad(raw);
    pads.push(pad); audio.set(pad.id, { bytes: buffer.slice(at, at + size), mime: String(mime) });
    at += size;
  });
  return { pads, audio, state: index.state };
}

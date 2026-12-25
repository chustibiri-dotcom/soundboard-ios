import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBounds, loudness, normalGain, sliceChannels, loopChannels, encodeWav, peaks } from '../js/pcm.js';

const SR = 48000;
const db = (x) => 10 ** (x / 20);
const sine = (hz, seconds, amp) => Float32Array.from({ length: Math.round(SR * seconds) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));
const silence = (seconds) => new Float32Array(Math.round(SR * seconds));
const join = (...parts) => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const near = (actual, expected, tolerance, what) => assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} no está cerca de ${expected}`);

test('findBounds descarta el silencio inicial y final dejando un margen mínimo', () => {
  const { start, end } = findBounds([join(silence(0.8), sine(440, 1, 0.5), silence(1.2))], SR);
  near(start, 0.8, 0.02, 'inicio'); assert.ok(start <= 0.8, 'no corta el ataque');
  near(end, 1.8, 0.12, 'final'); assert.ok(end >= 1.8, 'no corta la cola');
});

test('findBounds mira todos los canales', () => {
  const left = join(silence(1), sine(440, 1, 0.5));
  const right = join(silence(0.5), sine(440, 1.5, 0.5));
  near(findBounds([left, right], SR).start, 0.5, 0.02, 'inicio');
});

test('findBounds deja entero un audio en silencio', () => {
  assert.deepEqual(findBounds([silence(2)], SR), { start: 0, end: 2 });
});

test('findBounds es relativo al pico: una grabación floja no se recorta de más', () => {
  const quiet = join(silence(0.3), sine(440, 1, db(-46)), silence(0.3));
  near(findBounds([quiet], SR).start, 0.3, 0.02, 'inicio');
});

test('loudness sigue el estándar: 1 kHz a -20 dBFS en estéreo son -20 LUFS', () => {
  const s = sine(997, 2, db(-20));
  near(loudness([s, s], SR), -20, 0.1, 'LUFS');
});

test('loudness trata el mono como lo que se oye: sale por los dos altavoces', () => {
  const s = sine(997, 2, db(-20));
  near(loudness([s], SR), -20, 0.1, 'LUFS');
});

test('loudness pesa menos los graves que el oído casi no percibe', () => {
  assert.ok(loudness([sine(30, 2, 0.3)], SR) < loudness([sine(1000, 2, 0.3)], SR) - 3);
});

test('loudness mide el momento más fuerte, no la media con el silencio', () => {
  const s = sine(997, 1, db(-20));
  near(loudness([join(silence(4), s, silence(4))], SR), -20, 0.2, 'LUFS');
});

test('loudness de silencio es -Infinity', () => {
  assert.equal(loudness([silence(1)], SR), -Infinity);
});

test('normalGain lleva sonidos flojos y fuertes al mismo volumen', () => {
  for (const level of [-30, -20, -12]) {
    const s = sine(997, 1, db(level));
    const g = normalGain([s], SR, { target: -16 });
    near(loudness([s.map((x) => x * g)], SR), -16, 0.2, `desde ${level} dB`);
  }
});

test('normalGain no deja que los picos pasen del techo', () => {
  const s = sine(997, 1, db(-40)); s[100] = 0.9;
  assert.ok(normalGain([s], SR, { target: -16, ceilingDb: 0 }) * 0.9 <= 1.0001);
});

test('normalGain no amplifica sin límite una grabación casi muda', () => {
  assert.ok(normalGain([sine(997, 1, db(-80))], SR, { max: 8 }) <= 8);
  assert.equal(normalGain([silence(1)], SR), 1);
});

test('sliceChannels corta por segundos en todos los canales', () => {
  const ramp = Float32Array.from({ length: SR }, (_, i) => i);
  const [l, r] = sliceChannels([ramp, ramp], SR, 0.25, 0.5);
  assert.equal(l.length, SR / 4); assert.equal(l[0], SR / 4); assert.equal(r[r.length - 1], SR / 2 - 1);
});

test('loopChannels une el final con el principio sin salto', () => {
  const ramp = Float32Array.from({ length: SR * 2 }, (_, i) => i / SR);
  const [out] = loopChannels([ramp], SR, { fade: 0.25 });
  assert.equal(out.length, SR * 2 - SR * 0.25);
  near(out[0] - out[out.length - 1], 1 / SR, 1e-4, 'salto en la unión');
});

test('loopChannels respeta el recorte y no falla con sonidos muy cortos', () => {
  const s = sine(440, 1, 0.5);
  assert.ok(loopChannels([s], SR, { start: 0.2, end: 0.8, fade: 0.1 })[0].length === Math.round(SR * 0.5));
  const tiny = loopChannels([sine(440, 0.01, 0.5)], SR, { fade: 0.5 })[0];
  assert.ok(tiny.length > 0 && tiny.every(Number.isFinite));
});

test('encodeWav escribe una cabecera válida y no desborda los picos', () => {
  const wav = encodeWav([Float32Array.of(0, 1.7, -1.7), Float32Array.of(0, 0.5, -0.5)], SR);
  const v = new DataView(wav); const text = (o) => String.fromCharCode(...new Uint8Array(wav, o, 4));
  assert.equal(text(0), 'RIFF'); assert.equal(text(8), 'WAVE'); assert.equal(text(36), 'data');
  assert.equal(v.getUint16(22, true), 2); assert.equal(v.getUint32(24, true), SR); assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), 12); assert.equal(wav.byteLength, 56);
  assert.equal(v.getInt16(48, true), 32767); assert.equal(v.getInt16(52, true), -32768);
  near(v.getInt16(50, true), 16383, 1, 'canal derecho');
});

test('peaks resume la onda con el máximo de cada tramo', () => {
  const p = peaks([join(silence(0.5), sine(440, 0.5, 0.5))], 10);
  assert.equal(p.length, 10); assert.equal(p[0], 0); near(p[9], 0.5, 0.01, 'pico');
});

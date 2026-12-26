import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePad, loopRegion, padGain } from '../js/pad.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('un bucle normal recorta los bordes y funde medio segundo', () => {
  const r = loopRegion(makePad({ id: 'a', name: 'Lluvia', loop: true, duration: 18 }));
  near(r.start, 0.06); near(r.end, 17.94); near(r.fade, 0.5);
});

test('un bucle corto funde menos, para no comerse el sonido', () => {
  const r = loopRegion(makePad({ id: 'a', name: 'x', loop: true, duration: 1.12 }));
  near(r.fade, 0.2); assert.ok(r.end - r.start > 0.9);
});

test('un bucle con ritmo respeta sus puntos exactos', () => {
  const r = loopRegion(makePad({ id: 'a', name: 'Tictac', loop: true, duration: 4.33, start: 0.77, end: 3.677, seam: 0.02 }));
  near(r.start, 0.77); near(r.end, 3.677); near(r.fade, 0.02);
});

test('si se recorta a mano un bucle con ritmo, se usa el recorte', () => {
  const r = loopRegion(makePad({ id: 'a', name: 'x', loop: true, duration: 10, start: 2, end: 6 }));
  near(r.start, 2); near(r.end, 6);
});

test('el volumen del botón: el centro es el normal y el tope es el doble', () => {
  near(padGain(makePad({ id: 'a', name: 'x', volume: 1, gain: 0.5 })), 0.5);
  near(padGain(makePad({ id: 'a', name: 'x', volume: 2, gain: 1 })), 2);
  near(padGain(makePad({ id: 'a', name: 'x', volume: 0.5, gain: 1 })), 0.25);
  near(padGain(makePad({ id: 'a', name: 'x', volume: 0, gain: 1 })), 0);
});

test('seam solo admite valores razonables', () => {
  assert.equal(makePad({ id: 'a', name: 'x' }).seam, null);
  assert.equal(makePad({ id: 'a', name: 'x', seam: 99 }).seam, 2);
  assert.equal(makePad({ id: 'a', name: 'x', seam: 'nada' }).seam, null);
});

test('un botón recuerda con qué se pidió a la IA, y de eso solo entra lo que se entiende', () => {
  const made = (raw) => makePad({ id: 'a', name: 'x', made: raw }).made;
  assert.deepEqual(made({ kind: 'frase', text: ' Hola ', language: 'en', how: 'Gritando', accent: 'londres', voice: 'Kore', clave: 'x' }), { kind: 'frase', text: 'Hola', language: 'en', how: 'Gritando', accent: 'londres', voice: 'Kore' });
  assert.deepEqual(made({ kind: 'sonido', text: 'lluvia', seconds: 12, loop: true }), { kind: 'sonido', text: 'lluvia', seconds: 12, loop: true });
  assert.deepEqual(made({ kind: 'sonido', text: 'lluvia', seconds: '12', loop: 'sí', how: 4 }), { kind: 'sonido', text: 'lluvia' });
  for (const bad of [undefined, null, 'x', {}, { kind: 'otro', text: 'x' }, { kind: 'frase', text: '  ' }]) assert.equal(made(bad), null);
  assert.equal(made({ kind: 'sonido', text: 'x'.repeat(900) }).text.length, 400);
});

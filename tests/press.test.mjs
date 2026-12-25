import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPresses } from '../js/press.js';

function setup({ instant = true, scrolls = false } = {}) {
  const log = [];
  const p = createPresses({ instant: () => instant, scrolls: () => scrolls, unlock: () => log.push('unlock'), launch: (id) => log.push(id) });
  return { p, log };
}
const at = (x = 50, y = 50, pointerId = 1) => ({ x, y, pointerId });

test('con el sonido despierto suena al apoyar el dedo, una sola vez', () => {
  const { p, log } = setup();
  p.down('perro', at()); assert.deepEqual(log, ['perro']);
  p.up('perro', at()); p.click('perro');
  assert.deepEqual(log, ['perro']);
});

test('con el sonido dormido espera a soltar: iOS solo deja despertarlo ahí', () => {
  const { p, log } = setup({ instant: false });
  p.down('perro', at()); assert.deepEqual(log, []);
  p.up('perro', at(53, 52)); assert.deepEqual(log, ['unlock', 'perro']);
  p.click('perro'); assert.deepEqual(log, ['unlock', 'perro']);
});

test('si la pantalla se desplaza, suena al soltar y nunca al deslizar', () => {
  const { p, log } = setup({ scrolls: true });
  p.down('perro', at()); p.up('perro', at(50, 80)); assert.deepEqual(log, []);
  p.down('gato', at()); p.cancel(at()); p.up('gato', at()); assert.deepEqual(log, []);
  p.down('gallo', at()); p.up('gallo', at(51, 50)); assert.deepEqual(log, ['unlock', 'gallo']);
});

test('soltar en otro botón no lanza nada', () => {
  const { p, log } = setup({ instant: false });
  p.down('perro', at()); p.up('gato', at(54, 50)); assert.deepEqual(log, []);
});

test('varios dedos a la vez lanzan cada uno el suyo', () => {
  const { p, log } = setup({ instant: false });
  p.down('perro', at(10, 10, 1)); p.down('gato', at(90, 10, 2));
  p.up('gato', at(90, 10, 2)); p.up('perro', at(10, 10, 1));
  assert.deepEqual(log.filter((x) => x !== 'unlock'), ['gato', 'perro']);
});

test('teclado y VoiceOver llegan como clic sin dedo', () => {
  const { p, log } = setup({ instant: false });
  p.click('perro'); assert.deepEqual(log, ['unlock', 'perro']);
});

test('un clic que llega mucho después de soltar es otro toque, no el eco del dedo', () => {
  let now = 0;
  const log = [], p = createPresses({ instant: () => true, scrolls: () => false, unlock: () => {}, launch: (id) => log.push(id), clock: () => now });
  p.down('perro', at()); now = 3000; p.up('perro', at()); p.click('perro'); assert.deepEqual(log, ['perro']);
  now = 5000; p.click('perro'); assert.deepEqual(log, ['perro', 'perro']);
});

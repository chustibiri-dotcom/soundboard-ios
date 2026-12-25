import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, isPhone } from '../js/layout.js';

const iphone = { width: 362, height: 520, phone: true }, ipadTall = { width: 792, height: 880, phone: false }, ipadWide = { width: 1152, height: 540, phone: false };

test('en el iPhone los favoritos caben enteros en tres columnas', () => {
  const a = arrange({ count: 12, ...iphone });
  assert.equal(a.columns, 3); assert.equal(a.fits, true); assert.ok(a.height * 4 + 12 * 3 <= 520);
});

test('en el iPhone más pequeño también', () => {
  const a = arrange({ count: 12, width: 347, height: 392, phone: true }); assert.equal(a.columns, 3); assert.equal(a.fits, true);
});

test('en el iPad los favoritos llenan la pantalla, de pie y tumbado', () => {
  const tall = arrange({ count: 12, ...ipadTall }), wide = arrange({ count: 12, ...ipadWide });
  assert.equal(tall.columns, 3); assert.equal(wide.columns, 4);
  for (const [a, h] of [[tall, 880], [wide, 540]]) { const rows = 12 / a.columns; assert.ok(a.height * rows + 16 * (rows - 1) > h * 0.95); }
});

test('si no caben, se asoma media fila para invitar a desplazar', () => {
  const a = arrange({ count: 40, ...iphone }); assert.equal(a.fits, false); assert.equal(a.columns, 3);
  const visible = (520 + 12) / (a.height + 12); assert.ok(visible % 1 > 0.25 && visible % 1 < 0.45);
});

test('un solo botón no ocupa toda la pantalla', () => {
  for (const screen of [iphone, ipadTall, ipadWide]) { const a = arrange({ count: 1, ...screen }); assert.ok(a.columns >= 3); assert.ok(a.height <= 330); }
});

test('el tamaño elegido cambia las columnas', () => {
  const columns = (size, screen) => arrange({ count: 30, size, ...screen }).columns;
  assert.deepEqual(['s', 'm', 'l'].map((s) => columns(s, iphone)), [4, 3, 2]);
  assert.ok(columns('s', ipadTall) > columns('m', ipadTall) && columns('m', ipadTall) > columns('l', ipadTall));
});

test('con el iPhone tumbado caben dos filas', () => {
  const a = arrange({ count: 12, width: 730, height: 226, phone: true }); assert.equal(a.fits, true); assert.equal(Math.ceil(12 / a.columns), 2);
});

test('un iPad tumbado en Safari sigue siendo un iPad, y un iPhone tumbado, un iPhone', () => {
  for (const [width, height] of [[390, 664], [320, 460], [844, 340], [956, 400], [507, 1000]]) assert.equal(isPhone(width, height), true, `${width}×${height}`);
  for (const [width, height] of [[744, 1040], [1133, 630], [1080, 690], [1180, 746], [1200, 609]]) assert.equal(isPhone(width, height), false, `${width}×${height}`);
});

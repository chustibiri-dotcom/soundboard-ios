import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ICONS, suggestIcon } from '../js/icons.js';

test('todos los iconos de la lista existen en el dibujo, y no sobra ninguno', () => {
  const drawn = [...readFileSync(new URL('../iconos/sprite.svg', import.meta.url), 'utf8').matchAll(/<symbol id="i-([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(ICONS.map((i) => i.id).sort(), drawn);
  assert.equal(new Set(ICONS.map((i) => i.id)).size, ICONS.length, 'sin repetidos');
  assert.ok(ICONS.every((i) => i.label), 'todos tienen nombre en español');
});

test('elige el icono por el nombre en español', () => {
  const cases = {
    'Perro ladrando': 'dog-face', 'una puerta vieja chirriando': 'door', 'aplausos': 'clapping-hands', 'trueno épico': 'high-voltage',
    'silbato del árbitro': 'whistle', 'gong chino': 'gong', 'boing': 'spring', 'redoble de tambor': 'drum', 'respuesta correcta': 'check-mark',
    'respuesta incorrecta': 'cross-mark', 'lluvia': 'cloud-with-rain', 'bebé llorando': 'baby', 'caja registradora': 'money-bag', 'explosión': 'collision',
  };
  for (const [name, icon] of Object.entries(cases)) assert.equal(suggestIcon(name), icon, name);
});

test('lo concreto gana a lo genérico', () => {
  assert.equal(suggestIcon('gente riendo'), 'face-with-tears-of-joy');
  assert.equal(suggestIcon('gota de agua'), 'droplet');
  assert.equal(suggestIcon('campana de iglesia'), 'church');
  assert.equal(suggestIcon('bocina de aire'), 'megaphone');
  assert.equal(suggestIcon('claxon de coche'), 'automobile');
});

test('entiende también nombres en inglés, como los de los bancos', () => {
  assert.equal(suggestIcon('Door creak 03'), 'door');
  assert.equal(suggestIcon('Cat meow'), 'cat-face');
  assert.equal(suggestIcon('horses galloping'), 'horse-face');
});

test('si no reconoce nada usa el altavoz', () => {
  assert.equal(suggestIcon('xyz 123'), 'speaker-high-volume');
  assert.equal(suggestIcon(''), 'speaker-high-volume');
});

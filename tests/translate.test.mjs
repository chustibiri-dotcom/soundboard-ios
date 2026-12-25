import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toEnglish, normalize } from '../js/translate.js';

const en = (s) => toEnglish(s).text;

test('traduce palabras sueltas, sin importar mayúsculas ni acentos', () => {
  assert.equal(en('aplausos'), 'applause');
  assert.equal(en('TRUENO'), 'thunder');
  assert.equal(en('león'), 'lion');
  assert.equal(en('leon'), 'lion');
});

test('entiende plurales regulares e irregulares', () => {
  assert.equal(en('vacas'), 'cow');
  assert.equal(en('leones'), 'lion');
  assert.equal(en('voces'), 'voice');
  assert.equal(en('peces'), 'fish');
});

test('quita artículos, preposiciones y la palabra «sonido»', () => {
  assert.equal(en('sonido de la lluvia'), 'rain');
  assert.equal(en('una puerta que chirría'), 'door creak');
  assert.equal(en('efecto de sonido de una explosión'), 'explosion');
});

test('reconoce expresiones de varias palabras antes que palabras sueltas', () => {
  assert.equal(en('redoble de tambor'), 'drum roll');
  assert.equal(en('caja registradora'), 'cash register');
  assert.equal(en('respuesta correcta'), 'correct');
  assert.equal(en('cuenta atrás'), 'countdown');
});

test('entiende verbos conjugados habituales', () => {
  assert.equal(en('perro ladrando'), 'dog bark');
  assert.equal(en('gente riéndose'), 'people laugh');
  assert.equal(en('bebé que llora'), 'baby cry');
});

test('no repite una palabra que ya ha salido', () => {
  assert.equal(en('ladrido de perro'), 'dog bark');
  assert.equal(en('risas de gente riendo'), 'laugh people');
});

test('lo que no conoce lo deja tal cual y lo señala', () => {
  assert.deepEqual(toEnglish('theremin espacial'), { text: 'theremin space', unknown: ['theremin'] });
});

test('acepta búsquedas escritas ya en inglés', () => {
  assert.deepEqual(toEnglish('dog bark'), { text: 'dog bark', unknown: [] });
});

test('si solo quedan palabras vacías, no devuelve una búsqueda vacía', () => {
  assert.equal(en('ruido'), 'noise');
  assert.equal(en('sonido'), 'sound');
  assert.deepEqual(toEnglish('   '), { text: '', unknown: [] });
});

test('conoce lo que más se busca en una botonera', () => {
  const words = 'aplausos abucheo risas grito silencio tambor platillos trompeta campana timbre bocina sirena claxon tren coche moto avión helicóptero cohete lluvia tormenta viento mar olas río fuego grillos pájaros perro gato gallo gallina vaca cerdo oveja caballo burro león tigre elefante mono lobo búho rana serpiente abeja mosca pato delfín dinosaurio puerta cristal reloj despertador teléfono teclado cámara pasos ronquido estornudo tos beso bostezo pedo eructo fantasma bruja monstruo dragón robot láser magia hechizo espada pistola disparo explosión fuegos artificiales moneda premio gol silbato pelota navidad cumpleaños cascabeles agua gota burbujas';
  const missing = words.split(' ').filter((w) => toEnglish(w).unknown.length);
  assert.deepEqual(missing, []);
});

test('normalize quita acentos y signos pero respeta números', () => {
  assert.equal(normalize('¡Tachán! 3, 2, 1…'), 'tachan 3 2 1');
});

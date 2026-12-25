import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { COLORS, NAME_MAX } from '../js/pad.js';
import { isIcon } from '../js/icons.js';
import { createBoard, FAVORITES } from '../js/board.js';
import { searchLibrary } from '../js/banks.js';
import { toEnglish } from '../js/translate.js';

const root = new URL('../', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const catalog = json('catalogo.json'), library = json('biblioteca/indice.json');

test('cada botón de serie está completo y su sonido existe', () => {
  const ids = catalog.pads.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'sin repetidos');
  assert.ok(ids.length >= 90, `hay ${ids.length}`);
  for (const p of catalog.pads) {
    assert.ok(p.name && p.name.length <= NAME_MAX, `nombre de ${p.id}`);
    assert.ok(isIcon(p.icon), `icono de ${p.id}: ${p.icon}`);
    assert.ok(COLORS.includes(p.color), `color de ${p.id}: ${p.color}`);
    assert.ok(catalog.tabs.some((t) => t.id === p.tab), `pestaña de ${p.id}`);
    assert.ok(existsSync(new URL(p.file, root)), `falta ${p.file}`);
    assert.ok(p.duration > 0.1 && p.duration < 40, `duración de ${p.id}`);
    assert.match(p.credit.license.url, /^https:\/\/creativecommons\.org\//, `licencia de ${p.id}`);
  }
});

test('no sobra ningún sonido ni pesa demasiado para guardarlo sin conexión', () => {
  const files = readdirSync(new URL('sonidos/', root));
  assert.deepEqual(files.map((f) => `sonidos/${f}`).sort(), catalog.pads.map((p) => p.file).sort());
  assert.ok(files.reduce((n, f) => n + statSync(new URL(`sonidos/${f}`, root)).size, 0) < 12e6);
});

test('los favoritos de fábrica son 12 y se ven todos', () => {
  const board = createBoard({ catalog, store: {}, state: null });
  assert.equal(catalog.favorites.length, 12);
  assert.equal(board.pads(FAVORITES).length, 12);
});

test('los bucles con ritmo vuelven justo en su sitio', () => {
  for (const id of ['tictac', 'latido']) {
    const p = catalog.pads.find((x) => x.id === id);
    assert.ok(p.loop && p.seam > 0 && p.seam <= 0.05, id);
    assert.ok(p.end + 0.06 < p.duration, 'deja margen por si el MP3 empieza un poco tarde');
  }
});

test('la biblioteca encuentra lo más pedido, en español, y todo existe', () => {
  for (const sound of library.sounds) {
    assert.equal(sound.length, 7); assert.ok(library.sources[sound[2]], sound[0]);
    assert.ok(existsSync(new URL(library.sources[sound[2]].base + sound[3], root)), sound[3]);
  }
  const first = (q) => searchLibrary(q, toEnglish(q).text, library).sounds[0]?.title ?? 'NADA';
  const cases = { perro: /Perro/, 'gato maullando': /Gat/, aplausos: /Aplausos/, trueno: /Trueno/, 'puerta que chirría': /chirría/, silbato: /[Ss]ilbato/, gong: /Gong/, risa: /Risa/, lluvia: /Lluvia/, 'cristal roto': /Cristal/, monedas: /[Mm]oneda/, dragón: /Dragón/, látigo: /Látigo/, 'redoble de tambor': /[Rr]edoble/, fantasma: /[Ff]antasma/ };
  for (const [q, title] of Object.entries(cases)) assert.match(first(q), title, q);
});

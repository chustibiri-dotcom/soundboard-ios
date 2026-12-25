import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { shellFiles, version } from '../herramientas/preparar.mjs';

const root = new URL('../', import.meta.url);
const sw = await readFile(new URL('sw.js', root), 'utf8');

test('sw.js está al día: si falla, ejecuta «npm run preparar» antes de publicar', async () => {
  assert.equal(/const VERSION = '([^']*)'/.exec(sw)?.[1], await version());
  assert.deepEqual(JSON.parse(/const SHELL = (\[[\s\S]*?\]);/.exec(sw)[1]), await shellFiles());
});

test('la app guarda todo lo que necesita para arrancar sin conexión', async () => {
  const files = await shellFiles();
  for (const needed of ['./', 'css/app.css', 'js/app.js', 'js/ui/grid.js', 'catalogo.json', 'biblioteca/indice.json', 'iconos/sprite.svg', 'vendor/sortable.js', 'fuentes/sofia-700.woff2', 'manifest.webmanifest']) assert.ok(files.includes(needed), needed);
  assert.ok(!files.some((f) => /\.mp3$|test|herramientas|docs/.test(f)));
});

test('la política de seguridad solo deja conectar con los servicios que usa la app', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8'), connect = /connect-src ([^;]*)/.exec(html)[1];
  const code = (await Promise.all((await readdir(new URL('js/', root), { recursive: true })).filter((f) => f.endsWith('.js')).map((f) => readFile(new URL(`js/${f}`, root), 'utf8')))).join('\n');
  for (const host of ['https://api.venice.ai', 'https://freesound.org', 'https://api.openverse.org', 'https://commons.wikimedia.org']) { assert.ok(connect.includes(host), host); assert.ok(code.includes(host), host); }
  assert.ok(!/connect-src[^;]*(\*|http:)/.test(html) && !/unsafe-(inline|eval)/.test(html));
});

test('ninguna clave ni dato personal en los archivos que se publican', async () => {
  for (const f of (await shellFiles()).filter((x) => x !== './' && !x.startsWith('vendor/'))) if (/\.(js|css|json|html|webmanifest)$/.test(f)) {
    const text = await readFile(new URL(f, root), 'utf8');
    assert.ok(!/VENICE_API_KEY|Bearer [A-Za-z0-9_-]{20,}|[\w.]+@(gmail|hotmail|outlook)\./.test(text), f);
  }
});

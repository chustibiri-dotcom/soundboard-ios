// Prueba la app entera en un navegador, con pantalla de iPhone y de iPad: npm run e2e
// Los servicios de fuera (Venice, Freesound, Wikimedia) están simulados: no gasta saldo ni búsquedas.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { serve } from '../herramientas/servir.mjs';
import { encodeWav } from '../js/pcm.js';

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--')).join(' ').toLowerCase();
const [part, parts] = (process.argv.find((a) => a.startsWith('--parte='))?.slice(8) ?? '1/1').split('/').map(Number); // para repartirlas entre varios procesos
const server = await serve(0), URL_APP = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const IPHONE = { viewport: { width: 390, height: 763 }, hasTouch: true, isMobile: true }, IPAD = { viewport: { width: 820, height: 1160 }, hasTouch: true, isMobile: true };
const wolf = await readFile(new URL('../sonidos/perro.mp3', import.meta.url));
const read = async (file) => JSON.parse(await readFile(new URL(file, import.meta.url))), MODELS = await read('./modelos-venice.json'), VOICES = await read('./voces-venice.json'); // lo que contesta Venice de verdad
const TEXT = { data: [{ id: 'texto', model_spec: { capabilities: { supportsResponseSchema: true }, pricing: { input: { usd: 0.1 }, output: { usd: 0.1 } } } }] };
const OVNI = { prompt: 'An alien spaceship landing on grass, low hum', name: 'Ovni', icon: 'flying-saucer', seconds: 4, loop: false }, ACTOR = { say: 'Next, please!', how: 'Tired old pirate.', tag: 'pirate', accent: false };
const tone = (seconds, hz = 660) => Buffer.from(encodeWav([Float32Array.from({ length: seconds * 48000 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / 48000))], 48000));

const tests = [];
const test = (name, options, run, extra = {}) => tests.push({ name, options, run, extra });
const ready = (page) => page.waitForSelector('html[data-ready]');
const level = (page) => page.evaluate(() => parseFloat(document.querySelector('#vu').style.getPropertyValue('--level')) || 0);
const loud = (page) => page.waitForFunction(() => parseFloat(document.querySelector('#vu').style.getPropertyValue('--level')) > 20, null, { timeout: 4000 });
const quiet = (page) => page.waitForFunction(() => !document.querySelector('.grid .pad.on') && !(parseFloat(document.querySelector('#vu').style.getPropertyValue('--level')) > 0), null, { timeout: 6000 });
const on = (page) => page.$$eval('.grid .pad.on', (els) => els.map((e) => e.dataset.id));
const names = (page) => page.$$eval('.grid .pad b', (els) => els.map((e) => e.textContent));
/** Espera a que se cumpla algo que hay que preguntar de forma asíncrona. */
async function until(ask, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end;) { if (await ask()) return; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(`No ha llegado a cumplirse: ${ask}`);
}
const firstName = (page, name) => page.waitForFunction((n) => document.querySelector('.grid .pad b')?.textContent === n, name);
const toastText = (page) => page.waitForSelector('.toast').then((t) => t.textContent());

/** Pone el dedo y lo levanta, con pausa entre medias. */
async function finger(page, selector, { hold = 60, move = 0 } = {}) {
  const box = await page.locator(selector).boundingBox(), cdp = await page.context().newCDPSession(page);
  const at = (dy) => [{ x: box.x + box.width / 2, y: box.y + box.height / 2 + dy }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  const down = await on(page);
  if (move) for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at((move * i) / 8) }); await page.waitForTimeout(16); }
  await page.waitForTimeout(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  return down;
}

async function services(page, { venice = {}, log = [] } = {}) {
  let asked = 0, spoken = 0; log.asked = [];
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  const audio = (route) => route.fulfill({ contentType: 'audio/mpeg', headers: { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes' }, body: wolf });
  await page.route('https://cdn.freesound.org/**', (r) => (r.request().url().includes('sin-permiso') ? r.abort('failed') : audio(r)));
  await page.route('https://upload.wikimedia.org/**', audio);
  await page.route('https://freesound.org/apiv2/search/**', (r) => {
    const u = new globalThis.URL(r.request().url()); log.push(`freesound ${u.searchParams.get('query')} ${u.searchParams.get('token')}`);
    if (u.searchParams.get('token') === 'mala') return json(r, { detail: 'Invalid token.' }, 401);
    const make = (id, extra = '') => ({ id, name: `Wolf_howl ${id}.wav`, duration: 3.2, username: 'ana', license: 'https://creativecommons.org/licenses/by/4.0/', url: `https://freesound.org/people/ana/sounds/${id}/`, previews: { 'preview-hq-mp3': `https://cdn.freesound.org/previews/${id}${extra}.mp3` } });
    return json(r, { count: 2, next: null, results: [make(101), make(102, '-sin-permiso')] });
  });
  await page.route('https://api.openverse.org/**', (r) => { log.push('openverse'); return json(r, { page_count: 1, results: [] }); });
  await page.route('https://commons.wikimedia.org/**', (r) => { log.push('wikimedia'); return json(r, { query: { pages: [{ pageid: 7, index: 1, title: 'File:Wolf.ogg', videoinfo: [{ url: 'https://upload.wikimedia.org/wolf.ogg', mime: 'application/ogg', duration: 4, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Wolf.ogg', extmetadata: { Artist: { value: '<b onclick="alert(1)">Eva</b>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0/' } }, derivatives: [{ type: 'audio/mpeg', src: 'https://upload.wikimedia.org/wolf.mp3' }] }] }] } }); });
  await page.route('https://api.venice.ai/**', async (r) => {
    const path = new globalThis.URL(r.request().url()).pathname.replace('/api/v1', ''), body = r.request().postDataJSON?.() ?? null;
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
    log.push(`${path}${body?.queue_id ? ` ${body.queue_id}` : ''}`); log.asked.push({ path, body });
    const key = r.request().headers().authorization;
    if (venice[path]) return venice[path](r, json, audio, body);
    if (path === '/models') { const url = r.request().url(); return json(r, /music/.test(url) ? MODELS : /tts/.test(url) ? VOICES : TEXT); }
    if (path === '/audio/quote') return json(r, { quote: 0.0115 });
    if (key !== 'Bearer buena') return json(r, { error: 'Authentication failed' }, 401);
    if (path === '/api_keys/rate_limits') return json(r, { data: { balances: { USD: 12.5, DIEM: 0 } } });
    if (path === '/chat/completions') return json(r, { choices: [{ message: { content: JSON.stringify(/voice actor/.test(body.messages[0].content) ? ACTOR : OVNI) } }] });
    if (path === '/audio/speech') { await until(() => !venice.wait?.(), 20000); return r.fulfill({ contentType: 'audio/wav', headers: { 'Access-Control-Allow-Origin': '*' }, body: tone(1.5, 300 + 120 * spoken++) }); }
    if (path === '/audio/queue') return json(r, { queue_id: `cola-${++asked}`, status: 'QUEUED' });
    if (path === '/audio/retrieve') return (venice.wait?.() ? json(r, { status: 'PROCESSING', average_execution_time: 5000, execution_duration: 1000 }) : audio(r));
    if (path === '/audio/complete') return json(r, { success: true });
    return json(r, {}, 404);
  });
  return log;
}
const withKeys = (page, keys) => page.addInitScript((k) => { for (const [name, value] of Object.entries(k)) if (localStorage.getItem(`botonera.${name}`) === null) localStorage.setItem(`botonera.${name}`, JSON.stringify(value)); }, keys);

test('tocar un botón suena de verdad y «Parar todo» lo calla', IPHONE, async (page) => {
  assert.deepEqual((await names(page)).slice(0, 3), ['Aplauso', 'Risas', 'Redoble']);
  const first = await finger(page, '[data-id=aplauso]');
  assert.deepEqual(first, [], 'el primer toque suena al soltar: antes iOS no deja');
  await loud(page); assert.deepEqual(await on(page), ['aplauso']); assert.equal(await page.textContent('#now'), 'Aplauso');
  await page.waitForTimeout(1200);
  const second = await finger(page, '[data-id=triste]');
  assert.deepEqual(second.sort(), ['aplauso', 'triste'], 'a partir de ahí, al apoyar el dedo');
  await page.tap('#stop'); await quiet(page); assert.equal(await page.textContent('#now'), 'Botonera');
});

test('los cortos vuelven a empezar, los bucles se paran y los largos también', IPHONE, async (page) => {
  await page.tap('[data-id=aplauso]'); await loud(page); await page.waitForTimeout(900); await page.tap('[data-id=aplauso]'); await page.waitForTimeout(150);
  assert.deepEqual(await on(page), ['aplauso']); assert.equal(await page.textContent('[data-id=aplauso] .time'), '5');
  await page.tap('[data-tab=naturaleza]'); await page.tap('[data-id=lluvia]'); await page.waitForTimeout(400); assert.deepEqual(await on(page), ['lluvia']);
  await page.tap('[data-id=lluvia]'); await page.waitForTimeout(150); assert.deepEqual(await on(page), []);
});

test('deslizar la lista no lanza nada', IPHONE, async (page) => {
  await page.tap('[data-id=timbre]'); await page.tap('[data-tab=magia]'); await page.waitForTimeout(300); await page.tap('#stop');
  const before = await page.evaluate(() => document.querySelector('#board').scrollTop);
  await finger(page, '[data-id=explosion]', { move: -150 }); await page.waitForTimeout(300);
  assert.deepEqual(await on(page), []); assert.ok(await page.evaluate(() => document.querySelector('#board').scrollTop) > before + 40);
});

test('mantener «Parar todo» apaga poco a poco', IPHONE, async (page) => {
  await page.tap('[data-tab=naturaleza]'); await page.tap('[data-id=mar]'); await loud(page); await page.waitForTimeout(800);
  await finger(page, '#stop', { hold: 700 }); assert.deepEqual(await on(page), []);
  assert.ok(await level(page) > 0, 'todavía se oye algo'); await page.waitForTimeout(3300); assert.equal(await level(page), 0);
});

test('los bucles no tienen corte ni se van de ritmo', IPHONE, async (page) => {
  const report = await page.evaluate(async () => {
    const [{ loopChannels }, { loopRegion, makePad }, { decodeAudio }] = await Promise.all(['pcm', 'pad', 'sounds'].map((m) => import(`./js/${m}.js`)));
    const { pads } = await (await fetch('catalogo.json')).json();
    return Promise.all(pads.filter((p) => p.loop).map(async (raw) => {
      const pad = makePad(raw), buffer = await decodeAudio(await (await fetch(pad.file)).arrayBuffer());
      const [x] = loopChannels([buffer.getChannelData(0)], buffer.sampleRate, loopRegion(pad, buffer.duration)), n = x.length, sr = buffer.sampleRate;
      const rms = (from, size) => { let e = 0; for (let i = 0; i < size; i++) e += x[(from + i + n) % n] ** 2; return Math.sqrt(e / size); };
      const w = Math.round(sr * 0.1), all = Array.from({ length: Math.floor(n / w) }, (_, i) => rms(i * w, w)).sort((a, b) => a - b);
      let step = 0; for (let i = 1; i < n; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
      let beat = null;
      if (pad.seam !== null) { // distancia entre golpes, también a través de la costura
        const hits = []; const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        for (let i = 0; i < n * 2; i++) if (Math.abs(x[i % n]) > top * 0.45 && (!hits.length || i - hits.at(-1) > sr * 0.3)) hits.push(i);
        const gaps = hits.slice(1).map((h, i) => (h - hits[i]) / sr); beat = { min: Math.min(...gaps), max: Math.max(...gaps) };
      }
      return { id: pad.id, seam: rms(-w / 2, w) / all[all.length >> 1], jump: Math.abs(x[0] - x[n - 1]) / step, beat };
    }));
  });
  assert.ok(report.length >= 10);
  for (const r of report) {
    assert.ok(r.jump <= 1, `${r.id}: chasquido (${r.jump.toFixed(2)})`);
    if (r.beat) assert.ok(r.beat.max - r.beat.min < 0.06, `${r.id}: se va de ritmo ${JSON.stringify(r.beat)}`);
    else assert.ok(r.seam > 0.3 && r.seam < 4, `${r.id}: la costura se nota (${r.seam.toFixed(2)})`);
  }
});

test('buscar sin conexión con los bancos, escuchar, añadir y que siga ahí al volver', IPHONE, async (page) => {
  await page.tap('#add'); await page.fill('#search', 'lobo'); await page.keyboard.press('Enter');
  await page.waitForSelector('[data-bank=biblioteca] .sound, .notice:not([hidden])');
  await page.fill('#search', 'puerta'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-bank=biblioteca] .sound');
  assert.match(await page.textContent('[data-bank=propios]'), /Toc, toc/);
  const row = page.locator('[data-bank=biblioteca] .sound').first();
  await row.locator('.try').tap(); await page.waitForSelector('.try.on'); await row.locator('.try').tap(); assert.equal(await page.locator('.try.on').count(), 0);
  await row.locator('.take').tap(); await page.waitForSelector('.take.taken'); assert.match(await toastText(page), /«Puerta que chirría» está en Mis sonidos/);
  await page.tap('.close'); assert.deepEqual(await names(page), ['Puerta que chirría']);
  await page.reload(); await ready(page); await page.tap('[data-tab=mios]'); await page.tap('.grid .pad'); await loud(page);
}, { services: false });

test('buscar en Freesound con clave y en Wikimedia, con autor y licencia', IPHONE, async (page, { log }) => {
  await page.tap('#add'); await page.fill('#search', 'lobo'); await page.keyboard.press('Enter');
  await page.waitForSelector('[data-bank=freesound] .sound'); await page.waitForSelector('[data-bank=wikimedia] .sound');
  assert.ok(log.includes('freesound wolf howl mi-clave'));
  assert.match(await page.textContent('[data-bank=freesound] .sound small'), /3,2 s · ana · CC BY/);
  assert.match(await page.textContent('[data-bank=wikimedia] .sound small'), /Eva · CC BY-SA/); assert.equal(await page.locator('.sound b[onclick]').count(), 0);
  await page.locator('[data-bank=freesound] .take').first().tap(); await page.waitForSelector('.take.taken');
  await page.locator('[data-bank=wikimedia] .take').first().tap(); await page.waitForFunction(() => document.querySelectorAll('.take.taken').length === 2);
  await page.locator('[data-bank=freesound] .take').nth(1).tap(); await page.waitForFunction(() => /No he podido descargar/.test(document.querySelector('#toasts').textContent));
  await page.tap('.close'); assert.deepEqual(await names(page), ['Lobo', 'Lobo 2']);
  await page.tap('#edit'); await page.tap('.grid .pad'); assert.match(await page.textContent('dialog'), /«Wolf howl 101», de ana \(CC BY\)/);
}, { keys: { freesound: 'mi-clave' } });

test('sin clave de Freesound solo se gasta una búsqueda gratuita si se pide', IPHONE, async (page, { log }) => {
  await page.tap('#add'); await page.fill('#search', 'lobo'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-bank=wikimedia] .sound');
  assert.ok(!log.includes('openverse')); await page.tap('[data-bank=openverse] .chip >> nth=0'); await page.waitForTimeout(300); assert.ok(log.includes('openverse'));
});

/** Abre «Con IA», en un sonido o en una frase, y espera a la lista de modelos. */
async function openAi(page, kind = 'sonido') { await page.tap('#add'); await page.tap('[data-value=crear]'); await page.tap(`dialog [data-value=${kind}]`); await page.waitForFunction(() => document.querySelectorAll('dialog .models .field button').length > 2); }
const chip = (page, group, name) => page.locator(`dialog [aria-label="${group}"] button`, { hasText: name }).first().tap();
/** Las versiones que hay, con un asterisco en la marcada. */
const versions = (page) => page.$$eval('dialog [aria-label=Versiones] button', (els) => els.map((e) => e.textContent + (e.getAttribute('aria-pressed') === 'true' ? '*' : '')));
const create = async (page, n) => { await page.tap('dialog .go'); await page.waitForFunction((count) => document.querySelectorAll('dialog [aria-label=Versiones] button').length === count + 1, n); };
const spoken = (log) => log.asked.filter((a) => a.path === '/audio/speech').map((a) => a.body), queued = (log) => log.asked.filter((a) => a.path === '/audio/queue').map((a) => a.body);

test('crear con Venice: poner la clave, describir, y el botón suena', IPHONE, async (page, { log }) => {
  await page.tap('[data-tab=mios]'); await page.tap('.empty .key >> nth=1');
  await page.fill('#venice-key', 'mala'); await page.tap('dialog form .key'); await page.waitForSelector('dialog .error'); assert.match(await page.textContent('dialog .error'), /no acepta la clave/);
  await page.fill('#venice-key', 'buena'); await page.tap('dialog form .key'); await page.waitForSelector('#prompt');
  await page.waitForFunction(() => /Crear · unos 2 céntimos/.test(document.querySelector('dialog .foot').textContent)); assert.equal(await page.isDisabled('dialog .go'), true, 'falta decir qué');
  await page.fill('#prompt', 'un ovni aterrizando'); await create(page, 1); await loud(page); assert.match(await page.textContent('dialog .foot'), /Está en Mis sonidos: «Ovni»/);
  assert.equal(log.filter((l) => l === '/audio/queue').length, 1); await until(() => log.includes('/audio/complete cola-1')); assert.deepEqual(queued(log)[0], { model: 'elevenlabs-sound-effects-v2', prompt: OVNI.prompt, duration_seconds: 4 });
  await page.getByText('Listo', { exact: true }).tap(); assert.deepEqual(await names(page), ['Ovni']);
  assert.equal(await page.evaluate(() => JSON.stringify([...document.scripts].map((s) => s.src)).includes('buena')), false);
}, {});

test('otra versión: se comparan y en Mis sonidos se queda solo la marcada', IPHONE, async (page, { log }) => {
  await openAi(page); await page.fill('#prompt', 'un ovni aterrizando'); await create(page, 1); assert.deepEqual(await versions(page), ['Ninguna', 'Versión 1*']); assert.match(await page.textContent('dialog .foot'), /Otra versión/);
  await create(page, 2); assert.deepEqual(await versions(page), ['Ninguna', 'Versión 1', 'Versión 2*']); assert.equal(log.filter((l) => l === '/chat/completions').length, 1, 'la descripción ya estaba preparada');
  const mine = () => page.$$eval('.grid .pad', (els) => els.map((e) => e.dataset.id)); await until(async () => (await mine()).length === 1); const second = (await mine())[0];
  await chip(page, 'Versiones', 'Versión 1'); await until(async () => { const [only, ...rest] = await mine(); return !rest.length && only && only !== second; }); await loud(page); assert.deepEqual(await versions(page), ['Ninguna', 'Versión 1*', 'Versión 2']);
  await chip(page, 'Versiones', 'Ninguna'); await until(async () => !(await mine()).length); await chip(page, 'Versiones', 'Versión 2'); await until(async () => (await mine())[0] === second);
  await page.tap('.close'); await page.reload(); await ready(page); await page.tap('[data-tab=mios]'); assert.deepEqual(await mine(), [second]); await page.tap('.grid .pad'); await loud(page);
}, { keys: { venice: 'buena' } });

test('escribir otra cosa no pisa lo que ya se había creado', IPHONE, async (page) => {
  await openAi(page); assert.equal(await page.locator('[aria-label="Borrar lo escrito"]').isVisible(), false); await page.fill('#prompt', 'un ovni aterrizando'); await create(page, 1); assert.match(await page.textContent('dialog .foot'), /Otra versión/);
  await page.tap('[aria-label="Borrar lo escrito"]'); assert.equal(await page.inputValue('#prompt'), ''); assert.equal(await page.isDisabled('dialog .go'), true); await page.fill('#prompt', 'un ovni despegando'); assert.match(await page.textContent('dialog .go'), /Crear ·/);
  await page.tap('dialog .go'); await page.waitForSelector('dialog .foot .meter'); await page.waitForFunction(() => /Otra versión/.test(document.querySelector('dialog .go').textContent)); assert.deepEqual(await versions(page), ['Ninguna', 'Versión 1*']); await page.tap('.close'); assert.deepEqual(await names(page), ['Ovni', 'Ovni']);
}, { keys: { venice: 'buena' } });

test('la misma frase en otro idioma es otro botón: la de antes se queda', IPHONE, async (page) => {
  await openAi(page, 'frase'); await page.fill('#prompt', 'Que pase el siguiente'); await create(page, 1); assert.match(await page.textContent('dialog .go'), /Otra versión/);
  await chip(page, 'Idioma', 'Inglés'); assert.match(await page.textContent('dialog .go'), /Crear ·/); await page.tap('dialog .go'); await page.waitForFunction(() => /«Next, please!»/.test(document.querySelector('dialog .foot').textContent)); assert.deepEqual(await versions(page), ['Ninguna', 'Versión 1*']);
  await page.locator('dialog .foot .chip', { hasText: 'Cambiar' }).tap(); await page.fill('#pad-name', 'Siguiente'); await page.keyboard.press('Enter'); await page.tap('.close.done'); await page.waitForFunction(() => /Está en Mis sonidos: «Siguiente»/.test(document.querySelector('dialog .foot').textContent));
  await page.tap('.close'); assert.deepEqual(await names(page), ['Que pase el siguiente', 'Siguiente']);
}, { keys: { venice: 'buena' } });

test('si se cierra la hoja nada más pedirlo, no se cambia de pestaña a quien ya está en otra cosa', IPHONE, async (page, { log, state }) => {
  let go; await page.route('**/chat/completions', async (r) => { await new Promise((k) => { go = k; }); await r.fallback(); });
  await page.tap('[data-tab=animales]'); await openAi(page); await page.fill('#prompt', 'un ovni aterrizando'); await page.tap('dialog .go'); await until(() => go); await page.tap('.close'); const before = await names(page); go(); await until(() => log.includes('/audio/queue')); await page.waitForTimeout(300); assert.deepEqual(await names(page), before);
  state.wait = false; await page.waitForFunction(() => /«Ovni» ya está en Mis sonidos/.test(document.querySelector('#toasts').textContent), null, { timeout: 12000 }); assert.deepEqual(await names(page), before, 'ni al llegar');
}, { keys: { venice: 'buena' }, waiting: true });

test('lo que se acaba de crear se puede cambiar o eliminar sin salir', IPHONE, async (page) => {
  await openAi(page); await page.fill('#prompt', 'un ovni aterrizando'); await create(page, 1); await page.locator('dialog .foot .chip', { hasText: 'Cambiar' }).tap(); await page.waitForSelector('#pad-name'); assert.equal(await page.getByText('Otra versión con IA').count(), 0, 'ya se está en ello');
  await page.fill('#pad-name', 'Platillo'); await page.keyboard.press('Enter'); await page.tap('.close.done'); await page.waitForFunction(() => /Está en Mis sonidos: «Platillo»/.test(document.querySelector('dialog .foot').textContent));
  await page.locator('dialog .foot .chip', { hasText: 'Cambiar' }).tap(); await page.tap('.danger'); await page.waitForFunction(() => /^Crear/.test(document.querySelector('dialog .go').textContent)); await page.tap('dialog .close'); assert.deepEqual(await names(page), []);
}, { keys: { venice: 'buena' } });

test('una frase en inglés y a su manera: se traduce, suena al llegar y se puede pedir otra', IPHONE, async (page, { log }) => {
  await openAi(page, 'frase'); await chip(page, 'Idioma', 'Inglés'); await page.fill('#prompt', 'Que pase el siguiente'); await chip(page, 'Cómo lo dice', 'Susurrando'); await page.fill('#how', 'como un pirata cansado');
  await create(page, 1); await loud(page); assert.deepEqual(spoken(log)[0], { model: 'tts-gemini-3-8-flash', prompt: 'Tired old pirate.', input: 'Next, please!', voice: 'Kore', language: 'English (US)' }); assert.match(await page.textContent('dialog .foot'), /Está en Mis sonidos: «Next, please!»/);
  await chip(page, 'Voz de hombre', 'Puck'); await create(page, 2); assert.equal(spoken(log)[1].voice, 'Puck'); await page.getByText('Listo', { exact: true }).tap(); await until(async () => (await names(page)).length === 1); assert.deepEqual(await names(page), ['Next please']);
  await openAi(page, 'frase'); assert.equal(await page.inputValue('#prompt'), ''); assert.equal(await page.getAttribute('dialog [aria-label=Idioma] [data-value=en]', 'aria-pressed'), 'true', 'el idioma se recuerda'); assert.equal(await page.locator('dialog [aria-label="Voz de hombre"] [aria-pressed=true]').textContent(), 'Puck · animada', 'y la voz');
}, { keys: { venice: 'buena' } });

test('la voz elegida sigue al cambiar de idioma, y lo marcado se ve aunque quede a la derecha', IPHONE, async (page) => {
  const seen = (group) => page.waitForFunction((group) => { const strip = document.querySelector(`dialog [aria-label="${group}"]`), on = strip?.querySelector('[aria-pressed=true]')?.getBoundingClientRect(), box = strip?.getBoundingClientRect(); return on && on.left >= box.left - 1 && on.right <= box.right + 1; }, group);
  await openAi(page, 'frase'); await chip(page, 'Voz de hombre', 'Charon'); await chip(page, 'Cómo lo dice', 'Con maldad'); await page.tap('dialog [aria-label=Idioma] [data-value=en]'); await page.waitForFunction(() => /Americano/.test(document.querySelector('dialog .body').textContent));
  assert.equal(await page.locator('dialog [aria-label="Voz de hombre"] [aria-pressed=true]').textContent(), 'Charon · grave'); await seen('Voz de hombre'); await seen('Cómo lo dice');
  await chip(page, 'Voz de mujer', 'Leda'); await page.tap('dialog [aria-label=Idioma] [data-value=es]'); await page.waitForFunction(() => /De España/.test(document.querySelector('dialog .body').textContent)); assert.equal(await page.locator('dialog [aria-label="Voz de hombre"] [aria-pressed=true]').textContent(), 'Charon · grave', 'cada idioma recuerda la suya');
}, { keys: { venice: 'buena' } });

test('una frase en español, con la manera de la lista y su acento, y sin preguntar nada a nadie', IPHONE, async (page, { log }) => {
  await openAi(page, 'frase'); await page.fill('#prompt', '¡Que pase el siguiente!'); await chip(page, 'Cómo lo dice', 'Gritando'); await chip(page, 'Acento', 'Argentino'); await create(page, 1);
  const [order] = spoken(log); assert.equal(order.input, '¡Que pase el siguiente!'); assert.match(order.prompt, /^Argentine speaker.*: shouting/); assert.ok(!log.includes('/chat/completions'));
  await chip(page, 'Cómo lo dice', 'Rapeando'); assert.match(await page.textContent('dialog'), /Rapear le sale a ratos/);
}, { keys: { venice: 'buena' } });

test('si se cierra la hoja antes de que llegue la frase, aparece sola en Mis sonidos', IPHONE, async (page, { state }) => {
  await openAi(page, 'frase'); await page.fill('#prompt', 'Hola a todos'); await page.tap('dialog .go'); await page.waitForSelector('dialog .foot .loading'); await page.tap('.close'); assert.deepEqual(await names(page), []);
  state.wait = false; await page.waitForFunction(() => /«Hola a todos» ya está en Mis sonidos/.test(document.querySelector('#toasts').textContent)); assert.deepEqual(await names(page), ['Hola a todos']); await page.tap('.toast button'); await loud(page);
}, { keys: { venice: 'buena' }, waiting: true });

test('elegir el modelo: se ve para qué viene bien y cuánto cuesta, y se recuerda', IPHONE, async (page, { log }) => {
  await openAi(page); assert.match(await page.textContent('dialog .models summary'), /Modelo · ElevenLabs Sound Effects/); await page.tap('dialog .models summary'); await page.waitForFunction(() => /Recomendado/.test(document.querySelector('dialog .models').textContent) && /céntimo/.test(document.querySelector('dialog .models .cost').textContent));
  await page.locator('dialog .models button', { hasText: 'MMAudio' }).tap(); assert.match(await page.textContent('dialog .models summary'), /Modelo · MMAudio/); await page.fill('#prompt', 'un ovni'); await create(page, 1); assert.equal(queued(log)[0].model, 'mmaudio-v2-text-to-audio'); await page.tap('.close');
  await page.reload(); await ready(page); await openAi(page); assert.match(await page.textContent('dialog .models summary'), /MMAudio/); await page.tap('dialog [data-value=frase]'); await page.waitForFunction(() => /Gemini/.test(document.querySelector('dialog .models summary').textContent));
}, { keys: { venice: 'buena' } });

test('desde la hoja de un botón hecho con IA se pide otra versión, y el de antes se queda', IPHONE, async (page, { log }) => {
  await openAi(page, 'frase'); await page.fill('#prompt', 'Hola a todos'); await chip(page, 'Cómo lo dice', 'Gritando'); await create(page, 1); await page.tap('.close');
  await openAi(page, 'frase'); await page.fill('#prompt', 'a medio escribir'); await page.tap('.close');
  await page.tap('#edit'); await page.tap('.grid .pad'); await page.getByText('Otra versión con IA').tap(); await page.waitForFunction(() => document.querySelector('#prompt')?.value === 'Hola a todos'); assert.equal(await page.locator('dialog').count(), 1);
  assert.equal(await page.locator('dialog [aria-label="Cómo lo dice"] [aria-pressed=true]').textContent(), 'Gritando'); await create(page, 1); assert.deepEqual(spoken(log)[1], spoken(log)[0]); await page.tap('.close'); await until(async () => (await names(page)).length === 2);
  await openAi(page, 'frase'); assert.equal(await page.inputValue('#prompt'), 'a medio escribir', 'lo que se estaba escribiendo sigue ahí');
}, { keys: { venice: 'buena' } });

test('si se cierra la app mientras Venice trabaja, al volver se recoge sin pagar otra vez', IPHONE, async (page, { log, state }) => {
  await openAi(page); await page.fill('#prompt', 'un ovni'); await page.tap('dialog .go'); await page.waitForSelector('dialog .foot .meter');
  await page.tap('.close'); await page.waitForSelector('.grid .pad.making'); await page.reload(); await ready(page);
  await page.tap('[data-tab=mios]'); assert.equal(await page.locator('.pad.making').count(), 1); await page.tap('.pad.making'); assert.match(await toastText(page), /todavía se está creando/);
  state.wait = false; await page.waitForSelector('.grid .pad:not(.making)', { timeout: 9000 }); await page.tap('.grid .pad'); await loud(page);
  assert.equal(log.filter((l) => l === '/audio/queue').length, 1);
}, { keys: { venice: 'buena' }, waiting: true });

test('sin saldo en Venice se explica y no se pierde lo escrito', IPHONE, async (page) => {
  await openAi(page); await page.fill('#prompt', 'trueno lejano'); await page.tap('dialog .go');
  await page.waitForSelector('dialog .error'); assert.match(await page.textContent('dialog .error'), /saldo/); assert.equal(await page.locator('dialog .foot .meter').count(), 0); assert.equal(await page.isDisabled('dialog .go'), false, 'se puede volver a intentar'); assert.equal(await page.inputValue('#prompt'), 'trueno lejano');
}, { keys: { venice: 'buena' }, venice: { '/audio/queue': (r, json) => json(r, { error: 'Insufficient balance' }, 402) } });

test('grabar con el micrófono crea un botón y abre su hoja', IPHONE, async (page) => {
  await page.tap('#add'); await page.tap('[data-value=grabar]'); await page.tap('.record'); await page.waitForSelector('.record.on'); await page.waitForTimeout(2300); await page.tap('.record');
  await page.waitForSelector('#pad-name'); assert.equal(await page.inputValue('#pad-name'), 'Grabación 1'); await page.waitForSelector('.wave');
  await page.tap('.sample'); await page.waitForSelector('.sample.on');
});

test('cargar archivos: uno, varios y uno que no es audio', IPHONE, async (page) => {
  await page.tap('#add'); await page.tap('[data-value=archivo]');
  await page.setInputFiles('#files', { name: 'mi_risa-loca.wav', mimeType: 'audio/wav', buffer: tone(1) }); await page.waitForSelector('#pad-name'); assert.equal(await page.inputValue('#pad-name'), 'Mi risa loca');
  await page.tap('.close.done'); await page.tap('#add'); await page.tap('[data-value=archivo]');
  await page.setInputFiles('#files', [{ name: 'uno.wav', mimeType: 'audio/wav', buffer: tone(1) }, { name: 'dos.wav', mimeType: 'audio/wav', buffer: tone(1) }]); await page.waitForFunction(() => /2 sonidos añadidos/.test(document.querySelector('#toasts').textContent));
  await page.tap('#add'); await page.tap('[data-value=archivo]'); await page.setInputFiles('#files', { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no soy audio') });
  await page.waitForSelector('dialog .error'); assert.match(await page.textContent('dialog .error'), /foto\.jpg: .*no puede abrir/); await page.tap('.close');
  assert.deepEqual(await names(page), ['Mi risa loca', 'Uno', 'Dos']);
});

test('editar: nombre, color, icono, volumen, recorte, quitar, deshacer y volver al original', IPHONE, async (page) => {
  await page.tap('#edit'); await page.tap('[data-id=aplauso]'); await page.fill('#pad-name', 'Bravo'); await page.keyboard.press('Enter');
  await page.tap('.colors [data-color=azul]'); await page.tap('summary'); await page.fill('.body input[type=search]', 'perro'); await page.tap('.icons button');
  await page.waitForSelector('.wave');
  const grip = await page.locator('.grip.end').boundingBox(); await page.mouse.move(grip.x + 10, grip.y + 30); await page.mouse.down(); await page.mouse.move(grip.x - 150, grip.y + 30, { steps: 6 }); await page.mouse.up();
  assert.match(await page.textContent('dialog'), /2,\d s de 4,9 s/); await page.waitForSelector('.sample.on');
  await page.evaluate(() => { const s = document.querySelector('.slider'); s.value = 50; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
  await page.tap('.close.done'); await page.reload(); await ready(page);
  assert.equal((await names(page))[0], 'Bravo'); assert.equal(await page.getAttribute('[data-id=aplauso]', 'data-color'), 'azul'); assert.equal(await page.getAttribute('[data-id=aplauso] use', 'href'), '#i-dog-face');
  await page.tap('#edit'); await page.tap('[data-id=aplauso]'); await page.tap('.linkish'); await page.waitForFunction(() => document.querySelector('#pad-name')?.value === 'Aplauso');
  await page.tap('.danger'); await firstName(page, 'Risas'); await page.tap('.toast button'); await firstName(page, 'Aplauso');
  await page.tap('[data-id=aplauso]'); await page.tap('.danger'); await firstName(page, 'Risas'); await page.tap('#edit'); await page.tap('#settings'); await page.getByText('Recuperar el botón quitado').tap(); await page.tap('.close.done'); await firstName(page, 'Aplauso');
});

test('ordenar arrastrando y que se recuerde', IPAD, async (page) => {
  await page.tap('#edit'); await page.waitForTimeout(400);
  const a = await page.locator('[data-id=aplauso]').boundingBox(), b = await page.locator('[data-id=redoble]').boundingBox();
  await page.mouse.move(a.x + 60, a.y + 60); await page.mouse.down(); await page.mouse.move(a.x + 120, a.y + 70, { steps: 5 }); await page.mouse.move(b.x + b.width - 30, b.y + 60, { steps: 12 }); await page.waitForTimeout(250); await page.mouse.up(); await page.waitForTimeout(300);
  assert.equal(await page.locator('dialog').count(), 0, 'arrastrar no abre la hoja'); const order = (await names(page)).slice(0, 3); assert.deepEqual(order, ['Risas', 'Redoble', 'Aplauso']);
  await page.reload(); await ready(page); assert.deepEqual((await names(page)).slice(0, 3), order);
});

test('la copia lleva los sonidos de un dispositivo a otro, sin las claves', IPHONE, async (page) => {
  await page.tap('#add'); await page.tap('[data-value=archivo]'); await page.setInputFiles('#files', { name: 'saludo.wav', mimeType: 'audio/wav', buffer: tone(1) }); await page.waitForSelector('#pad-name'); await page.tap('.close.done');
  await page.evaluate(() => { navigator.canShare = undefined; }); await page.tap('#settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByText('Guardar copia').tap()]); const file = await readFile(await download.path());
  assert.match(download.suggestedFilename(), /^Botonera \d{4}-\d\d-\d\d\.botonera$/); assert.ok(!file.includes('secreta'));
  const other = await browser.newContext({ ...IPAD, serviceWorkers: 'block' }), ipad = await other.newPage(); await ipad.goto(URL_APP); await ready(ipad); await ipad.tap('#settings');
  await ipad.setInputFiles('#backup-file', { name: 'x.botonera', mimeType: 'application/octet-stream', buffer: file }); await ipad.waitForFunction(() => document.querySelector('.grid .pad b')?.textContent === 'Saludo');
  await ipad.tap('.grid .pad'); await loud(ipad); await other.close();
}, { keys: { venice: 'secreta', freesound: 'secreta' } });

test('funciona sin conexión: arranca, suena y busca en la biblioteca', { ...IPHONE, serviceWorkers: 'allow' }, async (page, { context }) => {
  await until(() => page.evaluate(async () => (await (await caches.open('botonera-sonidos')).keys()).length === 628), 40000);
  await context.setOffline(true); await page.reload(); await ready(page);
  await page.tap('[data-id=explosion]'); await loud(page); await page.tap('#stop'); await page.tap('#add'); await page.fill('#search', 'trueno'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-bank=biblioteca] .sound');
  await page.tap('[data-bank=biblioteca] .try'); await page.waitForSelector('.try.on'); await page.tap('[data-bank=biblioteca] .take'); await page.waitForSelector('.take.taken');
  await page.tap('.close'); await page.tap('#settings'); await page.waitForFunction(() => /funciona sin conexión/.test(document.querySelector('dialog').textContent));
}, { offline: true });

test('de uno en uno, tamaño y modo compatible', IPHONE, async (page) => {
  const set = async (label) => { await page.tap('#settings'); if (/compatible/.test(label)) await page.tap('#help summary'); await page.locator('.switch,.pick button', { hasText: label }).first().tap(); await page.tap('.close.done'); };
  await set('De uno en uno'); await page.tap('[data-id=aplauso]'); await page.waitForTimeout(300); await page.tap('[data-id=risas]'); await page.waitForTimeout(200); assert.deepEqual(await on(page), ['risas']);
  await set('Grandes'); assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length), 2);
  await set('Modo compatible'); await page.tap('[data-id=redoble]'); await loud(page); assert.deepEqual(await on(page), ['redoble']); await page.tap('#stop'); await quiet(page);
  await page.reload(); await ready(page); await page.tap('[data-id=redoble]'); await loud(page);
});

test('el volumen se mueve tocando o arrastrando en cualquier punto de la barra', IPHONE, async (page) => {
  const bar = await page.locator('.volume').boundingBox(), cdp = await page.context().newCDPSession(page), value = () => page.evaluate(() => Number(document.querySelector('#volume').value));
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: bar.x + bar.width * x, y: bar.y + bar.height / 2 }] });
  assert.equal(await value(), 90); await touch('touchStart', 0.3); await page.waitForTimeout(40); const first = await value(); assert.ok(first > 15 && first < 45, `${first}`);
  await touch('touchMove', 0.5); await touch('touchMove', 0.7); await touch('touchEnd'); await page.waitForTimeout(40); const last = await value(); assert.ok(last > 60 && last < 80, `${last}`);
  await page.reload(); await ready(page); assert.equal(await value(), last);
  await page.tap('#edit'); await page.tap('[data-id=aplauso]'); await page.waitForTimeout(350); const slim = await page.locator('.range').boundingBox(); await page.touchscreen.tap(slim.x + slim.width - 3, slim.y + slim.height / 2);
  await page.waitForFunction(() => /200 %/.test(document.querySelector('dialog').textContent));
});

test('ordenar con el dedo en el iPhone', IPHONE, async (page) => {
  await page.tap('#edit'); await page.waitForTimeout(400);
  const a = await page.locator('[data-id=aplauso]').boundingBox(), b = await page.locator('[data-id=risas]').boundingBox(), cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', a.x + 50, a.y + 50); await page.waitForTimeout(260);
  for (let i = 1; i <= 12; i++) { await touch('touchMove', a.x + 50 + ((b.x + b.width - 15 - a.x - 50) * i) / 12, a.y + 52); await page.waitForTimeout(16); }
  await page.waitForTimeout(250); await touch('touchEnd'); await page.waitForTimeout(350);
  assert.equal(await page.locator('dialog').count(), 0); assert.deepEqual((await names(page)).slice(0, 2), ['Risas', 'Aplauso']);
});

test('vista previa: no ofrece lo que ahí no puede funcionar, y dice por qué', IPHONE, async (page, { log }) => {
  await page.route(URL_APP, async (r) => { const page = await r.fetch(); await r.fulfill({ response: page, body: (await page.text()).replace('<title>', '<meta name="botonera-vista-previa"><title>') }); });
  await page.reload(); await ready(page);
  await page.tap('#add'); await page.fill('#search', 'puerta'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-bank=biblioteca] .take');
  assert.equal(await page.locator('[data-bank=freesound],[data-bank=openverse],[data-bank=wikimedia]').count(), 0); assert.deepEqual([...log], []);
  await page.getByRole('button', { name: 'Con IA', exact: true }).tap(); assert.match(await page.textContent('dialog'), /En esta vista previa no se puede conectar con Venice/);
  await page.getByText('Grabar', { exact: true }).tap(); assert.match(await page.textContent('dialog'), /En esta vista previa no se puede grabar/); assert.equal(await page.locator('.record').count(), 0);
  await page.tap('.close'); await page.tap('#settings'); assert.equal(await page.locator('#venice-key').count(), 0);
  assert.equal(await page.getByText('Guardar copia').count(), 0); assert.equal(await page.getByText('Cargar copia').count(), 1);
});

test('si el navegador prohíbe guardar, arranca, suena y avisa', IPHONE, async (page) => {
  await page.addInitScript(() => { for (const name of ['localStorage', 'indexedDB']) Object.defineProperty(window, name, { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }); });
  await page.reload(); await ready(page); await page.tap('[data-id=aplauso]'); await loud(page);
  await page.tap('#add'); await page.fill('#search', 'puerta'); await page.keyboard.press('Enter'); await page.locator('[data-bank=biblioteca] .take').first().tap();
  await page.waitForFunction(() => /no deja guardar/.test(document.querySelector('#toasts').textContent));
});

test('si iOS no abre los sonidos guardados, la app arranca, suena y ofrece reintentar', IPHONE, async (page) => {
  await page.addInitScript(() => { if (!sessionStorage.fallo) { sessionStorage.fallo = 1; IDBFactory.prototype.open = () => ({}); } });
  await page.evaluate(() => sessionStorage.clear()); await page.reload(); await ready(page);
  await page.waitForFunction(() => /No he podido abrir tus sonidos guardados/.test(document.querySelector('#toasts').textContent));
  await page.tap('[data-id=aplauso]'); await loud(page);
  await page.getByText('Reintentar').tap(); await page.waitForFunction(() => document.documentElement.dataset.ready === '' && !document.querySelector('.toast'));
});

test('en el iPad mini tumbado en Safari los favoritos forman filas completas', { ...IPAD, viewport: { width: 1133, height: 630 } }, async (page) => {
  const rows = await page.$$eval('.grid .pad', (els) => Object.values(els.reduce((all, e) => { const y = Math.round(e.getBoundingClientRect().top); all[y] = (all[y] ?? 0) + 1; return all; }, {})));
  assert.ok(rows.every((n) => n === rows[0]), `filas de ${rows}`);
});

test('los créditos enlazan al origen y a la licencia', IPHONE, async (page) => {
  await page.tap('#settings'); await page.getByText('Créditos y licencias').tap();
  const links = await page.$$eval('dialog details[open] a', (els) => els.map((a) => a.href));
  for (const url of ['https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/', 'https://creativecommons.org/licenses/by/4.0/']) assert.ok(links.includes(url), url);
});

test('teclado: se llega a un botón y se lanza; Escape lo calla todo', { viewport: { width: 1180, height: 800 } }, async (page) => {
  await page.focus('[data-id=correcto]'); await page.keyboard.press('Enter'); await loud(page); assert.deepEqual(await on(page), ['correcto']);
  await page.focus('[data-id=aplauso]'); await page.keyboard.press('Space'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await quiet(page);
  await page.click('#add'); await page.keyboard.press('Escape'); await until(async () => (await page.locator('dialog').count()) === 0);
});

for (const sizes of [[[320, 568], [340, 640]], [[360, 640], [375, 667]], [[390, 763], [430, 880]], [[844, 390], [744, 1133]], [[1024, 768], [1376, 1032]]]) test(`nada se sale de la pantalla y todo se puede tocar con el dedo: ${sizes.map((s) => s.join('×')).join(' y ')}`, IPHONE, async (page) => {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(80);
    for (const open of [null, '#add', 'sonido', 'frase', 'creado', '#settings']) {
      if (open?.startsWith('#')) await page.click(open);
      else if (open) {
        await openAi(page, open === 'frase' ? 'frase' : 'sonido'); await page.tap('dialog .models summary');
        if (open === 'creado') { await page.fill('#prompt', 'un ovni aterrizando en el jardín'); await create(page, 1); await create(page, 2); }
      }
      await page.waitForTimeout(260);
      const bad = await page.evaluate(() => {
        const root = document.querySelector('dialog') ?? document.body, out = [];
        for (const el of root.querySelectorAll('button,input:not(.hidden),textarea,summary,label.key')) {
          const b = el.getBoundingClientRect(); if (!b.width || el.closest('.tabs,.scroll,.colors')) continue;
          if (b.left < -1 || b.right > innerWidth + 1) out.push(`fuera: ${el.id || el.textContent}`);
          if (b.height < 34 || b.width < 34) out.push(`pequeño: ${el.id || el.textContent} ${b.width | 0}×${b.height | 0}`);
          if (!(el.ariaLabel || el.textContent.trim() || el.labels?.length)) out.push(`sin nombre: ${el.outerHTML.slice(0, 80)}`);
          if (el.matches('button') && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2) && !el.matches('.pad')) out.push(`no cabe: ${el.textContent} ${el.scrollWidth}×${el.scrollHeight} en ${el.clientWidth}×${el.clientHeight}`);
        }
        if (document.documentElement.scrollWidth > innerWidth) out.push('desplazamiento lateral');
        const body = root.querySelector('.body'); if (body && body.clientHeight < 150) out.push(`no queda sitio para la hoja: ${body.clientHeight}`); if (body && body.scrollWidth > body.clientWidth + 1) out.push('la hoja se mueve de lado');
        for (const el of root.querySelectorAll('input,summary')) { el.scrollIntoView(); if (root.scrollTop || root.scrollLeft) { out.push(`la hoja se descoloca al ir a ${el.id || el.textContent}`); break; } }
        for (const b of document.querySelectorAll('.grid .pad b')) if (b.scrollWidth > b.clientWidth + 1) out.push(`texto cortado: ${b.textContent}`);
        return out;
      });
      assert.deepEqual(bad, [], `${width}×${height} ${open ?? ''}`);
      if (open) await page.keyboard.press('Escape');
    }
  }
}, { keys: { venice: 'buena' } });

let failed = 0;
const queue = tests.filter((t, i) => t.name.toLowerCase().includes(only) && i % parts === part - 1), total = queue.length, started = Date.now();
async function runOne({ name, options, run, extra }) {
  const context = await browser.newContext({ serviceWorkers: 'block', permissions: ['microphone'], ...options }), page = await context.newPage(), problems = [], state = { wait: Boolean(extra.waiting) }, from = Date.now();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(e.stack));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|CORS policy/.test(m.text())) problems.push(m.text()); });
  const log = extra.services === false ? [] : await services(page, { venice: { ...extra.venice, wait: () => state.wait } });
  if (extra.keys) await withKeys(page, extra.keys);
  try {
    await page.goto(URL_APP); await ready(page); await run(page, { context, log, state });
    assert.deepEqual(problems, [], 'errores en la consola');
    console.log(`✓ ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
  } catch (error) {
    failed++; console.log(`✗ ${name}\n    ${String(error.stack).split('\n').slice(0, Number(process.env.LINEAS ?? 12)).join('\n    ')}${problems.length ? `\n    consola: ${problems.join('\n')}` : ''}`);
    if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/fallo-${part}-${failed}.png` }).catch(() => {});
  }
  await context.close();
}
await Promise.all(Array.from({ length: Number(process.env.A_LA_VEZ ?? 5) }, async () => { while (queue.length) await runOne(queue.shift()); }));
console.log(`${failed ? `${failed} fallos` : 'Todo bien'}: ${total - failed} de ${total} en ${((Date.now() - started) / 1000).toFixed(0)} s`);
await browser.close(); server.close(); process.exit(failed ? 1 : 0);

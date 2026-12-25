import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSettings, openStore } from '../js/store.js';

const defaults = { volume: 90, size: 'm' };

test('los ajustes se guardan y se recuperan', () => {
  const saved = new Map(), storage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
  assert.equal(openSettings(defaults, storage).set('volume', 40), true);
  const again = openSettings(defaults, storage); assert.equal(again.get('volume'), 40); assert.equal(again.get('size'), 'm');
});

test('un ajuste estropeado no impide arrancar', () => {
  assert.equal(openSettings(defaults, { getItem: () => '{roto', setItem() {} }).get('volume'), 90);
});

test('si el navegador prohíbe hasta mirar el almacenamiento, la app arranca igual', () => {
  // Pasa en Safari con «Bloquear todas las cookies» y en páginas incrustadas.
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  try {
    const settings = openSettings(defaults);
    assert.equal(settings.get('volume'), 90); assert.equal(settings.set('volume', 30), false); assert.equal(settings.get('volume'), 30);
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
});

test('si la base de datos no contesta, no se espera para siempre y se sabe que faltan los sonidos', async (t) => {
  t.after(() => { delete globalThis.indexedDB; });
  globalThis.indexedDB = { open: () => ({}) };
  const store = await openStore({ patience: 20 });
  assert.equal(store.persistent, false); assert.equal(store.lost, true); assert.deepEqual(store.saved, { state: undefined, pads: [] });
});

test('si el navegador prohíbe guardar, no se da nada por perdido', async (t) => {
  t.after(() => { delete globalThis.indexedDB; });
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  const store = await openStore({ patience: 20 });
  assert.equal(store.persistent, false); assert.equal(store.lost, false);
});

test('los fallos al guardar se cuentan en español', async (t) => {
  t.after(() => { delete globalThis.indexedDB; });
  const brokenBy = (name) => ({ transaction(_, mode) { // lee bien, pero no deja escribir
    const tx = { objectStore: () => new Proxy({}, { get: () => () => ({ result: undefined }) }) };
    queueMicrotask(() => { if (mode === 'readonly') tx.oncomplete(); else { tx.error = new DOMException('Internal error', name); tx.onabort(); } });
    return tx;
  } });
  for (const [name, message] of [['QuotaExceededError', /No queda sitio en el dispositivo/], ['UnknownError', /Cierra la app y vuelve a abrirla/]]) {
    globalThis.indexedDB = { open() { const request = { result: brokenBy(name) }; queueMicrotask(() => request.onsuccess()); return request; } };
    const store = await openStore({ patience: 50 }); assert.equal(store.persistent, true);
    await assert.rejects(store.putPad({ id: 'x' }), message);
  }
});

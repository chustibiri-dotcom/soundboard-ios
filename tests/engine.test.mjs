import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../js/engine.js';
import { makePad } from '../js/pad.js';

// Un AudioContext de mentira con un reloj que se puede congelar, como hace iOS.
function world() {
  const w = { contexts: [], frozen: false, startState: 'running', timers: [], elements: [], stuck: [], now: 0 };
  const param = (v = 1) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime(x) { this.value = x; }, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (extra) => ({ connect(n) { return n; }, disconnect() {}, ...extra });
  w.Context = class {
    constructor() { this.state = w.startState; this.t0 = w.now; this.sampleRate = 48000; this.sources = []; this.destination = node(); w.contexts.push(this); }
    get currentTime() { return w.frozen ? 0 : w.now - this.t0; }
    createGain() { return node({ gain: param() }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createAnalyser() { return node({ fftSize: 2048, getFloatTimeDomainData(a) { a.fill(0.5); } }); }
    createBufferSource() { const s = node({ start(at, offset, length) { s.started = { at, offset, length }; }, stop() { s.stopped = true; s.onended?.(); } }); this.sources.push(s); return s; }
    createBuffer(channels, length, sampleRate) { return buffer(length / sampleRate, sampleRate, channels); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
  };
  w.Element = () => { const e = { play() { e.playing = true; return Promise.resolve(); }, pause() { e.playing = false; }, currentTime: 0 }; w.elements.push(e); return e; };
  w.advance = (ms) => { w.now += ms / 1000; for (const t of w.timers.filter((t) => t.at <= w.now + 1e-9)) { w.timers.splice(w.timers.indexOf(t), 1); t.fn(); } };
  w.session = { type: 'auto' };
  w.engine = createEngine({
    Context: w.Context, Element: w.Element, session: w.session, later: (fn, ms) => { const t = { fn, at: w.now + ms / 1000 }; w.timers.push(t); return t; },
    toUrl: () => 'blob:x', freeUrl: () => {}, onStuck: (mode) => w.stuck.push(mode),
  });
  return w;
}
function buffer(duration, sampleRate = 48000, channels = 1) {
  const data = Array.from({ length: channels }, () => new Float32Array(Math.round(duration * sampleRate)).fill(0.1));
  return { duration, sampleRate, numberOfChannels: channels, length: data[0].length, getChannelData: (c) => data[c] };
}
const dog = makePad({ id: 'perro', name: 'Perro', duration: 2 });
const rain = makePad({ id: 'lluvia', name: 'Lluvia', duration: 10, loop: true });

test('pide a iOS que suene aunque el iPhone esté en silencio, antes de crear el audio', async () => {
  const w = world(); assert.equal(w.contexts.length, 0);
  await w.engine.unlock();
  assert.equal(w.session.type, 'playback'); assert.equal(w.contexts.length, 1); assert.equal(w.engine.instant, true);
  w.engine.mix = true; assert.equal(w.session.type, 'ambient');
});

test('suena el trozo elegido y se sabe cuánto queda', async () => {
  const w = world(); await w.engine.unlock();
  w.engine.play(makePad({ ...dog, start: 0.5, end: 1.5 }), buffer(2));
  const s = w.contexts[0].sources[0];
  assert.equal(s.started.offset, 0.5); assert.equal(s.started.length, 1);
  assert.equal(w.engine.isPlaying('perro'), true);
  w.advance(400);
  const p = w.engine.progress('perro'); assert.ok(Math.abs(p.elapsed - 0.4) < 0.02); assert.equal(p.length, 1); assert.equal(p.loop, false);
  s.onended(); assert.equal(w.engine.isPlaying('perro'), false); assert.equal(w.engine.progress('perro'), null);
});

test('un bucle repite solo su región ya fundida', async () => {
  const w = world(); await w.engine.unlock(); w.engine.play(rain, buffer(10));
  const s = w.contexts[0].sources[0];
  assert.equal(s.loop, true); assert.ok(Math.abs(s.buffer.duration - (10 - 0.12 - 0.5)) < 0.01);
  w.advance(12000); assert.equal(w.engine.isPlaying('lluvia'), true); assert.ok(w.engine.progress('lluvia').elapsed < s.buffer.duration);
});

test('parar uno no para los demás; parar todo sí', async () => {
  const w = world(); await w.engine.unlock();
  w.engine.play(dog, buffer(2)); w.engine.play(rain, buffer(10)); w.engine.play(dog, buffer(2));
  assert.deepEqual(w.engine.playing.sort(), ['lluvia', 'perro']);
  w.engine.stop('perro'); assert.deepEqual(w.engine.playing, ['lluvia']);
  w.engine.stopAll(); assert.deepEqual(w.engine.playing, []);
});

test('el nivel es cero cuando no suena nada', async () => {
  const w = world(); assert.equal(w.engine.level(), 0);
  await w.engine.unlock(); assert.equal(w.engine.level(), 0);
  w.engine.play(dog, buffer(2)); assert.ok(w.engine.level() > 0.3);
});

test('al volver a la app se estrena audio en el siguiente toque', async () => {
  const w = world(); await w.engine.unlock();
  w.engine.returned(); assert.equal(w.engine.instant, false);
  await w.engine.unlock();
  assert.equal(w.contexts.length, 2); assert.equal(w.contexts[0].state, 'closed'); assert.equal(w.engine.instant, true);
});

test('al volver con algo sonando de verdad no se corta', async () => {
  const w = world(); await w.engine.unlock(); w.engine.play(rain, buffer(10));
  w.engine.returned(); w.advance(500);
  assert.equal(w.engine.instant, true); await w.engine.unlock();
  assert.equal(w.contexts.length, 1); assert.deepEqual(w.engine.playing, ['lluvia']);
});

test('si iOS interrumpe (una llamada), el siguiente toque lo reanuda', async () => {
  const w = world(); await w.engine.unlock(); w.contexts[0].state = 'interrupted';
  assert.equal(w.engine.instant, false); await w.engine.unlock(); assert.equal(w.engine.instant, true);
});

test('si el reloj de audio está congelado, avisa, estrena uno nuevo y al segundo fallo cambia de sistema', async () => {
  const w = world(); w.frozen = true; await w.engine.unlock();
  w.engine.play(dog, buffer(2)); w.advance(1300);
  assert.deepEqual(w.stuck, ['web']); assert.equal(w.engine.instant, false); assert.deepEqual(w.engine.playing, []);
  await w.engine.unlock(); assert.equal(w.contexts.length, 2);
  w.engine.play(dog, buffer(2)); w.advance(1300);
  assert.deepEqual(w.stuck, ['web', 'element']); assert.equal(w.engine.mode, 'element');
  await w.engine.unlock(); w.engine.play(dog, buffer(2));
  assert.equal(w.elements.length, 1); assert.equal(w.elements[0].playing, true); assert.equal(w.engine.isPlaying('perro'), true);
  assert.equal(w.engine.instant, false, 'en este modo hay que soltar el dedo');
  w.elements[0].onended(); assert.equal(w.engine.isPlaying('perro'), false);
});

test('un fallo suelto no cuenta si después vuelve a sonar bien', async () => {
  const w = world(); w.frozen = true; await w.engine.unlock(); w.engine.play(dog, buffer(2)); w.advance(1300);
  w.frozen = false; await w.engine.unlock(); w.engine.play(dog, buffer(2)); w.advance(1300);
  w.engine.returned(); w.frozen = true; await w.engine.unlock(); w.engine.play(dog, buffer(2)); w.advance(1300);
  assert.equal(w.engine.mode, 'web');
});

test('el modo compatible se puede forzar desde Ajustes', async () => {
  const w = world(); await w.engine.unlock(); w.engine.play(rain, buffer(10));
  w.engine.mode = 'element'; assert.deepEqual(w.engine.playing, []);
  w.engine.play(rain, buffer(10)); assert.equal(w.elements[0].loop, true);
  w.engine.stopAll(); assert.equal(w.elements[0].playing, false); assert.deepEqual(w.engine.playing, []);
});

test('parar todo poco a poco sigue contando como parado', async () => {
  const w = world(); await w.engine.unlock(); w.engine.play(rain, buffer(10));
  w.engine.stopAll(3); assert.deepEqual(w.engine.playing, []);
  assert.equal(w.contexts[0].sources[0].stopped, true);
});

test('cambiar el volumen de un botón se oye al momento', async () => {
  const w = world(); await w.engine.unlock(); w.engine.play(rain, buffer(10));
  w.engine.adjust({ ...rain, volume: 0.5 });
  assert.equal(w.engine.gainOf('lluvia'), 0.25);
  w.engine.adjust({ ...dog, volume: 2 }); assert.equal(w.engine.gainOf('perro'), null);
});

test('no se toca la sesión de audio si ya está como debe: en iOS produce un corte', async () => {
  const w = world(); let writes = 0, type = 'auto';
  Object.defineProperty(w.session, 'type', { get: () => type, set: (v) => { type = v; writes++; } });
  await w.engine.unlock(); await w.engine.unlock(); await w.engine.unlock();
  assert.equal(writes, 1);
});

// Reproduce los sonidos. Usa Web Audio y, si iOS lo deja mudo, pasa a <audio>.
import { sliceChannels, loopChannels, encodeWav, peaks } from './pcm.js';
import { loopRegion, padGain } from './pad.js';

const FADE = 0.025;       // segundos: lo justo para que no haga «clic» al cortar
const CHECK = 1200;       // ms para que el reloj de audio demuestre que avanza (los auriculares sin cable tardan)
const FRAMES = 30;        // valores por segundo del nivel en modo compatible

const channelsOf = (buffer) => Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));

export function createEngine({
  Context = globalThis.AudioContext ?? globalThis.webkitAudioContext,
  Element = () => new Audio(),
  session = globalThis.navigator?.audioSession,
  later = (fn, ms) => setTimeout(fn, ms),
  toUrl = (bytes) => URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })),
  freeUrl = (url) => URL.revokeObjectURL(url),
  onStuck = () => {}, onChange = () => {},
} = {}) {
  let ctx, graph, stale = false, failures = 0, tail = 0;
  let mode = 'web', mix = false, recording = false, volume = 1;
  const voices = new Map();      // id del botón → lo que suena
  const loops = new WeakMap();   // sonido → bucle ya fundido
  const files = new Map();       // id del botón → WAV para el modo compatible

  function setSession() {
    const type = recording ? 'play-and-record' : mix ? 'ambient' : 'playback';
    if (session && session.type !== type) try { session.type = type; } catch { /* iOS antiguo */ }
  }

  function open() {
    forget();
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    ctx = new Context({ latencyHint: 'interactive' });
    const master = ctx.createGain(), limiter = ctx.createDynamicsCompressor(), trim = ctx.createGain(), analyser = ctx.createAnalyser();
    limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.15;
    trim.gain.value = 0.82; // el compresor del navegador sube el volumen por su cuenta: se le quita
    master.gain.value = volume ** 2;
    analyser.fftSize = 1024;
    master.connect(limiter); limiter.connect(trim); trim.connect(analyser); analyser.connect(ctx.destination);
    graph = { master, analyser, samples: new Float32Array(1024) };
    stale = false;
  }

  /** Hay que llamarla dentro de un toque: es la única ocasión en que iOS deja despertar el audio. */
  function unlock() {
    if (mode !== 'web') { setSession(); return Promise.resolve(); }
    setSession();
    if (!ctx || stale || ctx.state === 'closed') open();
    return ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {});
  }

  const alive = () => ctx?.state === 'running' && !stale;

  function forget() { voices.clear(); onChange(); }
  function finish(voice) { if (voices.get(voice.id) === voice) { voices.delete(voice.id); onChange(); } }

  function loopOf(pad, buffer) {
    const region = loopRegion(pad, buffer.duration), key = `${region.start}/${region.end}/${region.fade}`;
    const known = loops.get(buffer);
    if (known?.key === key) return known.channels;
    const channels = loopChannels(channelsOf(buffer), buffer.sampleRate, region);
    loops.set(buffer, { key, channels });
    return channels;
  }

  const rangeOf = (pad, buffer) => {
    const start = Math.min(pad.start, Math.max(0, buffer.duration - 0.05));
    return { start, length: Math.max(0.05, Math.min(pad.end ?? buffer.duration, buffer.duration) - start) };
  };

  function play(pad, buffer) {
    stop(pad.id);
    const voice = mode === 'web' ? playWeb(pad, buffer) : playElement(pad, buffer);
    voices.set(pad.id, voice);
    onChange();
  }

  function playWeb(pad, buffer) {
    if (!ctx) open();
    const source = ctx.createBufferSource(), gain = ctx.createGain(), at = ctx.currentTime;
    gain.gain.value = padGain(pad);
    source.connect(gain); gain.connect(graph.master);
    const voice = { id: pad.id, loop: pad.loop, at, ctx, source, gain };
    if (pad.loop) {
      const channels = loopOf(pad, buffer), looped = ctx.createBuffer(channels.length, channels[0].length, buffer.sampleRate);
      channels.forEach((ch, c) => looped.getChannelData(c).set(ch));
      source.buffer = looped; source.loop = true; voice.length = looped.duration;
      source.start(at, 0);
    } else {
      const { start, length } = rangeOf(pad, buffer);
      source.buffer = buffer; voice.length = length;
      if (start + length < buffer.duration - 0.01) { // recortado por el final: se apaga sin «clic»
        gain.gain.setValueAtTime(padGain(pad), at + Math.max(0, length - 0.015));
        gain.gain.linearRampToValueAtTime(0, at + length);
        gain.gain.value = padGain(pad);
      }
      source.start(at, start, length);
    }
    source.onended = () => finish(voice);
    later(() => check(voice), CHECK);
    return voice;
  }

  /** iOS puede decir que el audio está en marcha y tenerlo congelado. El reloj no miente. */
  function check(voice) {
    if (voice.ctx !== ctx || mode !== 'web' || stale) return;
    if (ctx.currentTime - voice.at > 0.05) { failures = 0; return; }
    stale = true;
    if (++failures >= 2) mode = 'element';
    forget();
    onStuck(mode);
  }

  function playElement(pad, buffer) {
    const key = [pad.start, pad.end, pad.loop, pad.seam, padGain(pad), buffer.length].join('/');
    let file = files.get(pad.id);
    if (file?.key !== key) {
      if (file) freeUrl(file.url);
      const { start, length } = rangeOf(pad, buffer), gain = padGain(pad);
      const channels = (pad.loop ? loopOf(pad, buffer) : sliceChannels(channelsOf(buffer), buffer.sampleRate, start, start + length)).map((ch) => ch.map((v) => Math.tanh(v * gain)));
      const seconds = channels[0].length / buffer.sampleRate;
      file = { key, url: toUrl(encodeWav(channels, buffer.sampleRate)), seconds, levels: peaks(channels, Math.ceil(seconds * FRAMES)) };
      files.set(pad.id, file);
    }
    const element = Element(), voice = { id: pad.id, loop: pad.loop, length: file.seconds, levels: file.levels, element };
    element.src = file.url; element.loop = pad.loop; element.volume = volume ** 2;
    element.onended = () => finish(voice);
    element.play()?.catch?.(() => finish(voice));
    return voice;
  }

  function silence(voice, fade) {
    if (voice.element) { voice.element.pause(); voice.element.onended = null; return; }
    const { gain, source } = voice, now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0, now + fade);
    try { source.stop(now + fade + 0.01); } catch { /* ya había acabado */ }
    tail = Math.max(tail, now + fade);
  }

  function stop(id, fade = FADE) {
    const voice = voices.get(id);
    if (!voice) return;
    voices.delete(id); silence(voice, fade); onChange();
  }

  function stopAll(fade = FADE) {
    const all = [...voices.values()];
    voices.clear(); all.forEach((v) => silence(v, fade)); onChange();
  }

  /** Aplica el volumen de un botón a lo que ya está sonando. */
  function adjust(pad) {
    const gain = voices.get(pad.id)?.gain;
    if (gain) gain.gain.value = padGain(pad);
  }

  const elapsed = (voice) => {
    const t = voice.element ? voice.element.currentTime : ctx.currentTime - voice.at;
    return voice.loop ? t % voice.length : Math.min(t, voice.length);
  };

  /** Pico de lo que está sonando ahora mismo, de 0 a 1. */
  function level() {
    if (mode === 'element') return Math.min(1, [...voices.values()].reduce((max, v) => Math.max(max, v.levels[Math.floor(elapsed(v) * FRAMES)] ?? 0), 0) * volume ** 2);
    if (!graph || (!voices.size && ctx.currentTime >= tail)) return 0;
    graph.analyser.getFloatTimeDomainData(graph.samples);
    return Math.min(1, graph.samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0));
  }

  /** Empezar de cero en el próximo toque. */
  function reset() { stopAll(); failures = 0; stale = Boolean(ctx); }

  /** Al volver a la app iOS puede haber dormido el audio aunque diga lo contrario. */
  function returned() {
    if (!ctx || mode !== 'web') return;
    if (!voices.size) { stale = true; return; }
    const before = ctx.currentTime;
    later(() => { if (ctx.currentTime - before < 0.05) { stale = true; forget(); } }, 300);
  }

  return {
    unlock, play, stop, stopAll, adjust, level, returned, reset,
    gainOf: (id) => voices.get(id)?.gain?.gain.value ?? null,
    isPlaying: (id) => voices.has(id),
    progress(id) { const v = voices.get(id); return v ? { elapsed: elapsed(v), length: v.length, loop: v.loop } : null; },
    get playing() { return [...voices.keys()]; },
    /** ¿Puede sonar algo ya, al apoyar el dedo, sin despertar nada? */
    get instant() { return mode === 'web' && alive(); },
    get mode() { return mode; },
    set mode(value) { if (value === mode) return; stopAll(); mode = value; failures = 0; },
    get mix() { return mix; },
    set mix(value) { mix = value; setSession(); },
    set recording(value) { recording = value; setSession(); if (!value) stale = Boolean(ctx); },
    get volume() { return volume; },
    set volume(value) {
      volume = Math.min(1, Math.max(0, value));
      if (graph) graph.master.gain.value = volume ** 2;
      for (const v of voices.values()) if (v.element) v.element.volume = volume ** 2;
    },
  };
}

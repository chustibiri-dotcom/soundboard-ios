// Cálculos sobre muestras de audio. Sin navegador: solo números.
// Un «audio» es una lista de canales, cada uno un Float32Array.

const fromDb = (db) => 10 ** (db / 20);

function peakOf(channels) {
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > peak) peak = a; }
  return peak;
}

/** Dónde empieza y acaba lo que se oye, en segundos. El umbral es relativo al pico. */
export function findBounds(channels, sampleRate, { thresholdDb = -45, preroll = 0.005, postroll = 0.08 } = {}) {
  const length = channels[0].length;
  const whole = { start: 0, end: length / sampleRate };
  const threshold = peakOf(channels) * fromDb(thresholdDb);
  if (threshold <= 0) return whole;
  let first = length, last = -1;
  for (const ch of channels) {
    let i = 0; while (i < first && Math.abs(ch[i]) < threshold) i++;
    if (i < first) first = i;
    let j = length - 1; while (j > last && Math.abs(ch[j]) < threshold) j--;
    if (j > last) last = j;
  }
  return {
    start: Math.max(0, first / sampleRate - preroll),
    end: Math.min(whole.end, (last + 1) / sampleRate + postroll),
  };
}

// Filtro K de ITU-R BS.1770, calculado para cualquier frecuencia de muestreo.
function kWeighting(sampleRate) {
  const shelf = (() => {
    const K = Math.tan((Math.PI * 1681.974450955533) / sampleRate), Q = 0.7071752369554196;
    const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416;
    const a0 = 1 + K / Q + K * K;
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  })();
  const highpass = (() => {
    const K = Math.tan((Math.PI * 38.13547087602444) / sampleRate), Q = 0.5003270373238773;
    const a0 = 1 + K / Q + K * K;
    return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  })();
  return [shelf, highpass];
}

/** Volumen percibido (LUFS) del momento más fuerte, en ventanas de 400 ms. */
export function loudness(channels, sampleRate) {
  const hop = Math.round(sampleRate * 0.1);
  const length = channels[0].length;
  const blocks = new Float64Array(Math.ceil(length / hop) + 3); // energía por cada 100 ms
  const [[b0, b1, b2, a1, a2], [c0, c1, c2, d1, d2]] = kWeighting(sampleRate);
  const weight = channels.length === 1 ? 2 : 1; // el mono sale por los dos altavoces
  for (const ch of channels) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = 0; i < length; i++) {
      const x = ch[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      const z = c0 * y + c1 * y1 + c2 * y2 - d1 * z1 - d2 * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      blocks[(i / hop) | 0] += weight * z * z;
    }
  }
  let loudest = 0;
  for (let i = 0; i + 3 < blocks.length; i++) loudest = Math.max(loudest, blocks[i] + blocks[i + 1] + blocks[i + 2] + blocks[i + 3]);
  return loudest > 1e-12 ? -0.691 + 10 * Math.log10(loudest / (4 * hop)) : -Infinity;
}

/** Ganancia que deja el sonido al volumen común sin pasarse de pico. */
export function normalGain(channels, sampleRate, { target = -16, ceilingDb = 2, max = 8 } = {}) {
  const level = loudness(channels, sampleRate);
  if (!Number.isFinite(level)) return 1;
  return Math.min(fromDb(target - level), fromDb(ceilingDb) / peakOf(channels), max);
}

export function sliceChannels(channels, sampleRate, start, end) {
  const from = Math.max(0, Math.round(start * sampleRate));
  const to = Math.max(from + 1, Math.round(end * sampleRate));
  return channels.map((ch) => ch.slice(from, to));
}

/** Convierte un sonido en un bucle sin corte: funde el final sobre el principio. */
export function loopChannels(channels, sampleRate, { start = 0, end = channels[0].length / sampleRate, fade = 0.5 } = {}) {
  return sliceChannels(channels, sampleRate, start, end).map((ch) => {
    const n = ch.length;
    const f = Math.min(Math.round(fade * sampleRate), Math.floor(n / 3));
    const out = ch.slice(0, n - f);
    for (let i = 0; i < f; i++) {
      const t = ((i / f) * Math.PI) / 2;
      out[i] = ch[i] * Math.sin(t) + ch[n - f + i] * Math.cos(t);
    }
    return out;
  });
}

/** WAV PCM de 16 bits. */
export function encodeWav(channels, sampleRate) {
  const frames = channels[0].length, size = frames * channels.length * 2;
  const buffer = new ArrayBuffer(44 + size), v = new DataView(buffer);
  const ascii = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ascii(0, 'RIFF'); v.setUint32(4, 36 + size, true); ascii(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels.length, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * channels.length * 2, true);
  v.setUint16(32, channels.length * 2, true); v.setUint16(34, 16, true);
  ascii(36, 'data'); v.setUint32(40, size, true);
  let o = 44;
  for (let i = 0; i < frames; i++) for (const ch of channels) {
    const s = Math.max(-1, Math.min(1, ch[i]));
    v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true); o += 2;
  }
  return buffer;
}

/** Máximo de cada tramo, para dibujar la onda. */
export function peaks(channels, buckets) {
  const out = new Float32Array(buckets), n = channels[0].length;
  for (const ch of channels) for (let i = 0; i < n; i++) {
    const b = Math.min(buckets - 1, Math.floor((i * buckets) / n)), a = Math.abs(ch[i]);
    if (a > out[b]) out[b] = a;
  }
  return out;
}

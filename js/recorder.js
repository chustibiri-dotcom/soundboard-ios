// Graba con el micrófono y devuelve el sonido en WAV, que abre cualquier dispositivo.
import { encodeWav, sliceChannels, findBounds } from './pcm.js';
import { decodeAudio } from './sounds.js';

export const LIMIT = 60; // segundos

export async function startRecording({ onLevel }) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (error) {
    throw new Error(error.name === 'NotAllowedError' ? 'No hay permiso para usar el micrófono. Actívalo en los ajustes del navegador y vuelve a probar.' : 'No encuentro ningún micrófono.');
  }
  const recorder = new MediaRecorder(stream), chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const context = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(), analyser = context.createAnalyser(), samples = new Float32Array(1024);
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  context.resume().catch(() => {});
  const started = performance.now();
  let frame = requestAnimationFrame(function draw() {
    analyser.getFloatTimeDomainData(samples);
    onLevel(samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0), (performance.now() - started) / 1000);
    frame = requestAnimationFrame(draw);
  });
  recorder.start();

  function release() {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach((track) => track.stop());
    context.close().catch(() => {});
  }

  return {
    cancel() { recorder.onstop = null; if (recorder.state !== 'inactive') recorder.stop(); release(); },
    /** @returns {Promise<{bytes: ArrayBuffer, mime: string}>} */
    async stop() {
      const blob = await new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType })); recorder.stop(); });
      release();
      const buffer = await decodeAudio(await blob.arrayBuffer());
      const channels = [buffer.getChannelData(0)], { start, end } = findBounds(channels, buffer.sampleRate);
      return { bytes: encodeWav(sliceChannels(channels, buffer.sampleRate, start, end), buffer.sampleRate), mime: 'audio/wav' };
    },
  };
}

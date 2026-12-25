// Escuchar un resultado antes de añadirlo. Uno cada vez, sin descargarlo entero.
export function createPreview({ Element = () => new Audio(), onError = () => {} } = {}) {
  let audio = null, id = null, tell = () => {};

  function stop() {
    if (!audio) return;
    audio.pause(); audio.removeAttribute?.('src');
    audio = null; id = null; tell('');
  }

  /** `onstate` recibe 'wait', 'on' o ''. Hay que llamarla dentro de un toque. */
  function toggle(soundId, url, onstate) {
    if (id === soundId) { stop(); return; }
    stop();
    const mine = Element();
    audio = mine; id = soundId; tell = onstate;
    const failed = () => { if (audio === mine) { stop(); onError(); } };
    mine.onplaying = () => { if (audio === mine) onstate('on'); };
    mine.onended = () => { if (audio === mine) stop(); };
    mine.onerror = failed;
    mine.src = url;
    onstate('wait');
    mine.play()?.catch?.((error) => { if (error.name !== 'AbortError') failed(); });
  }

  return { toggle, stop };
}

// Cuándo un toque lanza un sonido.
// Lo ideal es al apoyar el dedo. Pero iOS solo deja despertar el audio al soltarlo, y si
// la pantalla se desplaza hay que esperar a saber si era un toque o un deslizamiento.
const SLACK = 10; // píxeles que puede moverse el dedo sin dejar de ser un toque
const ECHO = 700; // ms en los que llega el clic que el navegador inventa después de cada toque

export function createPresses({ instant, scrolls, unlock, launch, clock = () => performance.now() }) {
  const waiting = new Map();  // dedo → botón
  const released = new Map(); // botón → cuándo se soltó
  return {
    down(id, { x, y, pointerId }) {
      if (instant() && !scrolls()) launch(id); else waiting.set(pointerId, { id, x, y });
    },
    up(id, { x, y, pointerId }) {
      released.set(id, clock());
      const start = waiting.get(pointerId);
      waiting.delete(pointerId);
      if (!start || start.id !== id || Math.hypot(x - start.x, y - start.y) > SLACK) return;
      unlock(); launch(id);
    },
    cancel({ pointerId }) { waiting.delete(pointerId); },
    /** Teclado y VoiceOver llegan como un clic sin dedo delante. */
    click(id) {
      const echo = clock() - (released.get(id) ?? -Infinity) < ECHO;
      released.delete(id);
      if (!echo) { unlock(); launch(id); }
    },
  };
}

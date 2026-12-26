// Las versiones de lo que se acaba de crear: se oyen y se comparan, y en Mis sonidos está solo la que esté marcada.
import { h } from './dom.js';
import { toast } from './toast.js';

/** `onchoose()`: se ha marcado otra, o ha cambiado la que hay. */
export function createVersions(app, { onchoose }) {
  const list = [], strip = h('div', { class: 'scroll', role: 'group', 'aria-label': 'Versiones' }), note = h('p', { class: 'hint grow', role: 'status' });
  let now = -1, work = Promise.resolve();

  /** La marcada, tal como está ahora en el tablero: se le puede haber cambiado el nombre. */
  const chosen = () => (list[now] ? app.board.get(list[now].pad.id) ?? list[now].pad : null);

  /** Una frase se enseña entera, mientras no se le haya puesto otro nombre. */
  const label = () => { const { pad, said } = list[now], { name } = chosen(); return said && name === pad.name ? said : name; };

  function paint() {
    strip.replaceChildren(...['Ninguna', ...list.map((_, i) => `Versión ${i + 1}`)].map((name, i) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(i - 1 === now), onclick: () => { app.engine.unlock(); choose(i - 1); } }, name)));
    note.textContent = now < 0 ? 'No se queda ninguna.' : `Está en Mis sonidos: «${label()}».`;
    requestAnimationFrame(() => { strip.scrollLeft = strip.scrollWidth; });
    onchoose();
  }

  /** Pone la marcada y quita las demás. El sonido de las quitadas sigue guardado hasta la próxima vez que se abre la app: por eso se puede volver. */
  async function arrange() {
    for (const [i, v] of list.entries()) {
      if (i !== now && !v.back && app.board.get(v.pad.id)) v.back = await app.remove(v.pad.id);
      else if (i === now && v.back) { await v.back(); v.back = null; }
    }
  }
  function choose(i) {
    now = i; paint(); const version = list[i];
    work = work.then(arrange).then(() => { if (version && list[now] === version) app.player.launch(version.pad.id); }).catch((error) => toast(error.message)); // de una en una, aunque se toque deprisa
  }

  return {
    strip, note, get any() { return list.length > 0; }, get pad() { return chosen(); },
    /** Acaba de llegar: suena y sustituye a la anterior. `said`: lo que dice, si es una frase. */
    add(pad, said) { list.push({ pad, said, back: null }); choose(list.length - 1); },
    /** Se ha podido cambiar o eliminar en su hoja. */
    check() { if (now >= 0 && !app.board.get(list[now].pad.id)) { list.splice(now, 1); now = -1; } paint(); },
  };
}

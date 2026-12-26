// Une las piezas y arranca la botonera.
import * as banks from './banks.js';
import { createBoard, FAVORITES, MINE } from './board.js';
import { createEngine } from './engine.js';
import { createSounds } from './sounds.js';
import { createPlayer } from './player.js';
import { createImporter } from './importer.js';
import { createVenice } from './venice.js';
import { createAi } from './ai.js';
import { createMaker } from './maker.js';
import { createFinder } from './finder.js';
import { createPreview } from './preview.js';
import { openStore, openSettings as loadSettings } from './store.js';
import { registerWorker, saveForOffline } from './offline.js';
import { createGrid } from './ui/grid.js';
import { createDisplay } from './ui/display.js';
import { openAdd } from './ui/add.js';
import { openEdit } from './ui/edit.js';
import { openSettings } from './ui/settings.js';
import { toast } from './ui/toast.js';
import { $, h, glyph, press, dragAnywhere } from './ui/dom.js';

const settings = loadSettings({ volume: 90, size: 'm', solo: false, mix: false, awake: true, compatible: false, models: {}, language: 'es', accents: {}, voices: {}, venice: '', freesound: '', installHint: true });
const external = !document.querySelector('meta[name=botonera-vista-previa]'); // la vista previa no puede salir a internet

const json = async (file) => { const r = await fetch(file); if (!r.ok) throw new Error(file); return r.json(); };
const loadIndex = () => json('biblioteca/indice.json');

const [catalog, store, sprite] = await Promise.all([json('catalogo.json'), openStore(), fetch('iconos/sprite.svg').then((r) => r.text())]);
$('#icons').innerHTML = sprite; // archivo propio de la app
const board = createBoard({ catalog, store, state: store.saved.state, mine: store.saved.pads });

const engine = createEngine({
  onChange: () => display?.refresh(),
  onStuck: (mode) => toast(mode === 'element' ? 'El audio de este dispositivo falla. He puesto el modo compatible: toca otra vez.' : 'El sonido se había dormido. Toca otra vez.'),
});
const sounds = createSounds({ store });
const importer = createImporter({ board, store, onReady: sounds.keep });
const venice = createVenice({ getKey: () => settings.get('venice') });
const ai = createAi({ venice });
const maker = createMaker({ venice, ai, board, importer, onChange: (id) => grid?.paintMaking(id) });
const finder = createFinder({ loadIndex, getKey: () => settings.get('freesound'), external });
const preview = createPreview({ onError: () => toast('No he podido reproducir este sonido.') });
const player = createPlayer({
  engine, sounds, get: board.get, solo: () => settings.get('solo'),
  onError: (error, pad) => toast(`No he podido cargar «${pad.name}».`), onBusy: (pad) => toast(`«${pad.name}» todavía se está creando.`),
});

const app = {
  board, store, settings, engine, sounds, player, importer, venice, ai, maker, finder, preview, banks, catalog, external, offlineFiles: [],
  refresh() { grid.render(); display.refresh(); },
  show: (tab, options) => grid.show(tab, options),
  edit: (id, options) => openEdit(app, id, options),
  again: (made) => openAdd(app, 'crear', { again: made }),
  settingsSheet: (focus) => openSettings(app, focus),
  /** Un sonido propio acaba de entrar: se enseña dónde ha quedado, salvo que ya se esté en otra cosa. */
  added(pad, { show = true } = {}) { if (show) grid.show(MINE, { highlight: pad.id }); else grid.render(); display.refresh(); navigator.storage?.persist?.().catch(() => {}); if (!store.persistent) toast('Este navegador no deja guardar: al cerrar se perderán tus sonidos.'); },
  async remove(id) {
    engine.stop(id);
    const undo = await board.remove(id);
    app.refresh();
    return async () => { await undo(); app.refresh(); };
  },
  apply(key) {
    if (key === 'size') { document.documentElement.dataset.size = settings.get('size'); grid?.measure(); }
    if (key === 'mix') engine.mix = settings.get('mix');
    if (key === 'compatible') engine.mode = settings.get('compatible') ? 'element' : 'web';
    if (key === 'awake') keepAwake();
  },
};

let grid, display;
const NOTE = 'Toca o arrastra un botón';
grid = createGrid({
  board, engine, player, maker,
  onEdit: (id) => app.edit(id), onAdd: (way) => openAdd(app, way), onShow: (pads) => sounds.warm(pads), onNote: (editing) => display?.note(editing ? NOTE : ''),
});
display = createDisplay({ engine, get: board.get, padElement: grid.element });
for (const key of ['size', 'mix', 'compatible']) app.apply(key);
grid.show(FAVORITES);
display.refresh();

// Carcasa: volumen, parar, añadir, editar y ajustes
const volume = $('#volume');
function setVolume(value) {
  engine.volume = value / 100;
  volume.style.setProperty('--v', `${value}%`);
  volume.parentElement.classList.toggle('low', value < 30);
}
volume.value = settings.get('volume'); setVolume(settings.get('volume'));
volume.addEventListener('input', () => setVolume(Number(volume.value)));
volume.addEventListener('change', () => settings.set('volume', Number(volume.value)));
dragAnywhere(volume.parentElement, volume);

const stop = $('#stop');
let holding = 0, faded = false;
stop.addEventListener('pointerdown', () => { faded = false; holding = setTimeout(() => { faded = true; player.stopAll(3); display.note('Apagando poco a poco…'); setTimeout(() => display.note(grid.editing ? NOTE : ''), 1500); }, 450); });
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) stop.addEventListener(type, () => clearTimeout(holding));
stop.addEventListener('click', () => { if (!faded) player.stopAll(); faded = false; preview.stop(); });
stop.addEventListener('contextmenu', (e) => e.preventDefault());

$('#add').addEventListener('click', () => openAdd(app));
$('#settings').addEventListener('click', () => openSettings(app));
const edit = $('#edit');
edit.addEventListener('click', () => { const on = !grid.editing; edit.textContent = on ? 'Listo' : 'Editar'; press(edit, on); grid.setEditing(on); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('dialog[open]')) player.stopAll(); });

// Cualquier toque en la app deja el audio despierto: así el siguiente botón responde al instante.
document.addEventListener('click', () => { if (!engine.instant) engine.unlock(); keepAwake(); }, true);

let lock = null;
async function keepAwake() {
  if (!settings.get('awake')) { lock?.release().catch(() => {}); lock = null; return; }
  if (!external || lock || document.hidden || !navigator.wakeLock) return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { engine.returned(); keepAwake(); } });
keepAwake();

// En Safari, los sonidos guardados no pasan a la app instalada: conviene instalar antes de añadir.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (external && apple && !navigator.standalone && settings.get('installHint')) {
  const hint = h('div', { class: 'install' }, h('p', null, 'Ponla como app antes de añadir sonidos: toca Compartir ', glyph('share'), ' y «Añadir a pantalla de inicio».'),
    h('button', { type: 'button', 'aria-label': 'Cerrar aviso', onclick: () => { hint.remove(); settings.set('installHint', false); grid.measure(); } }, glyph('close')));
  $('.top').append(hint);
}

// Lo que puede esperar: sonidos a medias, limpieza y guardarlo todo para usar sin conexión.
if (settings.get('venice')) maker.resume().then((all) => { if (all.length) app.refresh(); for (const r of all) if (r.status === 'rejected') toast(r.reason.message); });
store.sweep(board.mine().map((p) => p.id)).catch(() => {});
if (store.lost) toast('No he podido abrir tus sonidos guardados.', { action: 'Reintentar', onaction: () => location.reload(), ms: 20000 });
document.documentElement.dataset.ready = '';
if (external && await registerWorker()) {
  const index = await loadIndex().catch(() => null);
  app.offlineFiles = [...catalog.pads.map((p) => p.file), ...(index?.sounds ?? []).map((s) => index.sources[s[2]].base + s[3])];
  const start = () => saveForOffline(app.offlineFiles).catch(() => {});
  setTimeout(start, 4000);
}

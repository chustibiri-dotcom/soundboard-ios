// Qué botones se ven, en qué orden y con qué cambios.
// Los sonidos de serie no se tocan nunca: solo se guardan los cambios que hace el usuario.
import { makePad } from './pad.js';
import { normalize } from './translate.js';
import { iconLabel } from './icons.js';

export const FAVORITES = 'favoritos';
export const MINE = 'mios';

const strings = (value) => (Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === 'string'))] : []);
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function cleanState(raw) {
  const s = isObject(raw) ? raw : {};
  return {
    favorites: Array.isArray(s.favorites) ? strings(s.favorites) : null,
    order: Object.fromEntries(Object.entries(isObject(s.order) ? s.order : {}).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, strings(v)])),
    edits: Object.fromEntries(Object.entries(isObject(s.edits) ? s.edits : {}).filter(([, v]) => isObject(v))),
    hidden: strings(s.hidden),
  };
}

/** @param store guarda los cambios: { saveState(state), putPad(pad), deletePad(id) } */
export function createBoard({ catalog, store, state: saved, mine = [] }) {
  const builtIn = new Map(catalog.pads.map((p) => [p.id, makePad({ ...p, kind: 'serie' })]));
  const own = new Map(mine.map((p) => [p.id, makePad(p)]));
  const state = cleanState(saved);

  const saveState = () => store.saveState(state);
  const get = (id) => {
    if (own.has(id)) return own.get(id);
    if (!builtIn.has(id) || state.hidden.includes(id)) return undefined;
    return state.edits[id] ? makePad({ ...builtIn.get(id), ...state.edits[id], id, kind: 'serie' }) : builtIn.get(id);
  };
  const favorites = () => state.favorites ?? catalog.favorites;

  function pads(tab) {
    if (tab === FAVORITES) return favorites().map(get).filter(Boolean);
    const ids = tab === MINE ? [...own.values()].sort((a, b) => a.created - b.created).map((p) => p.id) : catalog.pads.filter((p) => p.tab === tab).map((p) => p.id);
    const first = (state.order[tab] ?? []).filter((id) => ids.includes(id));
    return [...first, ...ids.filter((id) => !first.includes(id))].map(get).filter(Boolean);
  }

  async function toggleFavorite(id) {
    const list = favorites(), marked = !list.includes(id);
    state.favorites = marked ? [...list, id] : list.filter((f) => f !== id);
    await saveState();
    return marked;
  }

  async function arrange(tab, ids) {
    // Los que no están a la vista (quitados) conservan su sitio al final por si se recuperan.
    const rest = (tab === FAVORITES ? favorites() : state.order[tab] ?? []).filter((id) => !ids.includes(id));
    if (tab === FAVORITES) state.favorites = [...ids, ...rest]; else state.order[tab] = [...ids, ...rest];
    await saveState();
  }

  async function add(raw, { favorite = false } = {}) {
    const pad = makePad({ created: Date.now(), ...raw });
    own.set(pad.id, pad);
    await store.putPad(pad);
    state.order[MINE] = [...(state.order[MINE] ?? pads(MINE).map((p) => p.id)).filter((id) => id !== pad.id), pad.id];
    if (favorite && !favorites().includes(pad.id)) state.favorites = [...favorites(), pad.id];
    await saveState();
    return pad;
  }

  async function edit(id, changes) {
    if (own.has(id)) {
      own.set(id, makePad({ ...own.get(id), ...changes, id }));
      await store.putPad(own.get(id));
    } else if (builtIn.has(id)) {
      state.edits[id] = { ...state.edits[id], ...changes };
      await saveState();
    }
    return get(id);
  }

  async function reset(id) { delete state.edits[id]; await saveState(); return get(id); }

  /** Quita un botón y devuelve la función que lo deshace. */
  async function remove(id) {
    if (own.has(id)) {
      const pad = own.get(id);
      own.delete(id);
      await store.deletePad(id);
      return async () => { own.set(id, pad); await store.putPad(pad); };
    }
    state.hidden = [...state.hidden, id];
    await saveState();
    return async () => { state.hidden = state.hidden.filter((h) => h !== id); await saveState(); };
  }

  async function restoreHidden() { state.hidden = []; await saveState(); }

  /** Suma lo que trae una copia sin pisar lo que ya hay. Devuelve cuántos sonidos nuevos entran. */
  async function merge({ pads: incoming, state: raw }) {
    const theirs = cleanState(raw), fresh = incoming.filter((p) => !own.has(p.id));
    for (const pad of fresh) { own.set(pad.id, makePad(pad)); await store.putPad(own.get(pad.id)); }
    const union = (a, b) => [...new Set([...(a ?? []), ...(b ?? [])])];
    if (theirs.favorites) state.favorites = union(state.favorites, theirs.favorites);
    for (const tab of Object.keys(theirs.order)) state.order[tab] = union(state.order[tab], theirs.order[tab]);
    state.edits = { ...theirs.edits, ...state.edits };
    state.hidden = union(state.hidden, theirs.hidden);
    await saveState();
    return fresh.length;
  }

  function find(query) {
    const words = normalize(query).split(' ').filter(Boolean);
    if (!words.length) return [];
    const all = [...builtIn.keys(), ...own.keys()].map(get).filter(Boolean);
    return all.filter((pad) => {
      const name = normalize(`${pad.name} ${iconLabel(pad.icon)}`).split(' ');
      return words.every((w) => name.some((n) => n.startsWith(w) || (w.length > 3 && n.startsWith(w.replace(/e?s$/, '')))));
    });
  }

  return {
    tabs: () => [{ id: FAVORITES, name: 'Favoritos' }, ...catalog.tabs.map(({ id, name }) => ({ id, name })), { id: MINE, name: 'Mis sonidos' }],
    pads, get, find, add, edit, reset, remove, arrange, restoreHidden, toggleFavorite, merge,
    isFavorite: (id) => favorites().includes(id), isEdited: (id) => Boolean(state.edits[id]),
    hiddenCount: () => state.hidden.filter((id) => builtIn.has(id)).length,
    mine: () => pads(MINE), snapshot: () => structuredClone(state),
  };
}

// Buscadores de bancos de sonidos. Todos devuelven { sounds, more } con el mismo formato:
// { id, bank, title, duration, author, license: { label, url }, page, audio }

export class BankError extends Error {
  /** @param {'key'|'limit'|'server'|'network'} kind */
  constructor(kind, message) { super(message); this.name = 'BankError'; this.kind = kind; }
}

const SHORT = 20, LONG = 180; // segundos

async function getJson(url, { fetch = globalThis.fetch, signal } = {}) {
  let response;
  try { response = await fetch(url, { signal }); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new BankError('network', 'No se ha podido conectar con este banco.');
  }
  if (response.ok) return response.json();
  if (response.status === 401 || response.status === 403) throw new BankError('key', 'El banco no acepta la clave.');
  if (response.status === 429) throw new BankError('limit', 'Se han agotado las búsquedas de hoy en este banco.');
  throw busy();
}

const busy = () => new BankError('server', 'El banco de sonidos no responde ahora mismo.');

/** Solo direcciones https; lo demás (javascript:, data:…) se descarta. */
function https(url) {
  try { const u = new URL(String(url).replace(/^http:/, 'https:')); return u.protocol === 'https:' ? u.href : null; }
  catch { return null; }
}

const tidyTitle = (title) => (title ?? '').replace(/\.(wav|mp3|ogg|oga|opus|flac|aiff?|m4a|webm)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || 'Sin título';

const plainText = (html) => html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' })[e] ?? "'").trim();

/** Nombre corto de una licencia a partir de su dirección. */
export function license(url, fallback) {
  const u = url ? https(url) : null;
  let label = fallback || 'Licencia sin indicar';
  const cc = u && /creativecommons\.org\/licenses\/([a-z+-]+)/i.exec(u);
  if (u && /publicdomain\/zero/.test(u)) label = 'CC0';
  else if (u && /publicdomain\/mark/.test(u)) label = 'Dominio público';
  else if (cc) label = /sampling/i.test(cc[1]) ? 'Sampling+' : `CC ${cc[1].toUpperCase()}`;
  return { label, url: u };
}

// Los bancos exigen que coincidan todas las palabras. Si no hay nada, se quitan de una en una por el final.
async function relaxing(query, retries, run) {
  const words = query.split(' ');
  for (let dropped = 0; ; dropped++) {
    const found = await run(words.slice(0, words.length - dropped).join(' '));
    if (found.sounds.length || dropped >= retries || words.length - dropped <= 1) return found;
  }
}

export function searchFreesound(query, { key, page = 1, long = false, fetch, signal } = {}) {
  return relaxing(query, page === 1 ? 2 : 0, async (q) => {
    const url = new URL('https://freesound.org/apiv2/search/');
    url.search = new URLSearchParams({
      query: q, page, page_size: 20, token: key,
      filter: `duration:[${long ? `${SHORT} TO ${LONG}` : `0.05 TO ${SHORT}`}] is_explicit:false`,
      fields: 'id,name,duration,username,license,url,previews',
    });
    const data = await getJson(url, { fetch, signal });
    return {
      more: Boolean(data.next),
      sounds: (data.results ?? []).map((s) => ({
        id: `freesound:${s.id}`, bank: 'Freesound', title: tidyTitle(s.name), duration: s.duration ?? null, author: s.username || 'Anónimo',
        license: license(s.license), page: https(s.url), audio: https(s.previews?.['preview-hq-mp3']),
      })).filter((s) => s.audio),
    };
  });
}

/** Freesound a través de Openverse: no pide clave, pero deja muy pocas búsquedas al día. */
export async function searchOpenverse(query, { page = 1, long = false, fetch, signal } = {}) {
  const url = new URL('https://api.openverse.org/v1/audio/');
  url.search = new URLSearchParams({ q: query, source: 'freesound', length: long ? 'short' : 'shortest', page, page_size: 20 });
  const data = await getJson(url, { fetch, signal });
  const names = { cc0: 'CC0', pdm: 'Dominio público' };
  return {
    more: (data.page_count ?? 0) > page,
    sounds: (data.results ?? []).map((s) => ({
      id: `openverse:${s.id}`, bank: 'Freesound', title: tidyTitle(s.title), duration: s.duration ? s.duration / 1000 : null, author: s.creator || 'Anónimo',
      license: license(s.license_url, names[s.license] ?? (s.license && `CC ${s.license.toUpperCase()}`)), page: https(s.foreign_landing_url), audio: https(s.url),
    })).filter((s) => s.audio),
  };
}

export function searchCommons(query, { page = 1, long = false, fetch, signal } = {}) {
  const size = 40;
  return relaxing(query, page === 1 ? 2 : 0, async (q) => {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.search = new URLSearchParams({
      action: 'query', format: 'json', formatversion: 2, origin: '*',
      generator: 'search', gsrnamespace: 6, gsrlimit: size, gsroffset: (page - 1) * size,
      gsrsearch: `${q} filetype:audio -"Lingua Libre" -pronunciation -spoken`,
      prop: 'videoinfo', viprop: 'url|mime|size|extmetadata|derivatives',
    });
    const data = await getJson(url, { fetch, signal });
    if (data.error) throw busy(); // si está saturado, contesta 200 con el error dentro
    const pages = [...(data.query?.pages ?? [])].sort((a, b) => a.index - b.index);
    const sounds = pages.map((p) => {
      const info = p.videoinfo?.[0];
      if (!info) return null;
      // Los iPhone antiguos no abren Ogg: vale el MP3 que prepara Wikimedia o un original compatible.
      const mp3 = info.derivatives?.find((d) => d.type?.startsWith('audio/mpeg'))?.src;
      const audio = https(mp3 ?? (/^audio\/(mpeg|x-wav|wav|flac|x-flac)$/.test(info.mime) ? info.url : ''));
      const min = long ? SHORT : 0, max = long ? LONG : SHORT * 1.5;
      if (!audio || !(info.duration > min && info.duration <= max)) return null;
      const meta = info.extmetadata ?? {}, short = meta.LicenseShortName?.value;
      return {
        id: `commons:${p.pageid}`, bank: 'Wikimedia', title: tidyTitle(p.title.replace(/^File:/, '')), duration: info.duration,
        author: plainText(meta.Artist?.value ?? '') || 'Anónimo',
        license: license(meta.LicenseUrl?.value, short === 'Public domain' ? 'Dominio público' : short), page: https(info.descriptionurl), audio,
      };
    }).filter(Boolean);
    return { sounds, more: Boolean(data.continue) };
  });
}

/**
 * Biblioteca libre: un índice que viene con la app y se busca al instante.
 * Cada sonido es [título, palabras en inglés, fuente, archivo, duración, autor, referencia].
 */
export function searchLibrary(spanish, english, index, { page = 1, long = false } = {}) {
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wanted = [spanish, english].map((q) => plain(q ?? '').split(/\s+/).filter((w) => w.length > 1));
  const size = 20, ranked = [];
  const split = (s) => plain(s).split(/[^a-z0-9ñ]+/);
  const found = (query, words) => (query.length ? query.filter((w) => words.some((x) => x === w || (w.length > 3 && x.startsWith(w)))).length / query.length : 0);
  index.sounds.forEach((sound, order) => {
    const title = split(sound[0]), words = [...title, ...split(sound[1])];
    const score = Math.max(...wanted.map((query) => found(query, words)));
    if (score >= 0.5 && (long ? sound[4] > SHORT / 2 : true)) ranked.push({ sound, score, named: Math.max(...wanted.map((query) => found(query, title))), order });
  });
  ranked.sort((a, b) => b.score - a.score || b.named - a.named || a.order - b.order);
  const best = ranked.filter((r) => r.score === ranked[0].score || r.score > 0.5);
  return {
    more: best.length > page * size,
    sounds: best.slice((page - 1) * size, page * size).map(({ sound: [title, , source, file, duration, author, ref] }) => {
      const from = index.sources[source];
      return {
        id: `libre:${source}/${file}`, bank: 'Biblioteca libre', title, duration, author: author ?? from.author ?? from.name,
        license: { label: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
        page: from.page.replace('{ref}', ref ?? ''), audio: from.base + file,
      };
    }),
  };
}

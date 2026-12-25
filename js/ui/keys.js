// Las claves de Venice y Freesound. Se guardan solo en el dispositivo.
import { h } from './dom.js';

const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

/** Campo para una clave: se comprueba antes de darla por buena. */
function keyForm({ name, label, saved, check, onsaved }) {
  const input = h('input', { type: 'password', id: name, name, placeholder: 'Pega aquí tu clave', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', value: saved });
  const state = h('p', { class: 'hint', role: 'status', hidden: true });
  const say = (text, cls) => { state.hidden = !text; state.className = cls; state.textContent = text; };
  const button = h('button', { type: 'submit', class: 'key' }, 'Conectar');
  const el = h('form', { class: 'field', onsubmit: async (e) => {
    e.preventDefault(); input.blur();
    const key = input.value.trim();
    if (!key) { onsaved(''); say('Clave quitada de este dispositivo.', 'hint'); return; }
    button.disabled = true; say('Comprobando…', 'hint');
    try { say(await check(key), 'ok'); onsaved(key); } catch (error) { say(error.message, 'error'); } finally { button.disabled = false; }
  } }, h('span', null, h('label', { for: name }, label)), h('div', { class: 'row' }, h('div', { class: 'grow' }, input), button), state);
  return { el, say, verify: () => { if (saved) check(saved).then((text) => say(text, 'ok'), (error) => say(error.message, 'error')); } };
}

const money = (n) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function veniceForm(app, { onsaved } = {}) {
  const { settings, venice } = app;
  const form = keyForm({
    name: 'venice-key', label: 'Clave de Venice', saved: settings.get('venice'),
    check: async (key) => {
      const before = settings.get('venice');
      settings.set('venice', key);
      try {
        const { usd, diem, allowed } = await venice.balance(), left = `${money(usd)} $${diem ? ` y ${money(diem)} DIEM` : ''}`;
        return allowed ? `Conectado. Saldo: ${left}` : `Conectado, pero la clave no puede gastar ahora mismo. Saldo: ${left}. Revisa también su límite de gasto.`;
      } catch (error) { if (error.kind !== 'network') settings.set('venice', before === key ? '' : before); throw error; }
    },
    onsaved: (key) => { settings.set('venice', key); onsaved?.(key); },
  });
  const help = h('details', null, h('summary', null, 'Cómo conseguirla'), h('ol', null,
    h('li', null, 'Entra en ', link('https://venice.ai/settings/api', 'venice.ai, Ajustes, API'), ' con tu cuenta.'),
    h('li', null, 'Crea una clave nueva de tipo «Inference Only» y ponle un límite de gasto («Epoch Consumption Limits»).'),
    h('li', null, 'Cópiala y pégala aquí. Se guarda solo en este dispositivo y solo se envía a Venice.')));
  return { ...form, help };
}

export function freesoundForm(app, { onsaved } = {}) {
  const { settings, banks } = app;
  const form = keyForm({
    name: 'freesound-key', label: 'Clave de Freesound', saved: settings.get('freesound'),
    check: async (key) => { await banks.searchFreesound('bell', { key }); return 'Conectado. Ya puedes buscar en Freesound.'; },
    onsaved: (key) => { settings.set('freesound', key); onsaved?.(key); },
  });
  const help = h('details', null, h('summary', null, 'Cómo conseguirla (gratis)'), h('ol', null,
    h('li', null, 'Crea una cuenta en ', link('https://freesound.org/home/register/', 'freesound.org'), '.'),
    h('li', null, 'Abre ', link('https://freesound.org/apiv2/apply', 'la página de claves'), ', escribe un nombre y una descripción cualquiera y acepta.'),
    h('li', null, 'Copia el código largo de la columna «Client secret/Api key» y pégalo aquí.')));
  return { ...form, help };
}

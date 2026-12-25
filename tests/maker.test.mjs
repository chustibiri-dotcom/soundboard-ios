import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMaker } from '../js/maker.js';
import { makePad } from '../js/pad.js';

const fail = (kind) => Object.assign(new Error(kind), { kind });

const MODEL = { id: 'efectos', loop: false, min: 1, max: 22 };

function setup({ collect = async () => ({ bytes: new ArrayBuffer(8), mime: 'audio/mpeg' }), save = async () => {}, mine = [], lists = [] } = {}) {
  const log = [], pads = new Map(mine.map((p) => [p.id, makePad(p)]));
  let n = 0;
  const venice = {
    effectModels: async () => { log.push('modelos'); return lists.shift() ?? [MODEL]; },
    price: async (model, seconds) => seconds * 0.002,
    plan: async (text) => { log.push(`plan ${text}`); return { prompt: 'a creaking door', name: 'Puerta vieja', icon: 'door', seconds: 4, loop: false }; },
    queue: async ({ model, prompt, seconds, loop }) => { log.push(`queue ${model.id} ${prompt} ${seconds} ${loop}`); return { model: model.id, queue_id: `q${++n}` }; },
    collect: async (job, options) => { log.push(`collect ${job.queue_id}`); options.onProgress?.(0.5); return collect(job); },
    finish: async (job) => { log.push(`finish ${job.queue_id}`); },
  };
  const board = {
    add: async (raw) => { const pad = makePad(raw); pads.set(pad.id, pad); log.push(`add ${pad.name}${pad.job ? ' en marcha' : ''}`); return pad; },
    remove: async (id) => { pads.delete(id); log.push('remove'); }, get: (id) => pads.get(id), mine: () => [...pads.values()],
  };
  const importer = { add: async ({ bytes, mime, ...fields }) => { await save(); return board.add({ duration: 4, ...fields, job: null }); } };
  let id = 0;
  const maker = createMaker({ venice, board, importer, newId: () => `id${++id}`, wait: async () => {} });
  return { maker, log, pads };
}

test('crea el botón antes de esperar, y al llegar el sonido lo completa y lo borra de Venice', async () => {
  const { maker, log, pads } = setup();
  const { pad, done } = await maker.create({ text: 'una puerta vieja' });
  assert.equal(pads.get(pad.id).job.queue_id, 'q1'); assert.equal(pad.name, 'Puerta vieja'); assert.equal(pad.icon, 'door'); assert.equal(pad.kind, 'ia');
  const final = await done;
  assert.equal(final.id, pad.id); assert.equal(final.job, null); assert.equal(final.prompt, 'una puerta vieja');
  assert.deepEqual(log, ['modelos', 'plan una puerta vieja', 'queue efectos a creaking door 4 false', 'add Puerta vieja en marcha', 'collect q1', 'add Puerta vieja', 'finish q1']);
});

test('la duración y el bucle elegidos a mano mandan', async () => {
  const { maker, log } = setup();
  const { pad, done } = await maker.create({ text: 'lluvia', seconds: 12, loop: true }); await done;
  assert.ok(log.includes('queue efectos a creaking door 12 true')); assert.equal(pad.loop, true);
});

test('otra versión no vuelve a preparar la descripción', async () => {
  const { maker, log } = setup();
  const first = await maker.create({ text: 'puerta' }); await first.done;
  const second = await maker.create({ text: 'puerta', plan: first.plan }); await second.done;
  assert.equal(log.filter((l) => l.startsWith('plan')).length, 1); assert.notEqual(second.pad.id, first.pad.id);
});

test('si Venice lo rechaza, el botón a medias desaparece y se explica', async () => {
  const { maker, pads } = setup({ collect: async () => { throw fail('content'); } });
  const { pad, done } = await maker.create({ text: 'x x x' });
  await assert.rejects(done, { kind: 'content' }); assert.equal(pads.has(pad.id), false);
});

test('si se corta la conexión, el botón se queda esperando: ya está pagado', async () => {
  const { maker, pads, log } = setup({ collect: async () => { throw fail('slow'); } });
  const { pad, done } = await maker.create({ text: 'x' });
  await assert.rejects(done, { kind: 'slow' }); assert.equal(pads.get(pad.id).job.queue_id, 'q1'); assert.ok(!log.includes('finish q1'));
});

test('si no se puede guardar, no se borra de Venice', async () => {
  const { maker, pads, log } = setup({ save: async () => { throw new Error('No queda sitio'); } });
  const { pad, done } = await maker.create({ text: 'x' });
  await assert.rejects(done, /No queda sitio/); assert.ok(pads.get(pad.id).job); assert.ok(!log.includes('finish q1'));
});

test('al abrir la app se recogen los que quedaron a medias, sin volver a pagar', async () => {
  const { maker, log, pads } = setup({ mine: [{ id: 'a', name: 'Ovni', job: { model: 'efectos', queue_id: 'viejo' } }, { id: 'b', name: 'Normal' }] });
  await maker.resume();
  assert.deepEqual(log, ['collect viejo', 'add Ovni', 'finish viejo']); assert.equal(pads.get('a').job, null);
  assert.equal(maker.progress('a'), null);
});

test('el precio se calcula para la duración elegida', async () => {
  const { maker } = setup();
  assert.equal(await maker.price(10), 0.02);
});

test('si se elimina el botón mientras se crea, no reaparece', async () => {
  let arrive; const { maker, pads, log } = setup({ collect: () => new Promise((r) => { arrive = () => r({ bytes: new ArrayBuffer(8), mime: 'audio/mpeg' }); }) });
  const { pad, done } = await maker.create({ text: 'x' });
  pads.delete(pad.id); arrive(); assert.equal(await done, null);
  assert.equal(pads.size, 0); assert.ok(log.includes('finish q1'));
});

test('si se le cambia el nombre mientras se crea, se respeta', async () => {
  let arrive; const { maker, pads } = setup({ collect: () => new Promise((r) => { arrive = () => r({ bytes: new ArrayBuffer(8), mime: 'audio/mpeg' }); }) });
  const { pad, done } = await maker.create({ text: 'x' });
  pads.set(pad.id, { ...pad, name: 'Mi puerta', color: 'azul' }); arrive();
  const final = await done; assert.equal(final.name, 'Mi puerta'); assert.equal(final.color, 'azul');
});

test('si la lista de modelos llega vacía, vuelve a preguntar', async () => {
  const { maker, log } = setup({ lists: [[]] });
  assert.equal(await maker.price(5), 0.01); assert.equal(log.filter((l) => l === 'modelos').length, 2);
  await maker.price(3); assert.equal(log.filter((l) => l === 'modelos').length, 2); // la buena sí se recuerda
});

test('si de verdad no hay modelos lo dice sin cobrar, y la próxima vez lo intenta de nuevo', async () => {
  const { maker, log } = setup({ lists: [[], [], []] });
  await assert.rejects(maker.create({ text: 'puerta' }), /ningún modelo/); assert.ok(!log.some((l) => /^(plan|queue)/.test(l)));
  const { done } = await maker.create({ text: 'puerta' }); assert.equal((await done).job, null);
});

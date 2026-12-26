import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMaker } from '../js/maker.js';
import { makePad } from '../js/pad.js';

const fail = (kind) => Object.assign(new Error(kind), { kind });

const PLAN = { prompt: 'a creaking door', name: 'Puerta vieja', icon: 'door', seconds: 4, loop: false };

function setup({ collect = async () => ({ bytes: new ArrayBuffer(8), mime: 'audio/mpeg' }), speak = async () => ({ bytes: new ArrayBuffer(8), mime: 'audio/wav' }), save = async () => {}, mine = [] } = {}) {
  const log = [], pads = new Map(mine.map((p) => [p.id, makePad(p)]));
  let n = 0;
  const ai = {
    order: async ({ kind = 'sonido', text, plan }) => {
      log.push(`pide ${text}${plan ? ' sin preparar' : ''}`); const pad = { name: kind === 'frase' ? 'Hola' : PLAN.name, icon: 'door', prompt: text, loop: false, made: { kind, text } };
      return kind === 'frase' ? { speech: { input: text }, said: text, pad } : { job: { model: 'efectos', queue_id: `q${++n}` }, plan: plan ?? PLAN, pad: { ...pad, duration: 4 } };
    },
  };
  const venice = {
    collect: async (job, options) => { log.push(`collect ${job.queue_id}`); options.onProgress?.(0.5); return collect(job); },
    speak: async ({ input }) => { log.push(`speak ${input}`); return speak(); },
    finish: async (job) => { log.push(`finish ${job.queue_id}`); },
  };
  const board = {
    add: async (raw) => { const pad = makePad(raw); pads.set(pad.id, pad); log.push(`add ${pad.name}${pad.job ? ' en marcha' : ''}`); return pad; },
    remove: async (id) => { pads.delete(id); log.push('remove'); }, get: (id) => pads.get(id), mine: () => [...pads.values()],
  };
  const importer = { add: async ({ bytes, mime, ...fields }) => { await save(); return board.add({ duration: 4, ...fields, job: null }); } };
  let id = 0;
  const maker = createMaker({ venice, ai, board, importer, newId: () => `id${++id}` });
  return { maker, log, pads };
}

test('crea el botón antes de esperar, y al llegar el sonido lo completa y lo borra de Venice', async () => {
  const { maker, log, pads } = setup();
  const { pad, done } = await maker.create({ text: 'una puerta vieja' });
  assert.equal(pads.get(pad.id).job.queue_id, 'q1'); assert.equal(pad.name, 'Puerta vieja'); assert.equal(pad.icon, 'door'); assert.equal(pad.kind, 'ia');
  const final = await done;
  assert.equal(final.id, pad.id); assert.equal(final.job, null); assert.equal(final.prompt, 'una puerta vieja');
  assert.deepEqual(final.made, { kind: 'sonido', text: 'una puerta vieja' });
  assert.deepEqual(log, ['pide una puerta vieja', 'add Puerta vieja en marcha', 'collect q1', 'add Puerta vieja', 'finish q1']);
});

test('otra versión no vuelve a preparar la descripción', async () => {
  const { maker, log } = setup();
  const first = await maker.create({ text: 'puerta' }); await first.done;
  const second = await maker.create({ text: 'puerta', plan: first.plan }); await second.done;
  assert.deepEqual(log.filter((l) => l.startsWith('pide')), ['pide puerta', 'pide puerta sin preparar']); assert.notEqual(second.pad.id, first.pad.id);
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

test('una frase que se dice al momento no aparece en el tablero hasta que ha llegado', async () => {
  let arrive; const { maker, pads, log } = setup({ speak: () => new Promise((r) => { arrive = () => r({ bytes: new ArrayBuffer(8), mime: 'audio/wav' }); }) });
  const { pad, said, done } = await maker.create({ kind: 'frase', text: 'Hola' }); assert.equal(said, 'Hola'); assert.equal(pad.name, 'Hola'); assert.equal(pad.job, null); assert.equal(pads.size, 0, 'si se cierra la app a medias, no queda un botón mudo');
  arrive(); const final = await done; assert.equal(final.id, pad.id); assert.equal(final.kind, 'ia'); assert.equal(final.duration, 4); assert.ok(final.created > 0); assert.deepEqual(final.made, { kind: 'frase', text: 'Hola' }); assert.equal(pads.size, 1); assert.deepEqual(log, ['pide Hola', 'speak Hola', 'add Hola'], 'no hay nada que borrar de Venice');
});

test('si una frase no llega, no queda nada a medias', async () => {
  const { maker, pads } = setup({ speak: async () => { throw fail('silent'); } }), { done } = await maker.create({ kind: 'frase', text: 'Hola' }); await assert.rejects(done, { kind: 'silent' }); assert.equal(pads.size, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { leer } from '../src/modules/characters/gothic/leer.js';
import { everybody, readTogether } from '../src/modules/characters/company.js';
import { companyBrief, freshTake, missing, takesQuestion } from '../src/modules/characters/takes.js';

const card = miembros => JSON.stringify({ nombre: 'Pabilo', materias: { piel: { tipo: 'piel' }, llama: { tipo: 'cera' } }, tronco: { formas: [{ t: 'bola', p: [0, -1, 0], r: [0.4, 0.8, 0.3], mat: 'piel' }] }, cabezas: [{ en: [0, 0.1, 0.1], formas: [{ t: 'bola', p: [0, 0.6, 0], r: [0.4, 0.4, 0.4], mat: 'piel' }] }], miembros });

test('two arms from the same shoulder are the right and the left one', () => {
  const { miembros } = leer(card([{ nace: [0.5, -0.2, 0.1], reposo: [0.9, 0, 0.8] }, { nace: [0.5, -0.2, 0.1], reposo: [0.8, -0.9, 0.3] }]));
  assert.deepEqual(miembros.map(m => m.espejo), [false, false]);
  assert.deepEqual(miembros.map(m => Math.sign(m.nace[0])), [1, -1]);
});

test('a candle is held beside the face and its flame burns', () => {
  const { miembros: [arm] } = leer(card([{ nace: [0.3, -0.2, 0.1], reposo: [0, 0, 0.6], lleva: { formas: [{ t: 'hueso', a: [0, -0.3, 0], b: [0, 0.4, 0], r: [0.06, 0.05], mat: 'piel' }, { t: 'bola', p: [0, 0.6, 0], r: [0.05, 0.1, 0.05], mat: 'llama' }] } }]));
  assert.ok(arm.reposo[0] > 0.5);
  assert.equal(arm.lleva.formas.length, 1);
  assert.equal(arm.lleva.piezas[0].t, 'llama');
});

test('the takes are reminded of how many there are and whether it is he or she', () => {
  assert.match(takesQuestion('una familia de setas').brief, /several characters/);
  assert.match(takesQuestion('un rey sin corona').brief, /a man or a boy/);
  assert.match(takesQuestion('una herrera').brief, /a woman or a girl/);
  assert.equal(takesQuestion('a hippo').brief, 'The request: a hippo');
});

test('what is drawn far from the hand comes back to it', () => {
  const { miembros: [arm] } = leer(card([{ nace: [0.5, -0.2, 0.1], reposo: [0.7, -0.9, 0.8], espejo: true, lleva: { formas: [{ t: 'caja', p: [0, -0.9, 0.5], r: [0.5, 0.4, 0.3], mat: 'piel' }] } }]));
  assert.deepEqual(arm.lleva.formas[0].p.map(v => +v.toFixed(2)), [-0.7, 0, 0.15]);
});

test('a family is several whole characters that say only what changes', () => {
  const sheet = { plan: ['x'], head: { color: '#fff', hair: { style: 'bob', color: '#000' } }, legs: { count: 2 }, company: [{ scale: 0.5, name: 'Hijo', head: { hair: { color: '#f00' } } }, 'nada', { scale: 9 }] };
  const [first, child, big] = everybody(sheet);
  assert.ok(!first.company && first.scale === undefined);
  assert.deepEqual([child.head.hair, child.legs, child.scale, big.scale], [{ style: 'bob', color: '#f00' }, { count: 2 }, 0.5, 1.6]);
  const { plan } = readTogether(one => ({ plan: { ...one, read: true }, notices: [] }))(JSON.stringify(sheet));
  assert.deepEqual([plan.company.length, plan.company[0].read, plan.company[0].name], [2, true, 'Hijo']);
  // Kept and opened again, it is the same family.
  assert.deepEqual(readTogether(one => ({ plan: one, notices: [] }))(plan).plan.company.map(one => one.scale), [0.5, 1.6]);
});

test('a couple that comes with one of them is asked for again', () => {
  assert.ok(missing('un dúo de enterradores', { head: {} }));
  assert.ok(!missing('un dúo de enterradores', { head: {}, company: [{}] }) && !missing('un enterrador', { head: {} }));
  const [, she] = everybody({ head: { beard: { style: 'long' }, moustache: {} }, company: [{ head: { eyes: { lashes: '#000' } } }] });
  assert.deepEqual(Object.keys(she.head), ['eyes']);
});

test('only who asks for several characters is told how to write them', () => {
  for (const idea of ['una familia de setas', 'tres cerditos albañiles', 'two twins']) assert.match(companyBrief(idea), /"company"/);
  for (const idea of ['un dragón de tres cabezas', 'una bombera', '']) assert.equal(companyBrief(idea), '');
});

test('"un" never builds a woman when there are men among the takes', async () => {
  const model = { askModel: async () => ({ value: { takes: ['Un sastre: una mujer joven con metro', 'Un sastre: un hombre calvo con tijeras', 'Un sastre: anciana con dedal'] } }) };
  assert.match(await freshTake(model, 'un sastre de prueba', { random: () => 0 }), /hombre/);
});

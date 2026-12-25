import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resemblesSecret } from '../src/modules/agent/direct-target.js';
import { characterPrompt, CHARACTER_STYLES, readCharacter } from '../src/modules/characters/api.js';
import { armar } from '../src/modules/characters/engine/armar.js';
import { COUNTS, countOf, PARTS, partWord, SIZES, withCount } from '../src/modules/characters/plan.js';
import { leer } from '../src/modules/characters/engine/leer.js';

const EXAMPLES = JSON.parse(await readFile(new URL('../src/modules/characters/examples.json', import.meta.url), 'utf8'));
const finite = value => {
  if (typeof value === 'number') assert.ok(Number.isFinite(value));
  else if (value && typeof value === 'object' && !ArrayBuffer.isView(value)) Object.values(value).forEach(finite);
};
const child = EXAMPLES.find(p => p.nombre === 'Leo');

test('every example is understood and joined in every style', () => {
  assert.deepEqual(CHARACTER_STYLES.filter(s => !s.puppet).map(s => s.id), ['dibujo', 'espuma', 'cripta', 'cute']);
  for (const plan of EXAMPLES) for (const { id } of CHARACTER_STYLES.filter(s => !s.puppet)) {
    const built = armar(plan, id);
    assert.deepEqual(built.avisos, [], plan.nombre);
    finite([built.piezas, built.miembros.map(m => [m.nace, m.reposo, m.largo]), built.cabezas.map(c => c.en)]);
  }
});

test('each number of heads, eyes, arms and legs is the one built', () => {
  for (const [what, { min, max }] of Object.entries(COUNTS)) for (let n = min; n <= max; n++) assert.equal(countOf(withCount(child, what, n), what), n, what + n);
  const limbs = (what, n, pick) => armar(withCount(child, what, n), 'dibujo').miembros.filter(pick).reduce((sum, m) => sum + (m.espejo ? 2 : 1), 0);
  for (let n = 0; n <= 12; n++) assert.equal(limbs('legs', n, m => m.pierna), n, 'legs ' + n);
  for (let n = 0; n <= 8; n++) assert.equal(limbs('arms', n, m => !m.pata && !m.cola), n, 'arms ' + n);
  const dog = EXAMPLES.find(p => p.nombre === 'Trufa');
  for (let n = 0; n <= 12; n++) assert.equal(armar(withCount(dog, 'legs', n), 'dibujo').miembros.filter(m => m.pierna).reduce((sum, m) => sum + (m.espejo ? 2 : 1), 0), n, 'dog legs ' + n);
  assert.equal(countOf(child, 'legs'), 2, 'the original stays');
  assert.equal(countOf(withCount({ piernas: { tipo: 'serpiente' } }, 'legs', 4), 'legs'), 4);
  assert.equal(leer(withCount({ cabezas: [{ forma: 'cono' }, { forma: 'pera' }] }, 'heads', 3)).cabezas[2].forma, 'pera');
});

test('every pair of arms rests apart from the others, and one hammer is one hammer', () => {
  for (const pose of ['relajados', 'adelante', 'jarras', 'saluda', 'arriba', 'abiertos']) {
    const plan = { nombre: 'Ogro', cuerpo: { forma: 'barril' }, cabeza: {}, brazos: { cuantos: 6, pose, lleva: ['martillo', null] }, piernas: { cuantas: 2 } };
    const arms = armar(plan, 'dibujo').miembros.filter(m => m.lado);
    assert.equal(arms.length, 6, pose);
    assert.equal(arms.filter(m => m.lleva).length, 1, pose);
    for (const a of arms) for (const b of arms) if (a !== b && a.lado === b.lado) assert.ok(Math.hypot(...a.reposo.map((v, i) => v - b.reposo[i])) > 0.12, pose);
  }
});

test('a part or a size changes alone and keeps the rest', () => {
  for (const field of PARTS) for (const word of field.words) {
    const plan = structuredClone(child);
    field.set(plan, word);
    assert.equal(partWord(plan, field), word, field.label[0] + ' ' + word);
    assert.deepEqual(leer(plan).avisos, []);
    assert.equal(plan.nombre, child.nombre);
  }
  for (const { get, set, min, max, label } of SIZES) for (const v of [min, 1, max]) {
    const plan = structuredClone(child);
    set(plan, v);
    assert.equal(get(leer(plan)), v, label[0]);
  }
});

test('an answer is read from text or data, and a bad one is explained', () => {
  const plan = { nombre: 'Ana', cabeza: { forma: 'zzzzzz' }, piernas: 3 };
  assert.deepEqual(readCharacter('Claro:\n```json\n' + JSON.stringify(plan).replace(/}$/, ',}') + '\n```').plan, plan);
  assert.match(readCharacter(plan).notices.join(), /zzzzzz/);
  for (const bad of ['No puedo.', '{"nombre": ', '{"a": }', null, [1]]) assert.throws(() => readCharacter(bad), /ficha/);
});

test('the instructions fit in one request and hold no key', () => {
  const { instructions, brief } = characterPrompt('  una jirafa  ');
  assert.equal(brief, 'una jirafa');
  assert.ok(instructions.length < 12000);
  assert.equal(resemblesSecret(instructions), false);
});

test('hands close on what they hold, one or two of them, and know how to use it', () => {
  const built = arms => armar({ ...child, brazos: { cuantos: 2, ...arms } }, 'dibujo'), hands = f => f.miembros.filter(m => !m.pata && !m.cola);
  const one = built({ lleva: 'espada' });
  assert.deepEqual(hands(one).map(m => [!!m.lleva, m.usa]), [[true, 'golpea'], [false, undefined]]);
  assert.equal(one.usa, 3);
  assert.equal(armar(child, 'dibujo').usa, 0);
  // A broom, a guitar and whatever the plan says take both.
  for (const arms of [{ lleva: 'escoba' }, { lleva: 'guitarra' }, { lleva: 'lanza', manos: 2 }, { lleva: 'libro', manos: 2 }]) {
    const both = hands(built(arms));
    assert.ok(both.every(m => m.firme), arms.lleva);
    assert.ok(Math.abs(both[0].reposo[0] - both[1].reposo[0]) + Math.abs(both[0].reposo[1] - both[1].reposo[1]) > 0.1, arms.lleva);
  }
  // A basket hangs from its handle, wherever the model put it.
  const basket = { asa: [0, 0.4, 0], formas: [{ t: 'copa', p: [0, -0.6, 0], r: [0.5, 0.7], alto: 0.7 }, { t: 'anillo', p: [0, -0.2, 0], R: 0.6, r: 0.06, eje: 'z' }] };
  const { formas } = hands(built({ lleva: basket }))[0].lleva;
  assert.ok(formas[0].M.o[1] < -0.05);
  finite(one.miembros.map(m => [m.nace, m.reposo, m.largo]));
});

test('whoever rides sits on it, with a leg on each side or both in front', () => {
  const bike = { que: 'moto', mide: 1.1, asiento: [0, 0.15, -0.2], manillar: [0.35, 0.5, 0.35], formas: [{ t: 'caja', p: [0, 0, 0], r: [0.12, 0.14, 0.7] }, { t: 'hueso', a: [-0.4, 0.5, 0.35], b: [0.4, 0.5, 0.35], r: [0.03, 0.03] }] };
  for (const { id } of CHARACTER_STYLES.filter(s => !s.puppet)) for (const monta of ['escoba', 'silla', 'taburete', 'alfombra', 'tabla', 'nube', bike]) for (const legs of [0, 1, 2, 5]) {
    const f = armar({ ...withCount(child, 'legs', legs), monta }, id);
    assert.deepEqual(f.avisos, []);
    finite([f.fijas.map(q => q.formas.map(s => s.M)), f.miembros.map(m => [m.nace, m.reposo, m.codo, m.largo]), f.suelo]);
    assert.ok(f.miembros.every(m => m.reposo[1] > 0), id + ' ' + (monta.que ?? monta));
  }
  const legsOf = monta => armar({ ...child, monta }, 'dibujo').miembros.find(m => m.pierna), broom = legsOf('escoba'), chair = legsOf('silla');
  assert.ok(chair.reposo[2] - chair.nace[2] > broom.reposo[2] - broom.nace[2]);
  assert.equal(armar({ ...child, monta: 'escoba' }, 'dibujo').miembros.filter(m => m.firme).length, 2);
  assert.ok(armar({ ...child, cuerpo: { ...child.cuerpo, postura: 'sentado' } }, 'dibujo').sienta);
});

test('something big to use stands on the floor in front, within reach of both hands', () => {
  const table = { pieza: 'libre', que: 'mesa', en: 'delante', formas: [{ t: 'caja', p: [0, 0.4, 0], r: [1, 0.05, 0.5], color: '#8a5a2a' }, { t: 'caja', p: [0.85, -0.1, 0], r: [0.06, 0.5, 0.3], color: '#8a5a2a', espejo: true }] };
  for (const extra of [table, { ...table, en: 'suelo' }]) {
    const body = armar(leer({ ...child, brazos: { cuantos: 2 }, monta: undefined, extras: [extra] })), arms = body.miembros.filter(m => m.brazo && !m.pata);
    finite(body.fijas);
    assert.equal(body.fijas.length, 1);
    for (const arm of arms) assert.ok(arm.reposo[2] > arm.nace[2] + 0.1 && Math.hypot(...arm.reposo.map((v, i) => v - arm.nace[i])) <= arm.largo * 1.05);
  }
  // A lamp left on the floor stays beside it.
  assert.equal(armar(leer({ ...child, brazos: { cuantos: 2 }, extras: [{ ...table, que: 'cubo de arena', en: 'suelo' }] })).fijas.length, 0);
});

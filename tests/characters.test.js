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

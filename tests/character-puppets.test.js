import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resemblesSecret } from '../src/modules/agent/direct-target.js';
import { CHARACTER_STYLES, openStyle, styleOf } from '../src/modules/characters/api.js';
import * as gothic from '../src/modules/characters/gothic/azar.js';
import { FICHAS as CRYPT } from '../src/modules/characters/gothic/fichas-cripta.js';
import { FICHAS as DUSK } from '../src/modules/characters/gothic/fichas-ocaso.js';
import { leer } from '../src/modules/characters/gothic/leer.js';
import { validateCharacterData } from '../src/modules/characters/saved.js';
import { MOUTH_RATE, mouthOf, validVoices, voiceName } from '../src/modules/characters/voices.js';

const IDEAS = JSON.parse(await readFile(new URL('../src/modules/characters/gothic/ideas-ocaso.json', import.meta.url), 'utf8'));
const finite = value => {
  if (typeof value === 'number') assert.ok(Number.isFinite(value));
  else if (value && typeof value === 'object') Object.values(value).forEach(finite);
};

test('the puppets are styles like the others', () => {
  assert.deepEqual(CHARACTER_STYLES.filter(s => s.puppet).map(s => s.id), ['marioneta-espuma', 'marioneta-cripta', 'marioneta-ocaso', 'marioneta-cute']);
  assert.equal(styleOf('marioneta-ocaso', { estilo: 'cute' }), 'marioneta-ocaso');
  assert.equal(styleOf('zzz', {}), 'espuma');
});

test('every ready-made puppet is plain data, so it can be saved in a scene', () => {
  for (const cast of [CRYPT, DUSK]) for (const card of Object.values(cast)) {
    assert.deepEqual(JSON.parse(JSON.stringify(card)), JSON.parse(JSON.stringify(structuredClone(card))));
    finite(card);
  }
});

test('cards of a model are read, and only the court of dusk gets fine wrinkles', () => {
  assert.equal(IDEAS.length, 20);
  for (const idea of IDEAS) {
    const dusk = leer(JSON.stringify(idea), { fino: true }), crypt = leer(JSON.stringify(idea));
    finite([dusk, crypt]);
    assert.ok(dusk.cabezas.length);
    assert.equal(typeof dusk.fino, 'number');
    assert.equal(crypt.fino, undefined);
    assert.equal(crypt.cabezas[0].ojeras, undefined);
  }
});

test('two puppets have a child, and a seed always gives the same one', () => {
  const [a, b] = Object.values(CRYPT), child = gothic.cruzar(a, b, 5);
  finite(child);
  assert.ok(child.cabezas.length && Object.keys(child.materias).length);
  assert.deepEqual(gothic.cruzar(a, b, 5), child);
  assert.deepEqual(gothic.engendrarOcaso(9), gothic.engendrarOcaso(9));
  assert.notDeepEqual(gothic.engendrarOcaso(9), gothic.engendrarCripta(9));
});

test('cute puppets read, cross and explain a bad answer', async () => {
  const cute = await openStyle('marioneta-cute'), [a, b] = cute.examples;
  finite([cute.invent(), cute.cross(a.plan, b.plan)]);
  assert.equal(cute.read({ ...a.plan, altura: 2 }).plan.altura, 2);
  assert.throws(() => cute.read('No puedo.'), /ficha/);
  const { instructions, brief } = cute.prompt('  un sapo rey ');
  assert.equal(brief, 'un sapo rey');
  assert.ok(instructions.length < 12000);
  assert.equal(resemblesSecret(instructions), false);
});

// A voice of two syllables with a silence between them.
const recording = (sampleRate = 16000) => {
  const data = Float32Array.from({ length: sampleRate * 1.5 }, (_, i) => { const t = i / sampleRate; return (t > 0.2 && t < 0.5) || (t > 0.9 && t < 1.2) ? 0.5 * Math.sin(2 * Math.PI * 400 * t) : 0; });
  return { length: data.length, sampleRate, numberOfChannels: 1, duration: 1.5, getChannelData: () => data };
};

test('cute cloth wraps what is under it, hangs when it is wide and needs a body', async () => {
  const { leer } = await import('../src/modules/characters/cute/leer.js'), { bultos } = await import('../src/modules/characters/cute/formas.js'), { GUIDE } = await import('../src/modules/characters/cute/guide.js');
  const ball = { t: 'bola', p: [0, 0, 0], r: [0.3, 0.3, 0.3] }, d = (...f) => bultos(leer({ tronco: { centro: [0, 0, 0], formas: f }, cabezas: [{ en: [0, 1, 0] }] }).tronco.formas);
  const cape = d(ball, { t: 'tela', desde: -0.6, hasta: 0.2, giro: [1.7, 4.6], vuelo: 0.6 }), mask = d(ball, { t: 'tela', desde: -0.05, hasta: 0.05, grosor: 0.04 });
  const some = (f, z) => Array.from({ length: 60 }, (_, i) => f(0, -0.5, z * i * 0.02)).some(v => v < 0);
  assert.ok(some(cape, -1), 'the cape hangs behind, below the body');
  assert.ok(!some(cape, 1), 'and leaves the front open');
  assert.ok(mask(0, 0, 0.33) < 0 && mask(0, 0.2, 0.33) > 0);
  assert.ok(leer({ cabezas: [{ formas: [{ t: 'tela', desde: 0, hasta: 1 }] }] }).cabezas[0].formas.every(q => q.t !== 'tela'), 'cloth alone is nothing');
  assert.ok(GUIDE.length < 12000, 'every connection accepts the guide');
});
test('cute tentacles go all around the body', async () => {
  const cute = await openStyle('marioneta-cute');
  const { plan } = cute.read({ nombre: 'Pulpo', materias: { piel: { tipo: 'felpa', color: '#88aadd' } }, cabezas: [{ formas: [{ t: 'bola', p: [0, 0.5, 0], r: [0.4, 0.4, 0.4], mat: 'piel' }], ojos: [{ dir: [0.4, 0, 0.9], r: 0.1 }] }], miembros: [{ pieza: 'tentaculo', n: 8, mat: 'piel' }] });
  assert.equal(plan.miembros.length, 4);
  assert.ok(plan.miembros.every(m => m.espejo && m.nace.concat(m.reposo).every(Number.isFinite)));
});

test('the mouth opens with the voice and closes in its silences', () => {
  const mouth = mouthOf(recording()), at = t => mouth[Math.round(t * MOUTH_RATE)];
  assert.equal(mouth.length, 45);
  assert.ok(at(0.35) > 0.8 && at(1.05) > 0.8);
  assert.ok(at(0.05) < 0.05 && at(0.7) < 0.05 && at(1.4) < 0.05);
  const silence = { ...recording(), getChannelData: () => new Float32Array(24000) };
  assert.ok(mouthOf(silence).every(v => v === 0));
});

test('voices have their own names and a scene file with bad ones is refused', () => {
  assert.equal(voiceName('Idle.mp3', ['Idle', 'Idle 2']), 'Idle 3');
  assert.equal(voiceName('.wav', []), 'Voz');
  const scene = voices => ({ name: 'Ana', position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], character: { plan: {}, style: 'cute', ...(voices && { voices }) }, glb: 'AAAA' });
  assert.equal(validVoices([{ name: 'hola', mouth: [0, 0.5, 1] }]), true);
  assert.equal(validateCharacterData(scene()), true);
  assert.equal(validateCharacterData(scene([{ name: 'hola', mouth: [0, 1] }])), true);
  for (const bad of [[{ name: 'hola', mouth: [2] }], [{ name: 'hola', mouth: [] }], [{ mouth: [0] }], 'hola']) assert.equal(validateCharacterData(scene(bad)), false);
});

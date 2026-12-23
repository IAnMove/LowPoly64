import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3 } from 'three';
import { resemblesSecret } from '../src/modules/agent/direct-target.js';
import { puppetFromCard, readCard } from '../src/modules/puppets/card.js';
import { CAST } from '../src/modules/puppets/cast.js';
import { puppetBrief, puppetGuide } from '../src/modules/puppets/guide.js';
import { ownCards } from '../src/modules/puppets/own.js';
import { createPuppet } from '../src/modules/puppets/puppet.js';
import { syllables } from '../src/modules/puppets/voice.js';

const CARDS = JSON.parse(await readFile(new URL('../src/modules/puppets/cards.json', import.meta.url), 'utf8'));
const finite = root => root.traverse(o => { for (const a of Object.values(o.geometry?.attributes ?? {})) assert.ok(a.array.every(Number.isFinite), 'every vertex is a number'); });
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('the cast and the cards have their texts in both languages', () => {
  assert.equal(CAST.length, 6);
  for (const f of CAST) assert.ok([f.what, f.say].every(t => t.length === 2 && t.every(Boolean)), f.id);
  assert.equal(Object.keys(CARDS).length, 25);
  for (const [id, c] of Object.entries(CARDS)) assert.ok(c.name && c.what && c.say && c.en.what && c.en.say, id);
});

test('every card gives a puppet with a mouth, eyes and a voice', () => {
  for (const [id, card] of Object.entries(CARDS)) {
    const f = puppetFromCard(card, id);
    assert.ok(f.head.mouth.y > 0 && f.eyes.r > 0 && f.voice.tone > 0 && f.height > 0, id);
    assert.deepEqual(f.notes, [], id);
  }
});

test('a puppet opens its mouth with each syllable and moves its arms', () => {
  const p = createPuppet({ ...CAST.find(f => f.id === 'manuela') });
  p.root.position.set(...p.f.place);
  finite(p.root);
  const hand = p.arms[0].hand.position.clone();
  p.talking = 1;
  p.syllable(1);
  for (let i = 0; i < 20; i++) p.step(0.03, i * 0.03);
  assert.ok(p.mouth.x > 0.6);
  assert.ok(p.arms[0].hand.position.distanceTo(hand) > 0.05);
  p.syllable(0);
  for (let i = 0; i < 20; i++) p.step(0.03, 1 + i * 0.03);
  assert.ok(p.mouth.x < 0.1);
});

test('replies with text around, spare commas or a cut are read', () => {
  assert.equal(readCard('Claro:\n```json\n{"name":"A","head":{"color":"#fff",},}\n```\nListo').name, 'A');
  assert.deepEqual(readCard('{"name":"B","head":{"shape":"box","size":[90,80'), { name: 'B', head: { shape: 'box', size: [90, 80] } });
  assert.throws(() => readCard('nada'), /NO_CARD/);
  assert.throws(() => readCard('{nada}'));
});

test('impossible values are brought back to what the workshop can sew', () => {
  const wild = { name: 'x'.repeat(500), say: 'a', head: { shape: 'dodecahedron', size: [1e9, -4, 'NaN'], color: 'chartreuse?' }, mouth: { at: 900, size: 'gigantic', smile: 50, muzzle: { kind: 'snout', length: 1e6 } }, eyes: { count: 99, size: 1e6 }, body: { width: 1e7 }, arms: { thick: 1e5 }, hair: { style: 'afro', length: 1e5 }, wear: ['top hat', 'jetpack'], parts: Array.from({ length: 40 }, () => ({ shape: 'horn', on: 'moon', at: ['a', 1e9], size: [1e9, 1e9, 1e9] })) };
  const f = puppetFromCard(wild), p = createPuppet(f);
  assert.ok(f.name.length <= 40);
  assert.deepEqual(f.notes, [['parts'], ['wear', 'jetpack']]);
  p.step(0.03, 0);
  finite(p.root);
  const size = new Box3().setFromObject(p.headGroup);
  assert.ok(size.max.y < 6 && size.min.y > -6);
});

test('the sentence becomes syllables that a mouth can follow', () => {
  const s = syllables('¿Una infusión? ¡Hola!', 0.15);
  assert.ok(s.length >= 6);
  assert.ok(s.every((x, i) => x.a > 0 && x.d > 0 && (!i || x.t >= s[i - 1].t + s[i - 1].d - 1e-9)));
  assert.ok(s.total > s.at(-1).t);
  assert.equal(syllables('', 0.15).length, 0);
});

test('the instructions fit the private local profile', () => {
  for (const language of ['Spanish', 'English']) {
    const guide = puppetGuide(language);
    assert.ok(guide.length < 12000 && guide.endsWith(`in ${language}.`));
    assert.equal(resemblesSecret(guide), false);
    for (const line of guide.split('\n').filter(l => l.startsWith('{"name"'))) assert.deepEqual(puppetFromCard(line).notes, []);
  }
  assert.equal(puppetBrief('  un\n calcetín '), 'The puppet to build: un calcetín');
});

test('own cards are kept, listed and deleted', () => {
  const storage = memory(), own = ownCards(storage);
  const { id, saved } = own.add('{"name":"Uno","head":{"color":"#123456"}}');
  assert.equal(saved, true);
  assert.equal(ownCards(storage).get(id).name, 'Uno');
  assert.throws(() => own.add('{"name":"sin cabeza"}'), /NO_CARD/);
  assert.notEqual(own.add('{"name":"Dos","head":{}}').id, id);
  own.remove(id);
  assert.deepEqual(ownCards(storage).list().map(c => c.card.name), ['Dos']);
  storage.setItem('retrovisor.puppets.v1', '{broken');
  assert.deepEqual(ownCards(storage).list(), []);
  const full = ownCards({ getItem: () => null, setItem: () => { throw Error('full'); } });
  assert.equal(full.add('{"head":{}}').saved, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetGuide } from '../src/modules/puppets/tailor/guide.js';
import { isSheet, readSheet } from '../src/modules/puppets/tailor/read.js';
import { askCalmly, unfinished } from '../src/modules/puppets/tailor/ask.js';
import { solid } from '../src/modules/puppets/tailor/shapes.js';

const examples = sheetGuide().split('\n').filter(line => line.startsWith('{"plan"')).map(line => JSON.parse(line));

test('every example of the guide is a sheet that is read whole', () => {
  assert.equal(examples.length, 3);
  for (const card of examples) {
    assert.ok(isSheet(card));
    const f = readSheet(card);
    assert.deepEqual(f.notes, []);
    assert.equal(f.clothes.length, card.clothes?.length ?? 0);
    assert.equal(f.heads[0].pieces.length, card.head.pieces?.length ?? 0);
    assert.equal(f.name, card.name);
  }
});

test('the guide fits every connection and asks in the language of the person', () => {
  for (const language of ['Spanish', 'English']) assert.ok(sheetGuide(language).length < 11950 && sheetGuide(language).includes(' in ' + language));
});

test('an old card is not taken for a sheet', () => {
  assert.equal(isSheet({ name: 'x', head: {}, body: { shape: 'ball' }, arms: {} }), false);
});

test('the words of a model are understood and the measures stay inside what can be sewn', () => {
  const f = readSheet({ plan: ['x'], heads: [{ color: 'nonsense', size: 99 }, {}], body: { build: 'muscular' }, clothes: ['kimono', { kind: 'waistcoat' }, { kind: 'zzz' }], arms: { count: 99, pose: ['up'] }, legs: { count: '4' } });
  assert.equal(f.heads.length, 2);
  assert.ok(f.heads[0].size <= 1.6);
  assert.deepEqual(f.clothes.map(c => c.kind), ['robe', 'vest']);
  assert.deepEqual(f.notes, [['clothes', 'zzz']]);
  assert.equal(f.arms.count, 8);
  assert.equal(f.legs.count, 4);
  assert.doesNotThrow(() => readSheet({ head: null, body: 'none', arms: 'none', pieces: 'none', clothes: null, legs: null }));
});

test('a hand takes the piece that it names, and only once', () => {
  const f = readSheet({ plan: [], head: {}, body: {}, arms: { holds: ['bastón', null] }, pieces: [{ what: 'Baston de mando', on: 'chest', forms: [{ t: 'limb', a: [0, 0, 0], b: [0, 1, 0], r: [0.1, 0.1] }] }] });
  assert.equal(f.arms.holds[0].what, 'Baston de mando');
  assert.equal(f.pieces.length, 0);
});

test('each form is negative inside and positive outside', () => {
  const at = { p: [0, 0, 0], r: [0.5, 0.5, 0.5], round: 0.3 };
  for (const q of [{ t: 'ball' }, { t: 'box' }, { t: 'cone', r: [0.5, 0.2], h: 1 }]) {
    const d = solid({ ...at, ...q });
    assert.ok(d(0, 0.3, 0) < 0 && d(2, 0, 0) > 0, q.t);
  }
});

test('thinking falls back to the quick answer, and a stop stays a stop', async () => {
  const calls = [], model = { canThink: () => true, askModel: async (q, o) => { calls.push(!!o.deep); if (o.deep) throw Object.assign(Error('x'), { code: 'timeout' }); return { value: 1 }; } };
  assert.deepEqual(await askCalmly(model, {}), { value: 1 });
  assert.deepEqual(calls, [true, false]);
  await assert.rejects(askCalmly(model, {}, { signal: AbortSignal.abort() }));
});

test('a card with a plan and nothing drawn is asked for again', async () => {
  const empty = { plan: ['a hat', 'a cape'], name: 'Lola', head: {} }, full = { head: { shape: 'round', color: '#fff', eyes: { size: 1, color: '#000' }, mouth: { width: 1 }, nose: { shape: 'ball', size: 1 } }, body: { build: 'slim', color: '#fff', belly: '#eee', tall: 1, wide: 1 } };
  assert.ok(unfinished(empty) && unfinished({ type: 'json_object' }) && !unfinished(full));
  const replies = [empty, full], calls = [], model = { canThink: () => true, askModel: async (q, o) => { calls.push(!!o.deep); return { value: replies.shift() }; } };
  let again = 0;
  assert.equal((await askCalmly(model, {}, { onAgain: () => again++ })).value, full);
  assert.deepEqual([calls, again], [[true, true], 1]);
  replies.push(empty, { type: 'json_object' }, { type: 'json_object' });
  assert.equal((await askCalmly(model, {})).value, empty);
});

test('the same request gives a different take each time until all are used', async () => {
  const { freshTake, takesBrief, withTake } = await import('../src/modules/characters/takes.js'), sent = [];
  const model = { askModel: async question => { sent.push(question); return { value: { takes: Array.from({ length: 8 }, (_, i) => `robot ${sent.length}.${i}`) } }; } };
  const made = []; for (let i = 0; i < 9; i++) made.push(await freshTake(model, ' Un  robot '));
  assert.equal(new Set(made).size, 9);
  assert.equal(sent.length, 2);
  assert.ok(sent[1].brief.includes(made[0]) && sent[1].brief.length <= 4000 && sent[1].instructions.length < 12000);
  assert.match(withTake('The puppet to build: un robot', made[0]), /^The puppet to build: un robot\n[^]*robot 1\.\d/);
  // Without takes the puppet is made all the same; a long request keeps its own words.
  assert.equal(await freshTake({ askModel: async () => ({ value: { head: {} } }) }, 'una bruja'), undefined);
  assert.equal(await freshTake({ askModel: async () => { throw Object.assign(new Error('x'), { code: 'timeout' }); } }, 'una bruja'), undefined);
  assert.equal(withTake('x', undefined), 'x');
  assert.equal(await freshTake(model, 'x'.repeat(900)), undefined);
  assert.equal(takesBrief('x'.repeat(900)), 'x'.repeat(900));
});

test('an animal on four legs has no arms besides, and pieces hung from its body are kept', () => {
  const goat = readSheet(JSON.stringify({ name: 'Risca', plan: ['cabra'], head: { shape: 'round' }, body: { stance: 'four', pieces: [{ what: 'mochila', on: 'bodyback', forms: [{ t: 'box', p: [0, 0, 0], r: [0.4, 0.4, 0.3] }] }] }, arms: { hand: 'hoof', handColor: '#332211' } }));
  assert.equal(goat.arms, undefined);
  assert.equal(goat.legs.count, 4);
  assert.equal(goat.legs.footColor, 0x332211);
  assert.equal(goat.pieces.length, 1);
});

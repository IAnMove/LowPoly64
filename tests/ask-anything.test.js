import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { design } from '../src/modules/ask/design.js';
import { partsGuide, readParts } from '../src/modules/ask/parts.js';
import { freeSpot } from '../src/modules/ask/place.js';

const scene = JSON.parse(readFileSync(new URL('../src/data/psx/flash-views.json', import.meta.url)))['flash-atocha'].plan.args;
const LAMP = { name: 'Farol', palette: { a: '#336E79', b: '#17243B', c: '#F9BE50' }, draw: ['base a box 0,5,0 40,10,40', 'mast b path 0,8,0,8 0,60,0,6 0,100,0,5', 'glow c ball 0,108,0 26,26,26'] };
const replies = (...values) => {
  const asked = [];
  return Object.assign(async (question, why) => { asked.push([question, why]); return { value: values.shift() }; }, { asked });
};

test('one sentence becomes up to four parts, with the scene first', () => {
  const parts = readParts({ parts: [
    { kind: 'character', name: 'Dragón', brief: 'Un dragón de tres cabezas', size: 6 },
    { kind: 'scene', name: 'Castillo', brief: 'Un castillo en ruinas', count: 3 },
    { kind: 'scene', name: 'Otra', brief: 'Otra escena' },
    { kind: 'Objeto', name: 'Cofre', brief: 'Un cofre', size: 900, count: 9 },
  ] }, 'todo');
  assert.deepEqual(parts.map(p => p.kind), ['scene', 'character', 'object']);
  assert.deepEqual(parts.map(p => p.count), [1, 1, 4]);
  assert.equal(parts[1].size, 6);
  assert.equal(parts[2].size, 40);
});

test('a single part keeps the words of the person, and a useless reply still builds something', () => {
  assert.equal(readParts({ parts: [{ kind: 'monster', brief: 'un ogro' }] }, 'Un ogro con dos cabezas')[0].brief, 'Un ogro con dos cabezas');
  assert.equal(readParts({ kind: 'personaje' }, 'Una rana')[0].kind, 'character');
  for (const junk of [undefined, {}, { parts: 'no' }, { parts: [null, 4, { kind: 'song' }] }])
    assert.deepEqual(readParts(junk, 'Un farol'), [{ kind: 'object', brief: 'Un farol', name: 'Un farol', count: 1 }]);
  assert.ok(partsGuide.length < 12000);
});

test('an object is drawn from scratch with the graphics that the person chose', async () => {
  const ask = replies(LAMP), plan = await design('object', 'Un farol de calle', 'ps3', ask);
  assert.equal(plan.design.finish, 'ps3');
  assert.equal(ask.asked.length, 1);
  assert.ok(ask.asked[0][0].instructions.length < 12000);
  assert.equal(ask.asked[0][0].brief, 'Un farol de calle');
});

test('one bad stroke is left out without a second request', async () => {
  const ask = replies({ ...LAMP, draw: [...LAMP.draw, 'roof b box 0,120,0 40', 'cap a cone 0,128,0 30,12,30'] });
  const plan = await design('object', 'Un farol', '', ask);
  assert.equal(ask.asked.length, 1);
  assert.ok(plan.design.parts.length >= 4);
});

test('slips of real replies are mended, and what is still wrong is left out', async () => {
  const ask = replies({ ...LAMP, notes: 'A street lamp', draw: [...LAMP.draw,
    '*knob c ball x=14,y=14,z=20 6,6,6', 'pane a pad 16,-4 -8,30 -8,60 8,60 8,30', 'smoke b ink 3 0,0 0',
    'grid b pad 12,4 22,22 28,-16 28,-20 22,-22 22,10 16,10 16,-14 14,-16 14,-20 16,-22 12,-10', 'cap a cone 0,128,0 30,12,30', 'rim b box 0,12,0 44,4,44'] });
  const plan = await design('object', 'Un farol', '', ask), names = plan.design.parts.map(part => part.name).join(' ');
  assert.equal(ask.asked.length, 1);
  for (const name of ['knob', 'pane', 'cap', 'rim']) assert.match(names, new RegExp(name));
  assert.doesNotMatch(names, /smoke|grid/);
});

test('a reply that loses more than a quarter is asked again', async () => {
  const ask = replies({ ...LAMP, draw: [...LAMP.draw, 'x b ink 3 0,0 0', 'y b ink 3 0,0 0'] }, LAMP);
  await design('object', 'Un farol', '', ask);
  assert.equal(ask.asked.length, 2);
});

test('a reply that cannot be built is asked once more, with the reason', async () => {
  const ask = replies({ name: 'Nada' }, LAMP);
  await design('object', 'Un farol', '', ask);
  assert.equal(ask.asked.length, 2);
  assert.equal(ask.asked[1][1], 'fix');
  assert.match(ask.asked[1][0].brief, /^Un farol\n\nYour previous reply could not be built: .+/);
  assert.ok(ask.asked[1][0].brief.length <= 4000);
  await assert.rejects(design('object', 'Un farol', '', replies({}, {})));
});

test('a scene goes through the director of scenes', async () => {
  const plan = await design('set', 'Una estación con palmeras', '', replies(scene));
  assert.equal(plan.command, 'compose_set');
});

test('a newcomer stands on free floor, between the scene and the camera', () => {
  const box = (...n) => new Box3(new Vector3(...n.slice(0, 3)), new Vector3(...n.slice(3)));
  const floor = box(-10, -0.1, -10, 10, 0, 10), tower = box(-1, 0, -1, 1, 5, 1), half = new Vector3(0.5, 1, 0.5);
  const spot = freeSpot(half, [floor, tower], new Vector3(), new Vector3(0, 0, 1));
  assert.ok(spot.z >= 1.5 && Math.abs(spot.x) < 1);
  assert.deepEqual(freeSpot(half, [floor], new Vector3(2, 0, 3), new Vector3(0, 0, 1)), { x: 2, z: 3 });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { apartNote, withoutTwins } from '../src/modules/ask/apart.js';
import { sculpt } from '../src/modules/ask/clay.js';
import { readPlan } from '../src/modules/ask/design.js';
import { GROUNDS, paintGround } from '../src/modules/ask/ground.js';
import { mendDrawing } from '../src/modules/ask/mend.js';
import { readParts } from '../src/modules/ask/parts.js';
import { castNote, sceneExample } from '../src/modules/ask/scene-guide.js';
import { readScene } from '../src/modules/ask/scene.js';
import { sunk } from '../src/modules/ask/surface.js';
import { armar } from '../src/modules/characters/engine/armar.js';
import { buildObject } from '../src/modules/objects/object-review.js';
import { buildGroupFromDefinition } from '../src/modules/viewport/definition-build.js';

const drawn = draw => readPlan('object', { name: 'Cosa', palette: { a: '#c03020 paint', b: '#303030 metal', w: '#8a5a30 wood', g: '#a0c8e0 glass', l: '#ffe85a light' }, draw }, { brief: 'una cosa' }, []).design;
const clay = draw => { const design = drawn(draw), group = buildObject(design, buildGroupFromDefinition); group.updateMatrixWorld(true); return sculpt(group, design, { detail: 0.6 }); };
const sound = ({ pos, idx, nor, col }) => {
  for (const list of [pos, nor, col]) { assert.equal(list.length, pos.length); assert.ok(list.every(Number.isFinite)); }
  assert.ok(idx.length > 30 && idx.length % 3 === 0 && idx.every(i => i < pos.length / 3));
};

test('touching pieces of one material become one surface, and other materials keep their own', () => {
  const { surfaces } = clay(['body a box 0,20,0 60,40,40', 'nose a ball 0,20,24 24,24,24', 'far a box 0,90,0 20,10,20', 'post b cyl 0,62,0 8,50,8']);
  assert.equal(surfaces.length, 3);
  surfaces.forEach(({ mesh }) => sound(mesh));
  assert.deepEqual(surfaces.map(({ part }) => part.material).sort(), ['metal', 'paint', 'paint']);
});

test('every kind of solid can be sculpted, with its relief', () => {
  const { surfaces, rest } = clay(['cup a cyl 0,20,0 40,40,40', 'roof w cone 0,60,0 60,40,60', 'ring b ring 60,20,0 40,40,8', 'pipe b path -50,10,0,8 -70,40,0,8 -50,60,0,8', 'wing a pad 0,6 -40,90 40,90 0,120']);
  assert.ok(surfaces.length >= 4);
  surfaces.forEach(({ mesh }) => sound(mesh));
  assert.equal(rest.length, 0);
  assert.ok(surfaces.find(({ part }) => part.material === 'wood').mesh.veta.some(v => v !== 0));
});

test('the ground is a picture that repeats without a seam, in the colour that was asked', () => {
  const S = 64;
  for (const kind of GROUNDS) {
    const { skin, normal } = paintGround(kind, { S });
    // The step over the edge is like the steps inside.
    const step = (list, a, b) => Math.abs(list[a * 4] - list[b * 4]);
    let over = 0, inside = 0;
    for (let y = 0; y < S; y++) { over += step(normal, y * S + S - 1, y * S); inside += (step(normal, y * S + 20, y * S + 21) + step(normal, y * S + 41, y * S + 42) + step(normal, y * S + 9, y * S + 10)) / 3; }
    assert.ok(over < inside * 4 + S * 12, `${kind}: ${over} ${inside}`);
    assert.ok(skin.every((v, i) => i % 4 !== 3 || v === 255));
  }
  const { skin } = paintGround('sand', { S, colour: '#c04020' });
  const mean = k => skin.reduce((sum, v, i) => sum + (i % 4 === k ? v : 0), 0) / (S * S);
  assert.ok(mean(0) > mean(1) * 2 && mean(0) > mean(2) * 3);
});

test('a room is understood inside the world too, and a cave has rock instead of paper', () => {
  const scene = world => readScene({ ...sceneExample, world }, { art: 'natural' });
  const room = scene({ ground: 'wood', room: { w: 8, d: 6, h: 3, wall: '#804020' } });
  assert.deepEqual(room.size, [8, 3, 6]);
  assert.equal(room.floor.wall, '#804020');
  assert.ok(!room.floor.cave);
  const cave = scene({ ground: 'rock', floor: '#554433', air: { color: '#17130F', far: 38 }, room: { w: 20, d: 16, h: 7 } });
  assert.equal(cave.size, undefined);
  assert.ok(cave.floor.cave);
  assert.deepEqual([cave.floor.kind, cave.floor.colour, cave.floor.room[0], cave.args.ground], ['rock', '#554433', 20, 'concrete']);
  assert.equal(scene({ ground: 'sand' }).floor.room, undefined);
});

test('what goes on something is told in any language, and both can be seen together', () => {
  const read = (where, size) => readParts({ parts: [{ kind: 'object', name: 'Puente de piedra', brief: 'un puente', size: 40 }, { kind: 'object', name: 'Tren', brief: 'un tren', size, where }] }, 'un tren en un puente').find(part => part.name === 'Tren');
  for (const [where, how] of [['on Puente de piedra', 'on'], ['sobre Puente de piedra', 'on'], ['encima de Puente', 'on'], ['debajo de Puente', 'under'], ['por encima de Puente', 'over'], ['dentro de Puente', 'on'], ['pulling Puente', 'pulling'], ['persiguiendo a Puente', 'chasing']]) assert.equal(read(where, 20).how, how, where);
  assert.equal(read('sobre Puente', 20).host.size, 40);
  assert.equal(read('sobre Puente', 2).host.size, 12);
  assert.equal(read('', 20).host, undefined);
});

test('one character brings what it sits or sleeps on, and nobody makes it again', () => {
  const read = (brief, name, more = {}) => readParts({ parts: [{ kind: 'character', name: 'Alguien', brief, ...more }, { kind: 'object', name, brief: name }] }, brief).map(part => part.kind).join();
  assert.equal(read('Una sirena peinándose, sentada sobre una roca', 'Roca'), 'character');
  assert.equal(read('Un astronauta durmiendo en una hamaca', 'Hamaca', { where: 'on Hamaca' }), 'character');
  assert.equal(read('a queen sitting on a golden throne', 'Golden throne'), 'character');
  // Two of them share it, and what is only near stays.
  assert.match(read('Un gato sentado en un sofá', 'Sofa', { count: 2 }), /object/);
  assert.match(read('Un gato sentado junto a una lámpara', 'Lampara'), /object/);
});

test('who pushes a cart goes behind it, also when it was told the other way round', () => {
  const read = (cart, dwarf) => readParts({ parts: [{ kind: 'character', name: 'Dwarf miner', brief: 'a dwarf pushing a cart of gems', size: 1.4, where: dwarf }, { kind: 'object', name: 'Cart of gems', brief: 'a cart full of gems', size: 1.8, where: cart }] }, 'a dwarf pushing a cart of gems');
  for (const parts of [read('pulling Dwarf miner', ''), read('', 'pushing Cart of gems')]) {
    const [cart, dwarf] = ['Cart of gems', 'Dwarf miner'].map(name => parts.find(part => part.name === name));
    assert.equal(dwarf.host, cart);
    assert.equal(dwarf.how, 'pushing');
    assert.equal(cart.host, undefined);
    assert.match(apartNote(cart, parts), /all that the request says it carries/);
  }
});

test('what is made apart is not made twice', () => {
  const parts = [{ kind: 'object', name: 'Nave', count: 1 }, { kind: 'character', name: 'Vaca', count: 2 }];
  assert.match(apartNote(parts[0], parts), /Vaca x2/);
  assert.equal(apartNote(parts[1], parts), '');
  const plan = { extras: [{ que: 'mesa de ajedrez', en: 'delante' }, { que: 'pluma', en: 'cabeza' }], monta: 'escoba' };
  assert.deepEqual(withoutTwins(plan, { made: 'Mesa de ajedrez', brief: 'un gato que piensa' }), { extras: [{ que: 'pluma', en: 'cabeza' }] });
  assert.equal(withoutTwins(plan, { brief: 'una bruja en su escoba' }).monta, 'escoba');
  assert.match(castNote([{ name: 'Gato', size: 1, brief: 'de pie sobre el puente' }]), /sobre el puente/);
});

test('a four-legged body is as long as it says', () => {
  const legs = cuerpo => { const all = armar({ nombre: 'Toci', cuerpo: { postura: 'a cuatro patas', ...cuerpo }, cabeza: {}, piernas: { cuantas: 4 } }, 'dibujo').miembros.filter(m => m.pierna).map(m => m.nace[2]); return Math.max(...all) - Math.min(...all); };
  assert.ok(legs({ largo: 2 }) > legs({ largo: 1 }) * 1.6);
  // A low body is not a short one.
  assert.ok(Math.abs(legs({ alto: 0.5 }) - legs({ alto: 1 })) < 0.05);
});

test('spokes drawn as whole bars around a hub are kept', () => {
  const build = value => readPlan('object', value, { brief: 'una rueda' }, []);
  const value = { name: 'Rueda', palette: { a: '#c03020 paint' }, draw: ['tyre a ring 0,40,0 80,80,8', 'hub a cyl 0,40,0 12,10,12 90,0,0', 'spoke a box 0,40,0 4,70,4 | orbit 6,z,hub'] };
  assert.ok(mendDrawing(value, build).design.parts.some(part => part.name.startsWith('spoke')));
});

test('a heap drawn half under the ground stays there, and a slip does not sink', () => {
  assert.ok(Math.abs(sunk(['a g ball 0,0,0 100,40,80', 'b g ball 0,20,0 40,20,40']) - 0.4) < 0.01);
  assert.equal(sunk(['a g ball 0,20,0 100,40,80']), 0);
  assert.equal(sunk(['a g ball 0,-6,0 40,40,40']), 0);
});

test('glass with something inside is see-through, and an empty pane is not', () => {
  const clear = draw => clay(draw).surfaces.filter(one => one.clear).map(({ part }) => part.material);
  assert.deepEqual(clear(['tank g box 0,30,0 80,60,40', 'fish a ball 0,30,0 20,12,10']), ['glass']);
  assert.deepEqual(clear(['wall a box 0,30,0 80,60,10', 'pane g box 0,30,5 30,30,3']), []);
  assert.deepEqual(clear(['ship a ball 0,80,0 90,20,90', 'beam l cone 0,36,0 40,72,40']), ['light']);
});

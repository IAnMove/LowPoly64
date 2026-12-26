import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, BoxGeometry, Group, Mesh } from 'three';
import { apartNote, withoutTwins } from '../src/modules/ask/apart.js';
import { sculpt } from '../src/modules/ask/clay.js';
import { readPlan } from '../src/modules/ask/design.js';
import { GROUNDS, paintGround } from '../src/modules/ask/ground.js';
import { mendDrawing } from '../src/modules/ask/mend.js';
import { readParts } from '../src/modules/ask/parts.js';
import { lineUp, sitDown } from '../src/modules/ask/place.js';
import { castNote, sceneExample } from '../src/modules/ask/scene-guide.js';
import { readScene } from '../src/modules/ask/scene.js';
import { sunk, surfaceDetails } from '../src/modules/ask/surface.js';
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

test('something small that came as a place is an object, seen from near', () => {
  const kind = size => readParts({ parts: [{ kind: 'scene', name: 'Botella con barco', brief: 'x', size }] }, 'un barco en una botella')[0].kind;
  assert.equal(kind(0.4), 'object');
  assert.equal(kind(14), 'scene');
  assert.equal(kind(undefined), 'scene');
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

test('a ship in a bottle is one object and who jumps a rainbow is over it', () => {
  const thing = (name, extra = {}) => ({ kind: 'object', name, brief: name, size: 0.3, count: 1, ...extra });
  const bottle = readParts({ parts: [thing('Barco', { where: 'inside Botella' }), thing('Botella')] }, 'un barco dentro de una botella');
  assert.deepEqual(bottle.map(part => part.brief), ['un barco dentro de una botella']);
  const jump = readParts({ parts: [{ kind: 'character', name: 'Unicornio', brief: 'Un unicornio saltando un arcoíris', size: 2, count: 1 }, thing('Arcoíris', { size: 8 })] }, 'un unicornio saltando un arcoíris');
  assert.equal(jump.find(part => part.name === 'Unicornio').how, 'over');
});

test('a bath for an elephant is as large as the elephant, and a broom is ridden also when the place names it', async () => {
  const { withoutTwins } = await import('../src/modules/ask/apart.js');
  const parts = readParts({ parts: [{ kind: 'character', name: 'Elefante', brief: 'Un elefante', size: 3, count: 1, where: 'inside Bañera' }, { kind: 'object', name: 'Bañera', brief: 'Una bañera', size: 1.7, count: 1 }] }, 'un elefante en una bañera');
  assert.ok(parts.find(part => part.name === 'Bañera').size >= 3.8);
  const plan = { monta: { que: 'escoba torcida' }, extras: [{ que: 'luna llena', en: 'espalda', tamano: 2.4 }, { que: 'capa', en: 'espalda', tamano: 1 }] };
  const kept = withoutTwins(plan, { made: 'Cielo con luna para la bruja en su escoba', brief: 'una bruja volando sobre una escoba' });
  assert.ok(kept.monta);
  assert.deepEqual(kept.extras.map(extra => extra.que), ['capa']);
});

test('a rim laid down by its measures and turned as well is turned once', () => {
  assert.deepEqual(surfaceDetails(['rim l ring 0,5,0 100,4,70 90,0,0', 'hoop l ring 0,60,0 40,40,4 90,0,0']), ['rim l ring 0,5,0 100,70,4 90,0,0', 'hoop l ring 0,60,0 40,40,4 90,0,0']);
});

test('a wheel written with its finished measures and turned as well stays round, and a long ring of beads is kept', () => {
  assert.deepEqual(surfaceDetails(['tire g cyl 0,50,0 100,100,30 90,0,0', 'axle g cyl 0,50,0 60,10,10 0,0,90', 'hub g cyl 0,50,0 20,40,20 90,0,0']).slice(0, 3), ['tire g cyl 0,50,0 100,30,100 90,0,0', 'axle g cyl 0,50,0 10,60,10 0,0,90', 'hub g cyl 0,50,0 20,40,20 90,0,0']);
  assert.equal(surfaceDetails(['plate a cyl 0,4,0 96,8,96', 'bead b ball 44,9,0 4,4,4 | orbit 20,y,plate'])[1], 'bead b ball 44,9,0 4,4,4 | orbit 16,y,plate');
});

test('the rim of a wheel seen from the front looks to the front', () => {
  assert.deepEqual(surfaceDetails(['tire g cyl 0,50,0 100,30,100 90,0,0', 'lip m ring 0,50,18 72,72,5 90,0,0']), ['tire g cyl 0,50,0 100,30,100 90,0,0', 'lip m ring 0,50,18 72,72,5']);
  assert.equal(surfaceDetails(['jar g cyl 0,50,0 60,100,60', 'lip m ring 0,100,0 62,62,5 90,0,0'])[1], 'lip m ring 0,100,0 62,62,5 90,0,0');
});

test('three mice are three, a three-headed dog is one, and who shares a sled sits in line on it', () => {
  const one = brief => readParts({ parts: [{ kind: 'character', name: 'X', brief, size: 1, count: 1 }] }, brief)[0].count;
  assert.deepEqual(['Tres ratones con bufanda', 'three-headed dog', 'Tres cabezas de dragón en un cuerpo', 'Un ratón'].map(one), [3, 1, 1, 1]);
  const [sled, mouse] = readParts({ parts: [{ kind: 'object', name: 'Trineo', brief: 'Un trineo', size: 2 }, { kind: 'character', name: 'Ratón', brief: 'Un ratón sentado en el trineo', size: 0.5, count: 3, where: 'on Trineo' }] }, 'tres ratones en un trineo');
  assert.deepEqual([mouse.host, mouse.how, mouse.ends, mouse.count], [sled, 'on', 'forward', 3]);
});

test('a knight and a long dragon that look at each other do not share the floor', () => {
  const body = (x, y, z) => { const group = new Group(); group.add(new Mesh(new BoxGeometry(x, y, z))); group.userData.character = {}; return group; };
  const pair = [body(1, 2, 1), body(1.5, 2, 8)];
  lineUp(pair);
  const [knight, dragon] = pair.map(one => new Box3().setFromObject(one));
  assert.ok(knight.max.x <= dragon.min.x + 1e-6);
  assert.ok(dragon.max.x - dragon.min.x > 6, 'the dragon shows its side');
});

test('a family is three or more, five dogs are five, and a dragon leaves its knight in the picture', () => {
  const read = (...parts) => readParts({ parts: parts.map(([brief, size, count = 1]) => ({ kind: 'character', name: brief, brief, size, count })) }, 'x');
  const [penguins] = read(['Una familia de pingüinos', 1.1, 2]), [dogs] = read(['Un perro', 0.6, 5]), [, dragon] = read(['Un caballero', 1.8], ['Un dragón', 12]);
  assert.deepEqual([penguins.count, penguins.family, dogs.count, dogs.family, dragon.size], [3, true, 5, undefined, 6.3]);
});

test('who sits beside a stool sits on it', () => {
  const box = (w, h, d, x, y, z) => { const mesh = new Mesh(new BoxGeometry(w, h, d)); mesh.position.set(x, y, z); const group = new Group(); group.add(mesh); group.updateMatrixWorld(true); return group; };
  const old = box(0.5, 1.3, 0.5, 0, 0.65, 0), stool = box(0.45, 0.45, 0.45, 0.5, 0.225, 0), table = box(1.6, 0.8, 1, -1.2, 0.4, 0);
  old.userData.character = { plan: { cuerpo: { postura: 'sentado' } } };
  assert.equal(sitDown(old, [stool, table]), true);
  const { min } = new Box3().setFromObject(old);
  assert.ok(Math.abs(min.y - 0.45) < 0.01);
  old.userData.character.plan.cuerpo.postura = 'de pie';
  assert.equal(sitDown(old, [stool]), false);
});

test('two children on a seesaw sit on the one that was made, one at each end', () => {
  const parts = readParts({ parts: [{ kind: 'object', name: 'Balancín', brief: 'Un balancín de parque', size: 2.5, shared: true }, { kind: 'character', name: 'Niño', brief: 'Un niño sentado en un extremo del balancín', size: 1.3, count: 2, where: 'on Balancín' }] }, 'dos niños en un balancín');
  const child = parts.find(({ kind }) => kind === 'character');
  assert.equal(child.carries, undefined);
  assert.equal(child.ends, 'facing');
  const [canoe, friend] = readParts({ parts: [{ kind: 'character', name: 'Amigo', brief: 'Un amigo sentado en una canoa, remando', size: 1.8, count: 2 }, { kind: 'object', name: 'Canoa', brief: 'Una canoa', size: 4, shared: true }] }, 'dos amigos en una canoa');
  assert.deepEqual([canoe.name, friend.host, friend.ends, friend.carries], ['Canoa', canoe, 'forward', undefined]);
  assert.deepEqual(withoutTwins({ brazos: { lleva: { que: 'bandeja con copas' } }, extras: [{ que: 'bandeja ovalada', en: 'delante' }] }).extras, []);
  assert.equal(withoutTwins({ monta: { que: 'balancín', formas: [] } }, { brief: child.brief, seat: 'Balancín' }).monta, undefined);
});

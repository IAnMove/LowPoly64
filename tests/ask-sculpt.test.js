import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, BoxGeometry, Group, Matrix4, Mesh, Vector3 } from 'three';
import { apartNote, withoutTwins } from '../src/modules/ask/apart.js';
import { sculpt } from '../src/modules/ask/clay.js';
import { design, readPlan } from '../src/modules/ask/design.js';
import { castJoins, pointTrouble } from '../src/modules/ask/joins.js';
import { GROUNDS, paintGround } from '../src/modules/ask/ground.js';
import { mendDrawing } from '../src/modules/ask/mend.js';
import { readParts } from '../src/modules/ask/parts.js';
import { lineUp, sitDown } from '../src/modules/ask/place.js';
import { castNote, sceneExample } from '../src/modules/ask/scene-guide.js';
import { readScene } from '../src/modules/ask/scene.js';
import { sunk, surfaceDetails } from '../src/modules/ask/surface.js';
import { pointOf, touching } from '../src/modules/ask/touch.js';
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

test('a witch and her cat share one broom, a couple is two designs, and a lion goes through its hoop', () => {
  const read = (idea, ...parts) => readParts({ parts: parts.map(([kind, name, brief, count = 1]) => ({ kind, name, brief, count, size: 1 })) }, idea);
  const flight = read('una bruja y su gato volando en una escoba', ['character', 'Bruja', 'Una bruja volando sobre una escoba'], ['character', 'Gato', 'Un gato volando en la misma escoba']);
  assert.deepEqual(flight.map(({ kind, name, host, ends }) => [kind, name, host?.name, ends]), [['object', 'Escoba', undefined, undefined], ['character', 'Bruja', 'Escoba', 'forward'], ['character', 'Gato', 'Escoba', 'forward']]);
  assert.deepEqual(read('una pareja bailando', ['character', 'Pareja', 'Una persona que baila', 2]).map(({ count }) => count), [1, 1]);
  const circus = read('un domador y un león saltando por un aro', ['character', 'Domador', 'Un domador que dirige a un león que salta por un aro'], ['character', 'León', 'Un león que salta por un aro'], ['object', 'Aro', 'Un aro de circo']);
  assert.deepEqual(circus.filter(({ how }) => how).map(({ name, how }) => [name, how]), [['León', 'through']]);
});

test('a village on a turtle is hers, a leaf lies down under its frogs, and the place gives its double bass to who plays it', async () => {
  const parts = [{ kind: 'character', name: 'Tortuga gigante', brief: 'Una tortuga gigante con un pueblo encima' }, { kind: 'scene', name: 'Pueblo', brief: 'Un pueblo encima del caparazón de la tortuga' }];
  assert.deepEqual(readParts({ parts }, 'una tortuga gigante con un pueblo encima').map(({ kind }) => kind), ['character']);
  assert.equal(readParts({ parts: [{ kind: 'character', name: 'Tortuga', brief: 'Una tortuga' }, { kind: 'scene', name: 'Playa', brief: 'Una playa' }] }, 'una tortuga en la playa').length, 2);
  const { handOver, landmarkOf } = await import('../src/modules/ask/scene.js');
  const given = handOver({ spots: ['at contrabajo 0'], place: ['escenario 0 -3.8 0', 'contrabajo -0.5 -3.35 0 1 0.77'] });
  assert.deepEqual(given, { spots: ['-0.5 -3.35 0 0.77'], place: ['escenario 0 -3.8 0'] });
  const { layFlat } = await import('../src/modules/ask/place.js');
  const box = (x, y, z) => new Mesh(new BoxGeometry(x, y, z)), leaf = new Group(), frog = box(0.9, 0.9, 0.9);
  leaf.name = 'Hoja de nenúfar';
  leaf.add(box(1, 0.9, 0.1));
  layFlat(leaf, [{ group: frog, how: 'on' }, { group: frog, how: 'on' }]);
  const size = new Box3().setFromObject(leaf).getSize(new Vector3());
  assert.ok(size.y < 0.3 * size.x && size.x > 2);
  const tower = new Group();
  tower.name = 'faro';
  tower.add(box(4, 14, 4));
  assert.ok(landmarkOf([{ model: 'faro' }], { faro: { size: 14, design: { name: 'faro' } } }, [tower], 'un farero en su faro'));
  assert.equal(landmarkOf([{ model: 'faro' }], { faro: { size: 14, design: { name: 'faro' } } }, [tower], 'un perro'), undefined);
});

test('dancers bring no little partner, a flock stands behind its dog, and a pianist faces the keys', async () => {
  const partner = { pieza: 'libre', que: 'pareja de baile esquelética', en: 'delante', formas: [] }, lamp = { pieza: 'libre', que: 'farol', en: 'delante', formas: [] };
  assert.deepEqual(withoutTwins({ extras: [partner, lamp] }, { mates: 'Esqueleto' }).extras, [lamp]);
  assert.deepEqual(withoutTwins({ extras: [partner] }).extras, [partner]);
  const one = (nombre, size) => { const group = new Group(); group.add(new Mesh(new BoxGeometry(...size))); group.userData.character = { plan: { nombre } }; return group; };
  const dog = one('Perro', [0.5, 0.6, 0.9]), sheep = Array.from({ length: 5 }, () => one('Oveja', [0.6, 0.7, 1]));
  lineUp([dog, ...sheep]);
  assert.ok(sheep.every(group => group.position.z < dog.position.z));
  assert.ok(new Set(sheep.map(group => group.position.z.toFixed(1))).size === 2);
  const { atTheKeys } = await import('../src/modules/ask/place.js');
  const piano = new Group(), player = one('Pianista', [0.5, 1.3, 0.8]);
  piano.add(new Mesh(new BoxGeometry(1.5, 1, 2.4)));
  atTheKeys(player, piano);
  assert.ok(Math.abs(player.rotation.y - piano.rotation.y) < 0.01 && player.position.x < -1);
});

test('a tree keeps its roots in the ground with somebody under it', async () => {
  const { gather } = await import('../src/modules/ask/place.js');
  const box = (size, at) => { const mesh = new Mesh(new BoxGeometry(...size)); mesh.position.set(...at); return mesh; };
  const tree = new Group(), samurai = new Group();
  tree.add(box([0.8, 3, 0.8, 8, 20, 8], [0, 1.5, 0]), box([4, 1, 1], [0, 3.5, 0]));
  samurai.add(box([0.6, 1.6, 0.5], [0, 0.8, 0]));
  gather(tree, [{ group: samurai, how: 'under' }]);
  assert.ok(Math.abs(new Box3().setFromObject(tree).min.y) < 0.01);
  assert.ok(new Box3().setFromObject(samurai).max.z > 0.4);
});

test('a kitten hugged by a robot is a kitten, card players make a circle and a cow goes in the basket', async () => {
  const hug = readParts({ parts: [{ kind: 'character', name: 'Robot oxidado', brief: 'Un robot que abraza a un gatito' }, { kind: 'character', name: 'Gatito', brief: 'Un gatito abrazado por un robot oxidado' }] }, 'un robot oxidado abrazando a un gatito');
  assert.equal(hug.find(({ name }) => name === 'Gatito').brief, 'Un gatito abrazado');
  const { gather } = await import('../src/modules/ask/place.js');
  const box = (size, y = 0) => { const mesh = new Mesh(new BoxGeometry(...size)); mesh.position.y = y; return mesh; };
  const players = Array.from({ length: 4 }, () => { const group = new Group(); group.add(box([0.8, 1, 0.8])); group.userData.character = { plan: {} }; return group; });
  lineUp(players, { round: true });
  assert.ok(players[1].position.z < -0.5 && players[0].position.x * players[3].position.x < 0);
  const balloon = new Group(), cow = new Group();
  balloon.add(box([2, 0.1, 2], 0.05), box([5, 4, 5], 7));
  cow.add(box([0.6, 0.6, 0.9], 0.3));
  gather(balloon, [{ group: cow, how: 'on', within: true }]);
  const { min, max } = new Box3().setFromObject(cow);
  assert.ok(max.y < 5 && min.y > 0);
});

test('a koala keeps its tree and climbs it, a ship in a bottle is one thing, and eggs are a clutch', () => {
  const nap = readParts({ parts: [{ kind: 'character', name: 'Koala', brief: 'Un koala durmiendo sobre una rama de eucalipto', size: 0.8, where: 'on Eucalipto' }, { kind: 'object', name: 'Eucalipto', brief: 'Un eucalipto', size: 10 }] }, 'un koala durmiendo en un eucalipto');
  assert.deepEqual(nap.map(({ name, how }) => [name, how]), [['Eucalipto', undefined], ['Koala', 'up']]);
  const ship = readParts({ parts: [{ kind: 'scene', name: 'Dentro de una botella', brief: 'El interior de una botella', size: 0.3 }, { kind: 'object', name: 'Barco', brief: 'Un barco' }] }, 'un barco dentro de una botella');
  assert.deepEqual(ship.map(({ kind }) => kind), ['object']);
  const one = (name, size, character) => { const group = new Group(); group.name = name; group.add(new Mesh(new BoxGeometry(...size))); if (character) group.userData.character = { plan: {} }; return group; };
  const eggs = Array.from({ length: 5 }, () => one('Huevo', [0.2, 0.3, 0.2]));
  lineUp([one('Dragona', [3, 3, 3], true), ...eggs]);
  assert.ok(new Set(eggs.map(({ position }) => position.z.toFixed(1))).size > 2);
  assert.ok(eggs[0].scale.x > 1.4);
});

test('the joins that the model writes are read by their names, in any language', () => {
  const parts = readParts({ language: 'French', group: '', look: '', parts: [{ kind: 'character', name: 'Souris', is: 'ratón', pose: 'sitting', brief: 'Une souris', size: 0.2, count: 2 }, { kind: 'object', name: 'Luge', is: 'trineo', brief: 'Une luge', size: 0.6 }, { kind: 'character', name: 'Perroquet', is: 'loro', pose: 'standing', brief: 'Un perroquet', size: 0.2 }],
    joins: ['Souris 1.seat on Luge.front', 'Souris 1.hands on Luge.rope', 'Souris 2.seat on Luge.back', 'Perroquet.feet on Souris 1.head'] }, 'deux souris sur une luge et un perroquet');
  assert.deepEqual(parts.map(({ name, how, host }) => [name, how, host?.name]), [['Luge', undefined, undefined], ['Souris', 'joined', 'Luge'], ['Perroquet', 'joined', 'Souris']]);
  assert.equal(parts.language, 'French');
  assert.match(apartNote(parts[0], parts), /"front", "rope", "back"/);
  const [saucer, cow] = readParts({ parts: [{ kind: 'character', name: 'Cow', pose: 'flying', brief: 'A cow', size: 2 }, { kind: 'object', name: 'Saucer', brief: 'A saucer', size: 5 }], joins: ['Cow under Saucer'] }, 'a cow');
  assert.deepEqual([saucer.name, cow.how], ['Saucer', 'under']);
});

test('a body goes to the points: it sits there, looks at what it holds and leans when it is far', () => {
  const bike = new Group(), seat = new Mesh(new BoxGeometry(0.6, 0.2, 0.3)), grip = new Mesh(new BoxGeometry(0.05, 0.05, 0.6));
  seat.position.set(-0.4, 0.7, 0); grip.position.set(0.5, 1, 0); bike.add(seat, grip); bike.updateMatrixWorld(true);
  const { touch, ahead } = touching(bike, { seat: pointOf(bike, 'saddle', { saddle: [-40, 80, 0] }), hands: pointOf(bike, 'grip', { Grip: [50, 100, 0] }) }, 1.6);
  assert.ok(ahead.x > 0.99);
  assert.ok(touch.sienta && touch.inclina > 0 && Math.abs(touch.y - 0.4) < 0.45);
  assert.ok(touch.manos[1][0] > 0 && touch.manos[-1][0] < 0 && touch.manos[1][2] > 0.3);
});

test('the program measures the points and tells the model what does not fit', async () => {
  const parts = readParts({ parts: [{ kind: 'character', name: 'Niño', pose: 'sitting', brief: 'Un niño', size: 1.2, count: 2, differ: true }, { kind: 'object', name: 'Moto', brief: 'Una moto', size: 2.4 }], joins: ['Niño 1.seat on Moto.saddle', 'Niño 1.hands on Moto.grips', 'Niño 2.seat on Moto.rack'] }, 'x');
  assert.deepEqual(parts.map(({ joins }) => joins?.map(({ copy, point }) => [copy, point])), [undefined, [[0, 'saddle'], [0, 'grips']], [[0, 'rack']]]);
  const answer = { name: 'Moto', palette: { r: '#aa2222 paint' }, draw: ['body r box 0,30,0 120,20,20', 'bar r box 55,60,0 6,50,40'], points: { saddle: [-50, 40, 0], grips: [55, 85, 0] } };
  const check = plan => pointTrouble(plan, parts[0], parts), first = check(readPlan('object', answer, { brief: 'moto' }, []));
  assert.equal(first.length, 2);
  assert.match(first.join(' '), /"rack" has no point.*cannot reach "grips"/);
  const asked = [], plan = await design('object', 'moto', '', async (question, why) => { asked.push(why); return { value: why ? { points: { saddle: [40, 40, 0], grips: [55, 85, 0], rack: [-40, 40, 0] } } : answer }; }, undefined, check);
  assert.deepEqual([asked, plan.points.rack, check(plan)], [[undefined, 'fix'], [-40, 40, 0], []]);
});

test('what the joins name and nobody listed becomes a part, and a place has points too', () => {
  const parts = readParts({ parts: [{ kind: 'character', name: 'Abuela', pose: 'riding', age: 'old', brief: 'Una abuela', size: 1.6 }, { kind: 'character', name: 'Nieto', pose: 'sitting', age: 'child', brief: 'Un nieto', size: 0.8 }], joins: ['Abuela.seat on Bicicleta.saddle', 'Abuela.hands on Bicicleta.handlebar', 'Nieto.seat on Bicicleta.front basket'] }, 'una abuela paseando a su nieto en bici');
  assert.deepEqual(parts.map(({ name, how }) => [name, how]), [['Bicicleta', undefined], ['Abuela', 'joined'], ['Nieto', 'joined']]);
  const carried = readParts({ parts: [{ kind: 'character', name: 'Mouse', pose: 'walking', brief: 'A mouse', size: 0.1, count: 2 }, { kind: 'object', name: 'Cheese', brief: 'A cheese', size: 0.4, shared: true }], joins: ['Mouse 1.hands on Cheese.left', 'Mouse 2.hands on Cheese.right'] }, 'x');
  assert.equal(carried.find(({ name }) => name === 'Mouse').carries, 'Cheese');
  const cast = [{ name: 'Gato', size: 0.5 }, { name: 'Gato', size: 0.5 }];
  assert.deepEqual(castJoins(['Gato 2.seat on sofa.left', 'Gato 2.hands on sofa.arm', 'Gato 1.seat on chair 2.top'], cast, { sofa: {}, chair: {} }).map(list => list.map(({ body, point, model, copy }) => [body, point, model, copy])), [[['seat', 'top', 'chair', 1]], [['seat', 'left', 'sofa', 0], ['hands', 'arm', 'sofa', 0]]]);
});

test('a mother with her hands on her baby holds it in her arms', () => {
  const one = (name, size) => ({ kind: 'character', name, brief: name, pose: 'standing', size });
  const [mother, baby] = readParts({ parts: [one('Baby', 0.6), one('Mother', 1.65)], joins: ['Mother.hands on Baby.belly'] }, 'x');
  assert.deepEqual([mother.name, mother.holds, mother.joins, baby.how, baby.host?.name, baby.joins[0].body], ['Mother', 'Baby', undefined, 'joined', 'Mother', 'held']);
  // Two of the same size give each other the hand.
  assert.equal(readParts({ parts: [one('Buzo', 1.7), one('Pulpo', 1.4)], joins: ['Buzo.right hand on Pulpo.arm'] }, 'x').find(({ name }) => name === 'Buzo').how, 'joined');
});

test('who hangs says so, and a join written as an object is read too', () => {
  const [bar, one] = readParts({ parts: [{ kind: 'character', name: 'Trapecista', brief: 'x', pose: 'hanging', size: 1.7 }, { kind: 'object', name: 'Trapecio', brief: 'y', size: 2.5 }], joins: [{ type: 'Trapecista.hands on Trapecio.bar' }] }, 'x');
  assert.deepEqual([bar.name, one.how, one.pose, one.joins[0].point], ['Trapecio', 'joined', 'hanging', 'bar']);
});

test('an umbrella that one holds over two is as high as they need, and nobody else carries it', () => {
  const one = (kind, name, size, more) => ({ kind, name, brief: name, size, ...more });
  const parts = readParts({ parts: [one('character', 'Niña', 1.2, { pose: 'standing' }), one('character', 'Perro', 0.6, { pose: 'standing' }), one('object', 'Paraguas', 1.1, { shared: true })], joins: ['Niña.right hand on Paraguas.handle', 'Paraguas over Niña', 'Paraguas over Perro'] }, 'x');
  assert.deepEqual(parts.map(({ name, how, host, covers, carries }) => [name, how, host?.name, covers?.map(other => other.name), carries]), [['Paraguas', undefined, undefined, ['Niña', 'Perro'], undefined], ['Niña', 'joined', 'Paraguas', undefined, undefined], ['Perro', 'sheltered', 'Niña', undefined, undefined]]);
  const hoop = readParts({ parts: [one('character', 'Tigre', 2.5, { pose: 'jumping' }), one('object', 'Aro de fuego', 1.5)], joins: ['Tigre.through Aro de fuego'] }, 'x');
  assert.equal(hoop.find(({ name }) => name === 'Tigre').how, 'through');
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

test('two assemblies in one request make room for each other whole', async () => {
  const { assemble, followHost } = await import('../src/modules/ask/touch.js');
  const block = (size, x) => { const group = new Group(), mesh = new Mesh(new BoxGeometry(...size)); mesh.position.y = size[1] / 2; group.add(mesh); group.position.x = x; group.updateMatrixWorld(true); return group; };
  // Two thin poles, each with somebody wide on top.
  const poles = [-0.3, 0.3].map(x => ({ name: 'Poste', groups: [block([0.2, 2, 0.2], x)] }));
  const guests = poles.map(host => { const group = block([2, 1, 1], 0), matrix = new Group().translateY(2); matrix.updateMatrix(); return { host, groups: [group], placed: [{ host: host.groups[0], matrix: matrix.matrix }] }; });
  // A cat on the head of the first one, listed before its host.
  const cat = { host: guests[0], groups: [block([0.3, 0.3, 0.3], 9)], placed: [{ host: guests[0].groups[0], matrix: new Group().translateY(1).matrix }] };
  cat.placed[0].matrix.makeTranslation(0, 1, 0);
  assert.equal(assemble([cat, ...guests], poles.flatMap(({ groups }) => groups)).size, 2);
  const box = group => new Box3().setFromObject(group), [left, right] = guests.map(({ groups }) => groups[0]);
  poles.forEach(({ groups: [pole] }, i) => assert.ok(Math.abs(pole.position.x - guests[i].groups[0].position.x) < 1e-6));
  assert.ok(Math.abs(cat.groups[0].position.x - left.position.x) < 1e-6 && Math.abs(cat.groups[0].position.y - 3) < 1e-6);
  assert.ok(box(left).max.x < box(right).min.x);
  const before = right.position.x;
  followHost(guests[1]);
  assert.ok(Math.abs(right.position.x - before) < 1e-6);
});

test('the points of a drawing made off the centre of its grid are on the thing that is built', async () => {
  const { fromBase } = await import('../src/modules/ask/origin.js');
  const plan = readPlan('object', { name: 'Banco', palette: { a: '#336E79' }, draw: ['seat a box 100,60,40 60,40,20'], points: { seat: [100, 80, 40] } }, {}, []);
  const bench = buildObject(plan.design), { min, max } = new Box3().setFromObject(bench), at = pointOf(bench, 'seat', fromBase(plan.points, plan.design));
  assert.ok(Math.abs(at.x - (min.x + max.x) / 2) < 0.01 && Math.abs(at.y - max.y) < 0.01 && Math.abs(at.z - (min.z + max.z) / 2) < 0.01);
  assert.equal(fromBase(undefined, plan.design), undefined);
});

test('a puppet goes where it is told: a foam one bends, the others go whole', async () => {
  const { stiff } = await import('../src/modules/ask/touch.js');
  const { canPerch } = await import('../src/modules/puppets/tailor/figure.js');
  const { puppetNote } = await import('../src/modules/ask/apart.js');
  assert.deepEqual([{ body: {} }, { body: { stance: 'four' } }, {}, { body: {}, mount: {} }].map(canPerch), [true, false, false, false]);
  const puppet = new Group(), mesh = new Mesh(new BoxGeometry(0.5, 1, 0.5));
  puppet.add(mesh);
  stiff(puppet, { touch: { y: 0.6 }, matrix: new Matrix4().makeTranslation(1, 0.2, 0), ahead: new Vector3(0, 0, 1) }, {});
  const { min } = new Box3().setFromObject(puppet);
  assert.ok(Math.abs(min.y - 0.8) < 1e-6 && Math.abs(puppet.position.x - 1) < 1e-6);
  const [seesaw, boy] = readParts({ parts: [{ kind: 'character', name: 'Niño', brief: 'Un niño', size: 1.2 }, { kind: 'object', name: 'Balancín', brief: 'Un balancín', size: 2.5 }], joins: ['Niño.seat on Balancín.left seat'] }, 'x');
  assert.match(puppetNote(boy, [seesaw, boy]), /Draw nothing of Balancín/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { design } from '../src/modules/ask/design.js';
import { partsGuide, readParts } from '../src/modules/ask/parts.js';
import { surfaceDetails } from '../src/modules/ask/surface.js';
import { carrying } from '../src/modules/ask/carry.js';
import { buried, spread } from '../src/modules/ask/room.js';
import { characterPrompt } from '../src/modules/characters/guide.js';
import { inItsLanguage, styleFor } from '../src/modules/ask/words.js';
import { inEnglish } from '../src/modules/ask/english.js';
import { directTarget } from '../src/modules/agent/direct-target.js';
import { comeForward, freeSpot, openAir } from '../src/modules/ask/place.js';
import { castNote, sceneExample, sceneGuide } from '../src/modules/ask/scene-guide.js';
import { objectExamples, objectGuide } from '../src/modules/ask/object-guide.js';
import { readScene } from '../src/modules/ask/scene.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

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
  assert.deepEqual(parts.map(p => p.count), [1, 1, 8]);
  assert.equal(parts[1].size, 6);
  assert.equal(parts[2].size, 40);
});

test('a single part keeps the words of the person, and a useless reply still builds something', () => {
  assert.equal(readParts({ parts: [{ kind: 'monster', brief: 'un ogro' }] }, 'Un ogro con dos cabezas')[0].brief, 'Un ogro con dos cabezas');
  assert.equal(readParts({ kind: 'personaje' }, 'Una rana')[0].kind, 'character');
  for (const junk of [undefined, {}, { parts: 'no' }, { parts: [null, 4, { kind: 'song' }] }])
    assert.deepEqual(readParts(junk, 'Un farol'), [{ kind: 'object', brief: 'Un farol', name: 'Un farol', count: 1 }]);
  assert.ok(partsGuide.length < 12000);
  // Without a word that gives the language away, the guide names it at more length.
  for (const idea of ['Tortugas ninjas', 'Un cerdito', 'A pig']) assert.ok(inItsLanguage(characterPrompt(idea), idea).instructions.length <= 12000, idea);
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

test('the big parts are kept: round slices with one measure and outlines that cross themselves', async () => {
  const ask = replies({ ...LAMP, draw: ['trunk a Y 0,0,0,20 0,40,0,14', 'hull b pad 0,30 -52,34 -44,8 -30,0 40,30 34,0 52,14 64,40 0,60 20,20', 'glow c ball 0,70,0 26,26,26'] });
  const names = (await design('object', 'Un barco', '', ask)).design.parts.map(part => part.name).join(' ');
  assert.equal(ask.asked.length, 1);
  for (const name of ['trunk', 'hull', 'glow']) assert.match(names, new RegExp(name));
});

test('names and shapes written another way are understood', async () => {
  const ask = replies({ ...LAMP, draw: [...LAMP.draw, 'key*2 b cyl 30,8,0 8,4,8', 'tuft*c cone -40,12,0 18,24,18', 'foot * b box 42,3,20 16,6,16', 'side b box 0,20,±27 110,18,5', 'rope b cuboid 0,60,0 3,40,3',
    'shade Y c 76,0,0,24 80,0,0,40', 'pane c box 0,50,20 10,10,4 | row 4,0,0,0', 'tall a Y 60,0,0,9,9 60,5,0,9,9 60,10,0,9,9 60,15,0,9,9 60,20,0,9,9 60,25,0,9,9 60,30,0,9,9 60,35,0,9,9 60,40,0,9,9'] });
  const names = (await design('object', 'Un puesto', '', ask)).design.parts.map(part => part.name).join(' ');
  assert.equal(ask.asked.length, 1);
  for (const name of ['key', 'tuft', 'foot', 'side', 'side-b', 'rope', 'pane', 'tall']) assert.match(names, new RegExp(name));
});

test('a place by the sea has water behind its last thing', () => {
  const { args, place } = readScene(sceneExample, { art: 'natural' });
  assert.ok(args.paths.every(path => path.kind === 'river' && path.points[0][1] + path.width / 2 < Math.min(...place.map(p => p.z))));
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

test('the worked examples of the guides build whole, and the guides fit in a request', async () => {
  assert.ok(objectGuide().length < 12000 && sceneGuide().length < 12000);
  for (const answer of objectExamples) {
    const plan = await design('object', answer.name, '', replies(answer));
    for (const row of answer.draw) assert.ok(plan.design.parts.some(part => part.name.startsWith(row.split(/[\s*]/, 1)[0])), row);
  }
  const notes = [], scene = readScene(sceneExample, { art: 'natural', brief: 'un campamento' }, notes);
  assert.deepEqual(Object.keys(scene.models), Object.keys(sceneExample.models));
  assert.equal(scene.place.length, sceneExample.place.length);
  assert.deepEqual(notes, []);
});

test('a scene brings its ground, light and people, with what the stage accepts', async () => {
  const scene = await design('set', 'Un salón', 'psx', replies({ name: 'Salón', world: { light: 'cosy', ground: 'wood', weather: 'rain' }, room: { w: 90, d: 5, h: 3, wall: 'pink' }, palette: LAMP.palette,
    models: { lamp: { size: 1.6, draw: LAMP.draw } }, place: ['lamp -1 -1 20', 'lamp,1,-1', 'ghost 0 0', { id: 'lamp', x: 0, z: 1, scale: 2 }, 'lamp here'], people: { x: 0, z: 1, outfit: 'pyjamas', pose: 'sit' } }));
  assert.deepEqual(scene.place.map(p => [p.x, p.z, p.turn, p.scale]), [[-1, -1, 20, 1], [1, -1, 0, 1], [0, 1, 0, 2]]);
  assert.deepEqual([scene.args.light, scene.args.ground, scene.args.world, scene.size], ['warm', 'wood', { art: 'psx', haze: 0.12 }, [24, 3, 5]]);
  assert.deepEqual([scene.args.actors[0].outfit, scene.args.actors[0].pose], ['work', 'sit']);
  assert.doesNotThrow(() => validateToolArguments('compose_set', scene.args));
  assert.doesNotThrow(() => validateToolArguments('compose_set', readScene(sceneExample, { art: 'natural' }).args));
});

test('the scene keeps a place for each protagonist, turned to the viewer', async () => {
  const cast = [{ name: 'Dragón', size: 6 }, { name: 'Gato', size: 0.7 }, { name: 'Otro' }];
  const ask = replies({ palette: LAMP.palette, models: { lamp: { size: 1.6, draw: LAMP.draw } }, place: ['lamp 1 0', 'lamp 6 0'], spots: ['0 0 180 0', { x: 4, z: 1, turn: -90, y: 2 }] });
  const { spots, place } = await design('set', 'Un castillo', '', ask, cast);
  assert.match(ask.asked[0][0].brief, /^Un castillo[^]*1\) Dragón, 6 m; 2\) Gato, 0\.7 m/);
  assert.deepEqual(spots.map(spot => spot && [spot.x, spot.z, spot.turn, spot.y]), [[0, 0, 0, 0], [4, 1, -65, 2], undefined]);
  assert.deepEqual(place.map(p => p.x), [6]);
});

test('a scene lives without one of its models, not without most of them', () => {
  const broken = { size: 1, draw: ['nothing here'] }, lamp = { size: 1.6, draw: LAMP.draw }, notes = [];
  const base = { palette: LAMP.palette, place: ['lamp 0 0', 'bad 1 1'] };
  assert.deepEqual(readScene({ ...base, models: { lamp, bad: broken } }, { art: 'natural' }, notes).place.length, 1);
  assert.match(notes.join(), /bad/);
  assert.throws(() => readScene({ ...base, models: { lamp, bad: broken, worse: broken } }, { art: 'natural' }));
  assert.throws(() => readScene({ items: [] }, { art: 'natural' }), /models/);
});

test('a newcomer stands on free floor, between the scene and the camera', () => {
  const box = (...n) => new Box3(new Vector3(...n.slice(0, 3)), new Vector3(...n.slice(3)));
  const floor = box(-10, -0.1, -10, 10, 0, 10), tower = box(-1, 0, -1, 1, 5, 1), half = new Vector3(0.5, 1, 0.5);
  const spot = freeSpot(half, [floor, tower], new Vector3(), new Vector3(0, 0, 1));
  assert.ok(spot.z >= 1.5 && Math.abs(spot.x) < 1);
  // Behind a wall there is floor too, but nobody would see it.
  const wall = box(-3, 0, 1, 3, 3, 1.4);
  assert.ok(freeSpot(half, [floor, wall], new Vector3(), new Vector3(0, 0, 1)).z > 1.4);
  assert.deepEqual(freeSpot(half, [floor, box(1.8, 0, 2.8, 2.2, 0.2, 3.2)], new Vector3(2, 0, 3), new Vector3(0, 0, 1)), { x: 2, z: 3 });
  assert.deepEqual(freeSpot(half, [floor], new Vector3(2, 0, 3), new Vector3(0, 0, 1)), { x: 2, z: 3 });
});

test('copies in the same place become one part and keep their marks', async () => {
  const ask = replies({ ...LAMP, draw: [...LAMP.draw, 'burner b cyl 0,130,0 18,4,18 | row 4,1,0,0', 'lace* b box 0,20,-4 14,2,4 0,0,20 | fill c 0,0 4,2'] });
  const names = (await design('object', 'Un farol', '', ask)).design.parts.map(part => part.name).join(' ');
  assert.equal(ask.asked.length, 1);
  assert.match(names, /burner/);
  assert.match(names, /lace/);
});

test('someone who uses the editor in English never reads an error in Spanish', () => {
  const page = { hostname: 'retrovisor.iaen.es', protocol: 'https:', port: '', origin: 'https://retrovisor.iaen.es' };
  const wrong = [['sk-abcdefghijklmnop', 'm'], ['nothing', 'm'], ['https://a.example/v1?x=1', 'm'], ['http://localhost:1234/v1', 'm'], ['http://a.example/v1', 'm'],
    ['https://retrovisor.iaen.es/v1', 'm'], ['https://a.example/v1/models', 'm'], ['https://a.example/v1', 'a model']];
  for (const [url, model] of wrong) assert.throws(() => directTarget(url, model, page), error => {
    const text = inEnglish(error);
    assert.doesNotMatch(text, /[áéíóúñ«»]|\b(?:la|el|que|sin|para)\b|could not be built/, error.message);
    return true;
  });
  assert.match(inEnglish(Object.assign(Error('La cuenta…'), { code: '402' }), { provider: 'DeepSeek' }), /DeepSeek account .* credit/);
  assert.match(inEnglish(Error('Trazo 3 · Forma desconocida.')), /could not be built/);
  assert.equal(inEnglish(Error('Failed to fetch')), 'Failed to fetch');
});

test('the words of the sentence choose the style and name the language', () => {
  const styles = ['dibujo', 'espuma', 'cripta', 'cute', 'marioneta-espuma', 'marioneta-cripta', 'marioneta-ocaso', 'marioneta-cute'].map(id => ({ id }));
  const cases = { 'Una marioneta de un pirata': 'marioneta-espuma', 'A dark puppet of a queen': 'marioneta-cripta', 'Un títere adorable': 'marioneta-cute', 'Un pirata': 'dibujo', 'A cute dragon': 'cute' };
  for (const [text, id] of Object.entries(cases)) assert.equal(styleFor(text, styles), id, text);
  assert.equal(styleFor('Una marioneta', styles.slice(0, 4)), 'espuma');
  const asked = text => inItsLanguage({ instructions: 'Phrases in Spanish.', brief: text }, text);
  assert.deepEqual([asked('A pirate treasure chest').instructions, asked('Un cofre del tesoro').instructions], ['Phrases in English.', 'Phrases in Spanish.']);
  assert.match(asked('A pirate treasure chest').brief, /^A pirate treasure chest\n[^]*in English/);
  assert.match(asked('Drache').brief, /language of the request/);
});

test('a protagonist leaves the wall that crosses its place', () => {
  const box = (...n) => new Box3(new Vector3(...n.slice(0, 3)), new Vector3(...n.slice(3))), half = new Vector3(1, 1.5, 1), front = new Vector3(0, 0, 1);
  assert.deepEqual(comeForward({ x: 0, z: 0 }, half, [box(-4, 0, -3, 4, 4, -2), box(-0.5, 0, 0.8, 0.5, 0.6, 1.2)], front), { x: 0, z: 0 });
  assert.ok(comeForward({ x: 0, z: 0 }, half, [box(-4, 0, 1, 4, 4, 2)], front).z >= 2.8);
});

test('what several characters carry is one object, apart from their own plans', () => {
  const chest = { kind: 'object', name: 'Cofre', brief: 'Un cofre', shared: true, count: 2 };
  const parts = readParts({ parts: [{ kind: 'character', name: 'Pirata', brief: 'Un pirata', count: 2 }, chest] }, 'Dos piratas con un cofre');
  assert.deepEqual(parts.map(({ name, count, shared, carries }) => [name, count, shared, carries]), [['Pirata', 2, undefined, 'Cofre'], ['Cofre', 1, true, undefined]]);
  // One pair of hands carries it alone.
  const [, alone] = readParts({ parts: [{ kind: 'character', brief: 'Un pirata' }, chest] }, 'Un pirata con un cofre');
  assert.ok(!alone.shared && alone.count === 2);
  const plan = carrying({ nombre: 'A', brazos: { cuantos: 4, mano: 'garra', lleva: 'espada' } });
  assert.deepEqual(plan.brazos, [{ cuantos: 4, mano: 'garra', carga: true }]);
  assert.equal(carrying({ nombre: 'B' }).brazos[0].cuantos, 2);
});

test('a grid makes columns and rows around its place, on a slope too', async () => {
  const draw = rest => ({ name: 'Teclado', palette: { a: '#336E79', b: '#F9BE50' }, draw: ['base a box 0,10,0 100,20,60', 'key b box 0,21,0 6,4,6 | grid ' + rest] });
  const pattern = async rest => (await design('object', 'Un teclado', '', replies(draw(rest)))).design.parts.find(part => part.name === 'key').repeat;
  assert.deepEqual(await pattern('9,4 9,0,0 0,1,-9'), { count: 9, rows: 4, step: [0.09, 0, 0], rowStep: [0, 0.01, -0.09], centered: true });
  assert.deepEqual(await pattern('6,1 9,0,0 0,0,0'), { count: 6, step: [0.09, 0, 0], centered: true });
  assert.deepEqual(await pattern('1,3 9,0,0 0,0,9'), { count: 3, step: [0, 0, 0.09], centered: true });
});

test('keys left inside the machine come out, each row to its own height, and the rest stays', () => {
  const draw = ['body a box 0,20,0 100,40,60', 'bed b box 0,32,20 90,10,40 20,0,0', 'key c cyl 0,30,12 6,4,6 | grid 9,3 9,0,0 0,2,-8', 'dial c cyl 0,20,28 10,3,10 90,0,0', 'roof b box 0,37,0 90,5,50', 'lamp c ball 0,60,0 8,8,8'];
  const result = surfaceDetails(draw), keys = result.filter(row => row.startsWith('key'));
  assert.deepEqual([draw[0], draw[1], draw[4], draw[5]].filter(row => !result.includes(row)), []);
  assert.ok(keys.length >= 1 && keys.every(row => +row.split(/[\s,]+/)[4] > 38), keys.join());
  assert.match(result.find(row => row.startsWith('dial')), /^dial c cyl 0,20,3[01](\.\d)? /);
  assert.deepEqual(surfaceDetails(['rim l ring 0,32,0 108,10,100', 'hoop l ring 0,60,0 40,40,4']), ['rim l ring 0,32,0 108,100,10 90,0,0', 'hoop l ring 0,60,0 40,40,4']);
  // The examples keep every stroke that is not a pattern, feet included.
  for (const { draw } of objectExamples) assert.deepEqual(draw.filter(row => !/\| *(grid|row)/.test(row) && !surfaceDetails(draw).includes(row)), []);
});

test('a roof that opens upwards closes, and copies left in the air go back to the thing', () => {
  const draw = ['body a box 0,50,0 64,84,28', 'roofL b box -22,102,0 44,12,32 0,0,-30', 'roofR b box 22,102,0 44,12,32 0,0,30', 'rivet c ball -30,40,14 3,3,3 | grid 10,1 6,0,0 0,0,0'];
  assert.deepEqual(surfaceDetails(draw).slice(0, 3), [draw[0], 'roofL b box -22,102,0 44,12,32 0,0,30', 'roofR b box 22,102,0 44,12,32 0,0,-30']);
  assert.match(surfaceDetails(draw)[3], /^rivet c ball -3,40,/);
  const crossed = surfaceDetails(['wall a box 0,80,0 60,40,60', 'tejadoA b box 0,104,0 38,10,58 0,0,26', 'tejadoB b box 0,104,0 38,10,58 0,0,-26']);
  assert.ok(+crossed[1].split(/[\s,]+/)[3] < -10 && +crossed[2].split(/[\s,]+/)[3] > 10, crossed.join());
});

const block = (x, z, w, h, d, y = 0) => { const box = new Box3(new Vector3(x - w / 2, y, z - d / 2), new Vector3(x + w / 2, y + h, z + d / 2)); return { box, parts: [box.clone()] }; };

test('buildings drawn in the same place are parted, and what stands on one goes with it', () => {
  const things = [block(0, 0, 10, 30, 10), block(3, -2, 9, 20, 9), block(-4, 1, 8, 25, 8), block(3, -2, 1, 1, 1, 20), block(30, 0, 5, 5, 5)];
  const moves = spread(things), moved = things.slice(0, 3).map(({ box }, i) => box.clone().translate(new Vector3(moves[i].x, 0, moves[i].z)));
  assert.deepEqual(moves[0], { x: 0, z: 0 });
  for (const [i, a] of moved.entries()) for (const b of moved.slice(i + 1)) assert.ok(!a.intersectsBox(b));
  assert.deepEqual(moves[3], moves[1]);
  assert.deepEqual(moves[4], { x: 0, z: 0 });
});

test('a stall, a rug and touching walls are not a crash', () => {
  const stall = { box: new Box3(new Vector3(-2, 0, -2), new Vector3(2, 3, 2)), parts: [block(0, 0, 4, 0.2, 4, 2.8).box, block(-1.9, 0, 0.2, 3, 4).box, block(1.9, 0, 0.2, 3, 4).box] };
  assert.ok(buried(block(0, 0, 1, 1, 1), stall) === 0);
  assert.deepEqual(spread([stall, block(0, 0, 1, 1, 1), block(0, 0, 12, 0.1, 12), block(8, 0, 9, 4, 1)]), Array(4).fill({ x: 0, z: 0 }));
});

test('who flies gets open air in front of the camera, over the roofs if need be', () => {
  const half = new Vector3(1, 0.5, 1), ahead = new Vector3(0, 0, 1), street = [block(-8, 0, 10, 30, 40).box, block(8, 0, 10, 30, 40).box];
  const free = openAir({ x: 0, z: 0, y: 0 }, half, street, ahead);
  assert.deepEqual([free.x, free.z], [0, 0]);
  assert.ok(free.y > 10 && free.y < 20);
  const over = openAir({ x: 0, z: 0, y: 2 }, half, [block(0, 0, 60, 6, 60).box], ahead);
  assert.ok(over.y >= 6);
});

test('a flight is told from the words, and the place knows about it', () => {
  const parts = readParts({ parts: [{ kind: 'scene', brief: 'Una ciudad' }, { kind: 'character', brief: 'Una heroína volando' }, { kind: 'character', brief: 'Un gato con un avión que vuelas', flies: false }, { kind: 'object', brief: 'x', flies: true }] }, 'x');
  assert.deepEqual(parts.map(part => part.flies), [undefined, true, undefined, undefined]);
  assert.match(castNote([{ name: 'Ana', size: 2, flies: true }]), /1\) Ana, 2 m, FLYING/);
});

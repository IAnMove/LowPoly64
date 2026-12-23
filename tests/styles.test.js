import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationClip, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, NumberKeyframeTrack, SphereGeometry } from 'three';
import { bakeStyleMaps } from '../src/modules/styles/bake.js';
import { LAYERS, LOOKS, PLAIN, findLook } from '../src/modules/styles/looks.js';
import { modelMeshes, readModel } from '../src/modules/styles/model.js';
import { prepareStyle, unwrapPieces } from '../src/modules/styles/prepare.js';
import { gatherScene } from '../src/modules/styles/sources.js';

const box = (color, x = 0, size = 1) => { const m = new Mesh(new BoxGeometry(size, size, size), new MeshStandardMaterial({ color })); m.position.x = x; return m; };
const group = (...list) => { const g = new Group(); g.add(...list); return g; };

test('every style has its texts in both languages, a swatch and known layers', () => {
  const ids = LAYERS.map(([id]) => id);
  assert.equal(LOOKS.length, 10);
  assert.equal(new Set(LOOKS.map(l => l.id)).size, 10);
  for (const look of [...LOOKS, PLAIN]) {
    for (const text of [look.name, look.line, ...Object.values(look.caps).filter(Boolean)]) assert.ok(text.length === 2 && text.every(Boolean), look.id);
    assert.equal(look.swatch.length, 3);
    assert.ok(Object.keys(look.caps).every(id => ids.includes(id)), look.id);
    assert.equal(findLook(look.id), look);
  }
  assert.equal(findLook('nothing like it'), PLAIN);
});

test('a model of loose pieces is read at rest, with one bone per piece', () => {
  const hidden = box('#ffffff', 5), many = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#00ff00' }), 2);
  hidden.visible = false;
  many.setMatrixAt(0, new Matrix4().makeTranslation(0, 3, 0));
  many.setMatrixAt(1, new Matrix4().makeTranslation(0, 6, 0));
  const model = group(box('#ff0000'), box('#0000ff', 2), many, hidden);
  assert.equal(modelMeshes(model).length, 3);
  const { bones, data } = readModel(model);
  assert.equal(data.position.length / 9, 12 * 4);
  assert.equal(bones.length, 4);
  assert.deepEqual([...data.texels.tint.slice(0, 3)].map(Math.round), [255, 0, 0]);
  const heights = data.position.filter((_, i) => i % 3 === 1);
  assert.equal(Math.max(...heights), 6.5);
});

test('an empty model and one that is too large are refused by name', () => {
  assert.throws(() => readModel(new Group()), /EMPTY/);
  assert.throws(() => readModel(group(new Mesh(new SphereGeometry(1, 400, 200), new MeshStandardMaterial()))), /TOO_LARGE/);
});

test('loose pieces get an atlas of their own and keep their flat colours', () => {
  const { data } = readModel(group(box('#c03020'), box('#2040b0', 1.2, .8))), { uv } = unwrapPieces(data);
  assert.ok(uv.every(v => v >= 0 && v <= 1));
  const maps = prepareStyle({ pieces: data, options: { span: 1.5 } });
  assert.equal(maps.flat.length, maps.size ** 2 * 4);
  assert.equal(maps.detail.length, maps.flat.length);
  assert.deepEqual([...maps.colours].sort(), ['#2040b0', '#c03020']);
});

test('light painted on a colour does not become another colour', () => {
  // One square with two inks, each darker towards the bottom.
  const size = 512, image = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) image.set([...(x < size / 2 ? [210, 140, 50] : [40, 120, 170]).map(v => v * (.72 + .28 * y / size)), 255], (y * size + x) * 4);
  const model = { position: Float32Array.of(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0), normal: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1), uv: Float32Array.of(0, 0, 1, 0, 1, 1, 0, 1), index: Uint32Array.of(0, 1, 2, 0, 2, 3) };
  const maps = bakeStyleMaps(model, image, { size, span: 1, colours: ['#d28c32', '#2878aa'] });
  const seen = new Set();
  for (let q = 0; q < size * size; q += 97) seen.add(maps.flat.slice(q * 4, q * 4 + 3).join());
  assert.equal(seen.size, 2);
});

test('figures of one scene keep their own movement', () => {
  const people = [0, 1].map(i => {
    const person = group(box('#888888', i));
    person.children[0].name = 'root';
    person.userData.animationClips = [new AnimationClip('walk', 1, []), new AnimationClip('idle', 1, [new NumberKeyframeTrack('root.position[x]', [0, 1], [0, i])])];
    return person;
  });
  const all = gatherScene(people), clips = all.userData.animationClips;
  assert.deepEqual(clips.map(c => c.name), ['idle', 'idle']);
  assert.deepEqual(clips.map(c => c.tracks[0].name.split('.')[0]), people.map(p => p.children[0].uuid));
  assert.equal(people[0].userData.animationClips[1].tracks[0].name, 'root.position[x]');
});

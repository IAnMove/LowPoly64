import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Bone, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, TorusGeometry } from 'three';
import init, { reduce } from '../src/modules/reduce/engine/molde.js';
import { readMesh, writeMesh } from '../src/modules/reduce/exchange.js';
import { countTriangles, lighten, withoutBacks, withoutLayers } from '../src/modules/reduce/reduce.js';
import { readModel } from '../src/modules/styles/model.js';
import { unwrapPieces } from '../src/modules/styles/prepare.js';

let ready;
// The same engine as in the browser, without a worker.
async function molde(jobs) {
  await (ready ??= readFile(new URL('../src/modules/reduce/engine/molde_bg.wasm', import.meta.url)).then(bytes => init({ module_or_path: bytes })));
  return jobs.map(({ glb, ratio, limits: l }) => reduce(glb, ratio, l.error, l.motion, l.silhouette, l.normal, l.uv, l.frames).into_bytes());
}
const material = (name, more) => Object.assign(new MeshStandardMaterial({ color: '#c04020', ...more }), { name });
const ring = (name = 'ring', detail = 40) => new Mesh(new TorusGeometry(1, .4, detail, detail * 2), material(name));
// Strands of one triangle, drawn from both sides.
function hair(count) {
  const at = new Float32Array(count * 9), index = [];
  for (let i = 0; i < count; i++) { at.set([i % 50, 0, i / 50, i % 50 + .2, 0, i / 50, i % 50, 1, i / 50], i * 9); index.push(i * 3, i * 3 + 1, i * 3 + 2, i * 3, i * 3 + 2, i * 3 + 1); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(count * 9).fill(.577), 3));
  g.setIndex(index);
  return new Mesh(g, material('pelo'));
}

test('the layers of a fleece and the back of the hair are not counted twice', () => {
  const one = new Group(), other = new Group();
  one.add(ring('fibra0'), ring('fibra1'), ring('fibra2'), ring('piel0'));
  other.add(ring('fibra1'));
  assert.deepEqual(withoutLayers([...one.children, ...other.children]).map(m => m.material.name), ['fibra0', 'piel0', 'fibra1']);
  const locks = hair(600), single = withoutBacks(locks);
  assert.equal(single.index.count / 3, 600);
  assert.equal(single.userData.open, true);
  assert.equal(locks.geometry.index.count / 3, 1200);
  const plain = ring();
  assert.equal(withoutBacks(plain), plain.geometry);
});

test('Molde makes a mesh lighter and the original stays as it was', async () => {
  const mesh = ring(), before = mesh.geometry.index.count, { geometries, after, before: counted } = await lighten([mesh], { budget: 2000, molde });
  const light = geometries.get(mesh);
  assert.equal(counted, 6400);
  assert.ok(after <= 2000 && after > 500, String(after));
  assert.equal(mesh.geometry.index.count, before);
  assert.deepEqual(Object.keys(light.attributes).sort(), ['normal', 'position', 'uv']);
  light.computeBoundingBox();
  mesh.geometry.computeBoundingBox();
  assert.ok(light.boundingBox.max.distanceTo(mesh.geometry.boundingBox.max) < .05);
  assert.equal(readModel(mesh, [mesh], geometries).data.position.length / 9, after);
});

test('the parts with their own material and the bones survive', async () => {
  const g = new TorusGeometry(1, .4, 40, 80), count = g.attributes.position.count, joint = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { joint[i * 4] = +(g.attributes.position.getY(i) > 0); weight[i * 4] = 1; }
  g.setAttribute('skinIndex', new BufferAttribute(joint, 4));
  g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  g.addGroup(0, 9600, 0);
  g.addGroup(9600, 9600, 1);
  const mesh = new SkinnedMesh(g, [material('a'), material('b')]), bones = [new Bone(), new Bone()];
  bones[0].add(bones[1]);
  mesh.add(bones[0]);
  mesh.bind(new Skeleton(bones));
  const poses = note => { note(); bones[1].position.y = .2; mesh.updateMatrixWorld(true); note(); bones[1].position.y = 0; mesh.updateMatrixWorld(true); };
  const { geometries, after } = await lighten([mesh], { budget: 3000, poses, molde }), light = geometries.get(mesh);
  assert.ok(after <= 3000);
  assert.deepEqual(light.groups.map(p => p.materialIndex), [0, 1]);
  assert.equal(light.groups.reduce((n, p) => n + p.count, 0), light.index.count);
  for (let i = 0; i < light.attributes.position.count; i++) assert.equal(light.attributes.skinIndex.getX(i), +(light.attributes.position.getY(i) > 0));
});

test('hair gives up whole strands, spread over the head, and shares its colours', async () => {
  const locks = hair(2000), { geometries, after } = await lighten([locks], { budget: 1000, molde }), light = geometries.get(locks);
  assert.ok(after <= 1000 && after >= 990, String(after));
  assert.ok(light.index.array.at(-1) > 5900);
  const { open, data } = readModel(locks, [locks], geometries), { uv } = unwrapPieces(data);
  assert.equal(open, true);
  assert.ok(data.fine.every(Boolean));
  assert.equal(new Set(Array.from({ length: after }, (_, i) => uv.slice(i * 6, i * 6 + 6).join())).size, 1);
});

test('a mesh goes to Molde and back without changes', () => {
  const { geometry: g } = ring('x', 12), spans = [{ start: 0, count: g.index.count, materialIndex: 0 }], back = readMesh(writeMesh(g, g.index.array, spans), spans);
  assert.deepEqual([...back.index.array], [...g.index.array]);
  for (const name of ['position', 'normal', 'uv']) assert.deepEqual(back.attributes[name].array, g.attributes[name].array);
});

test('what cannot be made light enough is refused by name', async () => {
  assert.equal(countTriangles([ring()]), 6400);
  await assert.rejects(lighten([ring()], { budget: 1000, molde: async jobs => jobs.map(() => undefined) }), /TOO_LARGE/);
});

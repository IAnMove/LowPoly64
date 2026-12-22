import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { draw, skinGLB } from '../object-api.js';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { decimate } from '../src/modules/objects/skin-mesh.js';

const fixture = name => JSON.parse(fs.readFileSync(new URL('../src/data/psx/' + name + '.json', import.meta.url)));
const fox = () => prepareDirect('actor', fixture('flash-finishes').fox.reply).design;

function read(glb) {
  const json = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + json)), start = 28 + json;
  const data = id => {
    const a = doc.accessors[id], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const [size, get] = { 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] }[a.componentType];
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, k) => glb[get](start + v.byteOffset + (a.byteOffset ?? 0) + (i * n + k) * size)));
  };
  return { doc, data, attributes: doc.meshes[0].primitives[0].attributes };
}

test('a recorded Flash character becomes one skinned mesh within the PSX budget', () => {
  const design = fox(), before = JSON.stringify(design), result = skinGLB(design);
  assert.ok(result.ok);
  assert.equal(JSON.stringify(design), before, 'the recipe is not modified');
  assert.ok(result.stats.triangles <= 900 && result.stats.pieces === 42);
  for (const name of ['leg_left', 'leg_right', 'arm_left', 'arm_right', 'arm_right_low'])
    assert.ok(result.skin.bones.includes(name), name);
  const { doc, data, attributes } = read(result.glb);
  assert.equal(doc.meshes.length, 1);
  assert.equal(doc.images.length, 1);
  assert.deepEqual(doc.animations.map(a => a.name), ['idle', 'walk', 'run', 'jump', 'wave', 'attack', 'fall', 'talk', 'cheer', 'hit', 'dance']);
  for (const w of data(attributes.WEIGHTS_0)) assert.ok(Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-4);
  for (const j of data(attributes.JOINTS_0)) assert.ok(j.every(b => b < result.stats.bones));
  for (const n of data(attributes.NORMAL)) assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-3);
  for (const uv of data(attributes.TEXCOORD_0)) assert.ok(uv.every(v => v >= 0 && v <= 1));
});

test('the clips loop without a jump', () => {
  const { doc, data } = read(skinGLB(fox()).glb);
  for (const a of doc.animations) if (a.extras.loop) for (const s of a.samplers) {
    // A turn and its negative are the same turn.
    const v = data(s.output), last = v.at(-1), sign = last.length === 4 && v[0].reduce((n, x, i) => n + x * last[i], 0) < 0 ? -1 : 1;
    v[0].forEach((x, i) => assert.ok(Math.abs(x - sign * last[i]) < 1e-5, a.name));
  }
});

test('floating hands are joined to the body the author declared', () => {
  const reply = JSON.parse(fs.readFileSync(new URL('../src/data/benchmark/rv-01.json', import.meta.url)))
    .base.b.results.find(r => r.id === 'correo').content;
  const result = skinGLB(prepareDirect('actor', JSON.parse(reply)).design);
  const joined = Object.fromEntries(result.skin.joined.map(j => [j.piece, j.to]));
  assert.equal(joined.brazoDer, 'cuerpo');
  assert.equal(joined.manoDer, 'brazoDer');
});

test('part names never change the geometry', () => {
  const design = fox(), ids = new Map(design.parts.map((p, i) => [p.name, 'q' + i]));
  const renamed = JSON.parse(JSON.stringify(design), (k, v) => ['name', 'to', 'on', 'mirrorAbout'].includes(k) && ids.has(v) ? ids.get(v) : v);
  assert.deepEqual(skinGLB(renamed).glb.subarray(-20000), skinGLB(design).glb.subarray(-20000));
});

test('a quadruped gets four independent legs', () => {
  const plan = draw({ name: 'Bestia', draw: [
    'cuerpo #884433 Z 0,40,-38,22,22 0,42,-18,36,36 0,42,10,40,40 0,48,28,28,30',
    'cuello #884433 path 0,52,26,24 0,68,38,18 0,82,46,17', 'cabeza #884433 Z 0,88,34,18,16 0,90,48,28,24 0,82,72,14,9',
    'pd* #884433 path 16,40,20,15 20,22,18,11 20,6,20,12', 'pt* #884433 path 15,42,-26,19 20,24,-32,13 19,6,-28,12',
  ] }, { profile: 'actor', finish: 'psx' });
  assert.ok(plan.ok);
  const { bones } = skinGLB(plan.design).skin;
  for (const name of ['foreleg_left', 'foreleg_right', 'hindleg_left', 'hindleg_right']) assert.ok(bones.includes(name), name);
});

test('an assembly with only hard parts and bad options are rejected with a cause', () => {
  const box = { format: 'retrovisor-object', version: 1, name: 'Caja', parts: [{ name: 'caja', shape: 'box', size: [1, 1, 1] }] };
  assert.equal(skinGLB(box).ok, false);
  assert.equal(skinGLB(fox(), { look: 'n64' }).ok, false);
  assert.equal(skinGLB(fox(), { triangles: 5 }).ok, false);
});

test('decimation keeps a closed surface', () => {
  const vertices = [], faces = [], n = 12;
  for (let i = 0; i <= n; i++) for (let j = 0; j < 2 * n; j++) {
    if ((i === 0 || i === n) && j) continue;
    const a = Math.PI * i / n, b = Math.PI * j / n;
    vertices.push([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]);
  }
  const id = (i, j) => i === 0 ? 0 : i === n ? vertices.length - 1 : 1 + (i - 1) * 2 * n + j % (2 * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < 2 * n; j++) {
    if (i) faces.push([id(i, j), id(i, j + 1), id(i + 1, j)]);
    if (i < n - 1) faces.push([id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]);
  }
  const small = decimate({ vertices, faces }, 100), edges = new Map();
  assert.ok(small.faces.length <= 100 && small.faces.length > 60);
  for (const f of small.faces) for (let k = 0; k < 3; k++) {
    const key = [f[k], f[(k + 1) % 3]].sort((a, b) => a - b).join();
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.ok([...edges.values()].every(c => c === 2));
});

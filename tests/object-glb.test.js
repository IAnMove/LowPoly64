import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { AnimationMixer, Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { capabilities, compile, exportGLB, sampleMotion } from '../object-api.js';
import { printDesign, wheelDesign } from './fixtures/object-bridge.js';

function split(glb) {
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const end = 20 + glb.readUInt32LE(12);
  assert.equal(glb.toString('ascii', 16, 20), 'JSON');
  const doc = JSON.parse(glb.toString('utf8', 20, end));
  assert.equal(glb.readUInt32LE(end), glb.length - end - 8);
  assert.equal(doc.buffers.length, 1);
  assert.equal(doc.buffers[0].uri, undefined);
  const bin = glb.subarray(end + 8);
  assert.equal(bin.length, doc.buffers[0].byteLength);
  const bytes = (id) => {
    const { byteOffset, byteLength } = doc.bufferViews[id];
    assert.equal(byteOffset % 4, 0);
    assert.ok(byteOffset + byteLength <= bin.length);
    return bin.subarray(byteOffset, byteOffset + byteLength);
  };
  return { doc, bytes };
}

function near(a, b, label) {
  assert.equal(a.length, b.length);
  assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 0.00005), label + ': ' + a + ' vs ' + b);
}

const lift = {
  name: 'Table', parts: [
    { name: 'foot', shape: 'box', size: [1, 0.25, 1] },
    { name: 'table', use: 'wheel', at: [0, 1.2, 0] },
    { name: 'panel', shape: 'box', size: [1, 0.15, 2], at: [2, 1, 0], rotation: [13, 30, 25] },
  ],
  motion: { target: 'table', kind: 'lift', amount: -0.5, seconds: 2,
    followers: [{ target: 'panel', kind: 'hinge', pivotFace: 'back', axis: 'x', amount: -85, cycles: 2 }] },
};

test('GLB reopens with real pivots, independent copies, followers and matching world matrices at every key', async () => {
  const designs = [lift, wheelDesign, ...['locomotive', 'walker', 'chest', 'windmill', 'factory'].map((template) => ({ template }))];
  for (const design of designs) {
    const original = compile(design);
    const out = exportGLB(design);
    assert.ok(out.ok, JSON.stringify(out.issues));
    assert.deepEqual(out.glb, exportGLB(design).glb);
    assert.ok(!JSON.stringify(out).includes('"glb"'));
    const { scene, animations } = await new GLTFLoader().parseAsync(
      out.glb.buffer.slice(out.glb.byteOffset, out.glb.byteOffset + out.glb.length), '');
    const nodes = new Map(), joints = [];
    scene.traverse((node) => {
      if (node.isMesh) nodes.set(node.userData.retrovisor_id, node);
      if (node.userData.retrovisor_role === 'joint') joints.push(node);
    });
    assert.equal(nodes.size, original.pieceCount);
    assert.equal(joints.length, original.joints.length);
    assert.equal(animations.length, 1);
    const bounds = new Box3().setFromObject(scene, true);
    for (const key of ['min','max']) near(bounds[key].toArray(), original.bounds[key], key);
    joints.forEach((node, i) => {
      const expected = original.joints[i];
      near(node.position.toArray(), expected.pivot, node.name);
      assert.equal(node.userData.retrovisor_axis, expected.axis);
      assert.deepEqual(node.userData.retrovisor_range, expected.range);
      for (const id of expected.pieces) assert.ok(node.getObjectByName(id)?.isMesh, id);
    });
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(animations[0]).play();
    const times = Array.from({ length: 33 }, (_, i) => original.joints[0].seconds * i / 32);
    const samples = sampleMotion(design, { times });
    for (const frame of samples.frames) {
      mixer.setTime(frame.time);
      scene.updateMatrixWorld(true);
      for (const p of original.pieces) {
        const i = samples.pieces.indexOf(p.id);
        const expected = i < 0 ? p.transform.matrix : frame.matrices[i];
        near(nodes.get(p.id).matrixWorld.toArray(), expected, original.name + ' ' + p.id + ' t=' + frame.time);
      }
    }
  }
});

test('indexed pixel art remains upright, embedded, unmodulated and nearest-filtered', () => {
  const { glb, stats } = exportGLB(printDesign, { animation: false });
  const { doc, bytes } = split(glb);
  assert.equal(doc.animations, undefined);
  assert.equal(stats.joints, 1);
  assert.equal(stats.textures, 4);
  assert.equal(doc.samplers[0].magFilter, 9728);
  const compiled = compile(printDesign);
  for (const node of doc.nodes.filter((n) => n.mesh !== undefined)) {
    const part = compiled.pieces.find((p) => p.id === node.name);
    const texture = compiled.materials.find((m) => m.id === part.material).texture;
    const prim = doc.meshes[node.mesh].primitives[0];
    const pbr = doc.materials[prim.material].pbrMetallicRoughness;
    assert.equal(pbr.baseColorFactor, undefined);
    const image = doc.images[doc.textures[pbr.baseColorTexture.index].source];
    assert.equal(image.uri, undefined);
    const png = bytes(image.bufferView);
    const raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
    const width = png.readUInt32BE(16);
    assert.equal(width, texture.width);
    for (const [y, row] of texture.rows.entries()) {
      const start = (texture.height - y - 1) * (1 + width * 3) + 1;
      const expected = Array.from(row, (v) => texture.palette[parseInt(v, 16)].slice(1)).join('');
      assert.equal(raw.toString('hex', start, start + width * 3), expected.toLowerCase());
    }
    const uv = bytes(doc.accessors[prim.attributes.TEXCOORD_0].bufferView);
    for (const [i, [u, v]] of part.mesh.uv.entries()) {
      near([uv.readFloatLE(i * 8), uv.readFloatLE(i * 8 + 4)], [u, 1 - v], node.name);
    }
  }
});

test('all catalog families export, repeated meshes are shared and invalid options cannot name a file', () => {
  for (const family of capabilities().families) {
    for (const design of family.examples) {
      const out = exportGLB(design);
      assert.ok(out.ok, JSON.stringify(out.issues));
      assert.equal(out.stats.pieces, compile(design).pieceCount);
      split(out.glb);
    }
  }
  const { doc } = split(exportGLB({ name: 'array', program: 'a=box(1,1,1) | repeat(5,2,0,0)' }).glb);
  assert.equal(doc.nodes.length, 5);
  assert.equal(doc.meshes.length, 1);
  for (const bad of [false, null, { path: '../file' }, { animation: 1 }, { uri: 'http://example.invalid' }]) {
    const out = exportGLB(wheelDesign, bad);
    assert.equal(out.ok, false);
    assert.equal(out.issues[0].code, 'INVALID_OPTION');
    assert.equal(out.glb, undefined);
  }
  const error = exportGLB({template: 'unknown'});
  assert.equal(error.issues[0].code, 'UNKNOWN_TEMPLATE');
});

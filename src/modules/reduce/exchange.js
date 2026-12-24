// What Molde needs to know of one mesh, as a GLB, and the lighter mesh that
// comes back. Every vertex it returns is one of the original ones, with its
// colours, texture place and bones.
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { glbWriter } from '../objects/glb-writer.js';

const plain = a => {
  if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized) return a.array.subarray(0, a.count * a.itemSize);
  const v = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) v[i * a.itemSize + c] = a.getComponent(i, c);
  return v;
};
const bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
export const indexOf = g => g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);

/** @param spans the parts of the index that share a material  @param poses matrices of every bone, one list per pose */
export function writeMesh(geometry, index, spans, poses = []) {
  const writer = glbWriter('mesh'), { doc, block } = writer, { position, normal, uv, color, skinIndex, skinWeight } = geometry.attributes, count = position.count;
  const add = (array, type, componentType, items, target, more = {}) => doc.accessors.push({ bufferView: block(bytes(array), target), componentType, count: items, type, ...more }) - 1;
  const at = plain(position), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < at.length; i++) { low[i % 3] = Math.min(low[i % 3], at[i]); high[i % 3] = Math.max(high[i % 3], at[i]); }
  const attributes = { POSITION: add(at, 'VEC3', 5126, count, 34962, { min: low, max: high }) };
  if (normal) attributes.NORMAL = add(plain(normal), 'VEC3', 5126, count, 34962);
  if (uv) attributes.TEXCOORD_0 = add(plain(uv), 'VEC2', 5126, count, 34962);
  if (color) attributes.COLOR_0 = add(plain(color), color.itemSize === 4 ? 'VEC4' : 'VEC3', 5126, count, 34962);
  const node = { mesh: 0 };
  if (skinIndex && poses.length) {
    const joints = new Uint16Array(count * 4), weights = plain(skinWeight).slice(), bones = poses[0].length;
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let j = 0; j < 4; j++) { joints[i * 4 + j] = skinIndex.getComponent(i, j); sum += weights[i * 4 + j]; }
      for (let j = 0; j < 4; j++) weights[i * 4 + j] = sum ? weights[i * 4 + j] / sum : +!j;
    }
    attributes.JOINTS_0 = add(joints, 'VEC4', 5123, count, 34962);
    attributes.WEIGHTS_0 = add(weights, 'VEC4', 5126, count, 34962);
    node.skin = 0;
    // Bones without parents: each pose already says where they end up.
    const times = add(Float32Array.from(poses, (_, i) => i), 'SCALAR', 5126, poses.length), channels = [], samplers = [];
    const p = new Vector3(), q = new Quaternion(), s = new Vector3();
    for (let b = 0; b < bones; b++) {
      const t = new Float32Array(poses.length * 3), r = new Float32Array(poses.length * 4), k = new Float32Array(poses.length * 3);
      poses.forEach((pose, i) => { pose[b].decompose(p, q, s); p.toArray(t, i * 3); q.toArray(r, i * 4); s.toArray(k, i * 3); });
      doc.nodes.push({ translation: [...t.subarray(0, 3)], rotation: [...r.subarray(0, 4)], scale: [...k.subarray(0, 3)] });
      for (const [path, array, type] of [['translation', t, 'VEC3'], ['rotation', r, 'VEC4'], ['scale', k, 'VEC3']]) {
        channels.push({ sampler: samplers.push({ input: times, output: add(array, type, 5126, poses.length), interpolation: 'STEP' }) - 1, target: { node: b, path } });
      }
    }
    doc.skins = [{ joints: Array.from({ length: bones }, (_, b) => b) }];
    if (poses.length > 1) doc.animations = [{ channels, samplers }];
  }
  doc.scenes[0].nodes = [...doc.nodes.keys(), doc.nodes.push(node) - 1];
  doc.materials = spans.map((_, i) => ({ name: String(i) }));
  doc.meshes.push({ primitives: spans.map(({ start, count: n }, i) => ({ attributes, material: i, indices: add(Uint32Array.from(index.subarray(start, start + n)), 'SCALAR', 5125, n, 34963) })) });
  return writer.finish();
}

/** @returns a geometry with the same attributes and one group per part */
export function readMesh(glb, spans) {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), text = view.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + text))), bin = 28 + text;
  const read = id => {
    const a = doc.accessors[id], b = doc.bufferViews[a.bufferView], size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], [bytes, get] = { 5121: [1, 'getUint8'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] }[a.componentType];
    const from = bin + (b.byteOffset ?? 0) + (a.byteOffset ?? 0), step = b.byteStride ?? size * bytes, out = new (a.componentType === 5126 ? Float32Array : Uint32Array)(a.count * size);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) out[i * size + c] = view[get](from + i * step + c * bytes, true);
    return { array: out, size };
  };
  const names = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' }, parts = doc.meshes[0].primitives, geometry = new BufferGeometry(), lists = {}, index = [];
  let first = 0;
  parts.forEach((part, i) => {
    const own = read(part.indices).array;
    geometry.addGroup(index.length, own.length, spans[i].materialIndex);
    for (const v of own) index.push(v + first);
    for (const [name, id] of Object.entries(part.attributes)) (lists[name] ??= []).push(read(id));
    first += lists.POSITION[i].array.length / 3;
  });
  for (const [name, list] of Object.entries(lists)) {
    const all = new list[0].array.constructor(list.reduce((n, l) => n + l.array.length, 0));
    let at = 0;
    for (const l of list) { all.set(l.array, at); at += l.array.length; }
    geometry.setAttribute(names[name], new BufferAttribute(name === 'JOINTS_0' ? Uint16Array.from(all) : all, list[0].size));
  }
  geometry.setIndex(index);
  return geometry;
}

/** Where the bones of a mesh are now, seen from the mesh at rest. */
export const bonePose = ({ skeleton }) => skeleton.bones.map((b, i) => new Matrix4().multiplyMatrices(b.matrixWorld, skeleton.boneInverses[i]));

// From the surfaces of clay.js to an ordinary object: few triangles, one set of
// textures with the colour, the relief, the shine and the soft shadow, and a GLB
// that travels like any other one.
import { Vector3, WebGLRenderer } from 'three';
import { Captura } from '../characters/bake/captura.js';
import { cartas, colocar } from '../characters/bake/cartas.js';
import { compacta, elige, tangentes } from '../characters/bake/exporta.js';
import { Glb, jpg } from '../characters/bake/gltf.js';
import { MeshoptSimplifier } from '../characters/bake/meshopt_simplifier.js';
import { vestir } from '../characters/engine/formas.js';
import { piel } from '../characters/engine/piel.js';
import { matterOf, sculpt } from './clay.js';

const PLAIN = { glass: { rough: 0.06, metal: 0.1 }, light: { rough: 0.4, metal: 0, glow: 0.55 } };
const CLEAR = { glass: 0.26, light: 0.2 };
const linear = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const join = (lists, Type) => {
  const all = new Type(lists.reduce((n, list) => n + list.length, 0));
  let at = 0;
  for (const list of lists) { all.set(list, at); at += list.length; }
  return all;
};
const links = meshes => {
  let base = 0;
  return join(meshes.map(({ idx, pos }) => { const own = idx.map(i => i + base); base += pos.length / 3; return own; }), Uint32Array);
};
const rest = () => new Promise(done => setTimeout(done));

// The same surface with the triangles that its shape needs.
function slim(mesh, share) {
  const n = mesh.pos.length / 3, near = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { near.set(mesh.nor.subarray(i * 3, i * 3 + 3), i * 6); near.set(mesh.col.subarray(i * 3, i * 3 + 3), i * 6 + 3); }
  const few = mesh.idx.length < 600 ? mesh.idx : MeshoptSimplifier.simplifyWithAttributes(mesh.idx, mesh.pos, 3, near, 6, [0.5, 0.5, 0.5, 0.3, 0.3, 0.3], null, Math.max(240, Math.floor(mesh.idx.length * share / 3) * 3), 0.006)[0];
  const { de, idx } = compacta(few, n), next = { idx };
  for (const [key, wide] of [['pos', 3], ['nor', 3], ['col', 3], ['den', 1], ['m1', 4], ['m2', 4], ['ex', 3]]) next[key] = elige(mesh[key], de, wide);
  next.veta = mesh.veta ? elige(mesh.veta, de, 3) : new Float32Array(de.length * 3);
  return next;
}

// A pane is lighter towards the sky, with a wide gleam across: flat glass of one colour looks like cardboard.
function gleam({ pos, col }) {
  const low = [0, 1, 2].map(() => Infinity), high = [0, 1, 2].map(() => -Infinity);
  for (let i = 0; i < pos.length; i++) { low[i % 3] = Math.min(low[i % 3], pos[i]); high[i % 3] = Math.max(high[i % 3], pos[i]); }
  const [w, h, d] = high.map((v, k) => v - low[k] || 1), long = w >= d ? 0 : 2, wide = Math.max(w, d);
  const bell = (x, middle, half) => Math.max(0, 1 - ((x - middle) / half) ** 2);
  for (let i = 0; i < pos.length; i += 3) {
    const up = (pos[i + 1] - low[1]) / h, u = (pos[i + long] - low[long]) / wide, across = (u + (1 - up) * Math.min(1, h / wide)) / (1 + Math.min(1, h / wide));
    const lit = 0.7 + 0.4 * up, shine = 0.3 * bell(across, 0.4, 0.13) + 0.16 * bell(across, 0.62, 0.05);
    for (let k = 0; k < 3; k++) col[i + k] = Math.min(1, col[i + k] * lit + shine);
  }
}

// A lamp or a lit window is almost white in the middle.
function warm({ pos, col }) {
  const low = [0, 1, 2].map(() => Infinity), high = [0, 1, 2].map(() => -Infinity);
  for (let i = 0; i < pos.length; i++) { low[i % 3] = Math.min(low[i % 3], pos[i]); high[i % 3] = Math.max(high[i % 3], pos[i]); }
  const middle = low.map((v, k) => (v + high[k]) / 2), half = low.map((v, k) => (high[k] - v) / 2 || 1);
  for (let i = 0; i < pos.length; i += 3) {
    const far = Math.min(1, Math.hypot(...middle.map((v, k) => (pos[i + k] - v) / half[k])) / 1.45), white = 0.55 * (1 - far * far);
    for (let k = 0; k < 3; k++) col[i + k] = col[i + k] * (1 - white) + white;
  }
}

/** A renderer for several objects. Call `close` when they are done. */
export function kiln() {
  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas'), antialias: false });
  return { capture: new Captura(renderer), close() { renderer.dispose(); renderer.forceContextLoss(); } };
}

/** `group` is the object made of pieces and `design` what the model drew. Returns the bytes of a GLB of the same size and in the same place. */
export async function bakeClay(group, design, { capture, texture = 2048, triangles = 26000, detail } = {}) {
  await MeshoptSimplifier.ready;
  const { surfaces, rest: others, back } = sculpt(group, design, { detail }), glb = new Glb(), primitives = [];
  await rest();
  // What has no solid of its own keeps its mesh and gets the same material.
  for (const { mesh, matrix, part } of others) {
    const geometry = mesh.geometry.clone().applyMatrix4(matrix), own = part ?? { material: 'paint', color: '#' + mesh.material.color.getHexString() };
    if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
    if (matrix.determinant() < 0) { const list = geometry.index.array; for (let i = 0; i < list.length; i += 3) [list[i], list[i + 1]] = [list[i + 1], list[i]]; }
    surfaces.push({ mesh: vestir(geometry, matterOf(own)), part: own });
  }
  const total = surfaces.reduce((n, { mesh }) => n + mesh.idx.length / 3, 0), share = Math.min(1, triangles / total);
  for (const one of surfaces) {
    if (PLAIN[one.part.material]) { one.mesh = { ...one.mesh, col: one.mesh.col.slice() }; (one.part.material === 'glass' ? gleam : warm)(one.mesh); }
    one.mesh = slim(one.mesh, share);
  }
  await rest();
  const scale = new Vector3().setFromMatrixScale(back).x, e = back.elements;
  const place = pos => { const out = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = pos[i + k] * scale + e[12 + k]; return out; };
  const put = ({ pos, nor, idx, uv, tan, tint }, material) => {
    const attributes = { POSITION: glb.dato(place(pos), 'VEC3', { destino: 34962, rango: true }), NORMAL: glb.dato(nor, 'VEC3', { destino: 34962 }) };
    if (uv) attributes.TEXCOORD_0 = glb.dato(uv, 'VEC2', { destino: 34962 });
    if (tint) attributes.COLOR_0 = glb.dato(tint, 'VEC3', { destino: 34962 });
    if (tan) attributes.TANGENT = glb.dato(tan, 'VEC4', { destino: 34962 });
    primitives.push({ attributes, indices: glb.dato(idx, 'SCALAR', { destino: 34963 }), material: glb.j.materials.push(material) - 1 });
  };
  const baked = surfaces.filter(({ part, mesh }) => !PLAIN[part.material] && mesh.idx.length);
  if (baked.length) {
    const meshes = baked.map(({ mesh }) => mesh), whole = { idx: links(meshes) };
    for (const [key, Type] of [['pos', Float32Array], ['nor', Float32Array], ['col', Float32Array], ['den', Float32Array], ['m1', Float32Array], ['m2', Float32Array], ['ex', Float32Array], ['veta', Float32Array]]) whole[key] = join(meshes.map(mesh => mesh[key]), Type);
    const sheet = cartas(whole.pos, whole.idx), S = texture;
    for (const c of sheet.cajas) c.k = 1;
    colocar(sheet.cajas, S, 3);
    const uv = new Float32Array(sheet.de.length * 2);
    for (let i = 0; i < sheet.de.length; i++) {
      const c = sheet.cajas[sheet.carta[i]];
      uv[i * 2] = (c.x + sheet.uv[i * 2] * c.s) / S;
      uv[i * 2 + 1] = (c.y + sheet.uv[i * 2 + 1] * c.s) / S;
    }
    const laid = { idx: sheet.idx };
    for (const [key, wide] of [['pos', 3], ['nor', 3], ['col', 3], ['den', 1], ['m1', 4], ['m2', 4], ['ex', 3], ['veta', 3]]) laid[key] = elige(whole[key], sheet.de, wide);
    const skin = piel(laid, { uViento: { value: new Vector3() } }, { VETA: '' }), geometry = skin.geometry, canvas = capture.lienzo(S);
    const attribute = geometry.attributes.position.constructor;
    geometry.setAttribute('aAt', new attribute(uv, 2));
    geometry.setAttribute('aVeta', new attribute(laid.veta, 3));
    geometry.setAttribute('aTg', new attribute(sheet.dirU, 3));
    capture.hornear(skin.material, geometry, canvas, true);
    const layers = [0, 1, 2].map(i => capture.lee(canvas, i, Uint8Array));
    canvas.dispose();
    geometry.dispose();
    skin.material.dispose();
    capture.derrama(layers, S);
    const [colour, orm, normal] = await Promise.all([jpg(layers[0], S, S), jpg(layers[1], S, S, 0.86), jpg(layers[2], S, S, 0.9)]);
    const image = (bytes, name) => ({ index: glb.textura(bytes, 'image/jpeg', name) }), mixed = image(orm, 'orm');
    const along = tangentes(laid.pos, laid.nor, uv, laid.idx), tan = new Float32Array(along.length / 3 * 4).fill(1);
    for (let i = 0; i < along.length / 3; i++) tan.set(along.subarray(i * 3, i * 3 + 3), i * 4);
    put({ ...laid, uv, tan }, { name: 'Clay', pbrMetallicRoughness: { baseColorTexture: image(colour, 'color'), metallicRoughnessTexture: mixed, metallicFactor: 1, roughnessFactor: 1 }, normalTexture: image(normal, 'normal'), occlusionTexture: { ...mixed, strength: 0.9 } });
  }
  const plain = new Map();
  for (const one of surfaces) if (PLAIN[one.part.material] && one.mesh.idx.length) {
    const key = one.part.material + one.part.color + !!one.clear;
    plain.set(key, [...(plain.get(key) ?? []), one]);
  }
  for (const list of plain.values()) {
    const { part, clear } = list[0], meshes = list.map(({ mesh }) => mesh), { rough, metal, glow } = PLAIN[part.material], colour = linear(part.color);
    if (glow) glb.usa('KHR_materials_emissive_strength');
    put({ pos: join(meshes.map(m => m.pos), Float32Array), nor: join(meshes.map(m => m.nor), Float32Array), idx: links(meshes), tint: join(meshes.map(m => m.col), Float32Array) },
      { name: part.material, ...(clear && { alphaMode: 'BLEND' }), pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, clear ? CLEAR[part.material] : 1], metallicFactor: metal, roughnessFactor: rough }, ...(glow && { emissiveFactor: colour, extensions: { KHR_materials_emissive_strength: { emissiveStrength: glow } } }) });
  }
  glb.j.meshes.push({ name: 'Clay', primitives });
  glb.j.nodes.push({ name: 'Clay', mesh: 0 });
  glb.j.scenes.push({ nodes: [0] });
  return { bytes: glb.fin(), triangles: primitives.reduce((n, p) => n + glb.j.accessors[p.indices].count / 3, 0) };
}

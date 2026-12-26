// From a list of soft shapes to things that can be seen: cloth, fur, metal, glass.
import * as THREE from 'three';
import { sculpt } from '../mesh.js';
import { fleece, strands } from '../fabric.js';
import { cloth, blend } from '../card.js';
import { around } from './shapes.js';

const HARD = { metal: { roughness: 0.3, metalness: 0.85 }, plastic: { roughness: 0.28, metalness: 0 }, glow: { roughness: 0.5, metalness: 0 }, glass: { roughness: 0.06, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false } };
export const isHard = fabric => Object.hasOwn(HARD, fabric);
const SOFT = {
  felt: { nap: 0.014, layers: 8, grain: 4.2 }, velvet: { nap: 0.02, layers: 11, grain: 4.4 }, satin: { nap: 0.006, layers: 5, grain: 5 }, towel: { nap: 0.05, layers: 13, grain: 2 },
  knit: { nap: 0.034, layers: 13, grain: 2.3 }, fleece: { nap: 0.026, layers: 13, grain: 3.2 },
};
/** How a fabric is made: its layers and, if it has any, its long hair. `area` is about 1 for a head. */
export function weave(fabric, { color = 0x888888, tips, area = 1, seam = 0, small = false } = {}) {
  if (SOFT[fabric]) return { fleece: { ...SOFT[fabric], ...(small && { nap: SOFT[fabric].nap * 0.7 }), seam } };
  const w = cloth(fabric, color, tips === undefined ? blend(color, 0xffffff, 0.35) : '#' + tips.toString(16).padStart(6, '0'), area);
  if (small) for (const f of w.fur ?? []) f.len *= small === true ? 0.5 : small;
  return w;
}
export function hardMesh(m, fabric, color) {
  const g = new THREE.BufferGeometry(), look = HARD[fabric];
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, ...look, ...(fabric === 'glow' && { emissive: color, emissiveIntensity: 1 }) }));
  o.castShadow = fabric !== 'glass';
  o.receiveShadow = fabric !== 'glass';
  return o;
}
/** Puts on `into` the mesh with its cloth. */
export function dress(m, into, fabric, shared, { defs = {}, ...op } = {}) {
  if (!m.idx.length) return;
  if (isHard(fabric)) { into.add(hardMesh(m, fabric, op.color)); return; }
  const w = weave(fabric, op);
  into.add(fleece(m, shared, defs, w.fleece));
  for (const f of w.fur ?? []) into.add(strands(m, shared, defs, { ...f, ...op.hair }));
}
/** Sews pieces of several fabrics as one thing: one mesh for each fabric. */
export function sew({ pieces, cuts = [], mouth, box, cell = 0.026 }, fabric, shared, op = {}) {
  const G = new THREE.Group(), kinds = new Map();
  for (const p of pieces) { const f = p.fabric ?? fabric; if (!kinds.has(f)) kinds.set(f, []); kinds.get(f).push(p); }
  for (const [f, P] of kinds) {
    const B = box ?? around(P), size = Math.max(B[3] - B[0], B[4] - B[1], B[5] - B[2]);
    const m = sculpt({ pieces: P, cuts, mouth, box: B, cell: Math.max(Math.min(cell, isHard(f) ? 0.02 : 1), size / 110) }), first = P[0].c;
    dress(m, G, f, shared, { color: typeof first === 'function' ? first(0, 0, 0) : first, area: Math.min(1.4, Math.max(0.08, size * size * 0.3)), small: size < 1.3 && Math.max(0.22, size * 0.34), ...op });
  }
  return G;
}

/**
 * Seats a piece on a body: what floats comes down until it touches, and what was
 * swallowed comes out along `out`. `w` holds the piece, in the space of `solid`.
 */
export function seat(w, solid, out) {
  w.updateMatrixWorld(true);
  const P = [], v = new THREE.Vector3(), home = w.position.clone();
  w.traverse(o => { const a = !o.isInstancedMesh && !o.geometry?.isInstancedBufferGeometry && o.geometry?.attributes.position; if (a) for (let i = 0, n = Math.max(1, a.count / 260 | 0); i < a.count; i += n) P.push(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).sub(home).toArray()); });
  if (!P.length) return;
  const at = (q, p = w.position) => solid(q[0] + p.x, q[1] + p.y, q[2] + p.z);
  for (let k = 0; k < 8; k++) {
    let near = 9, q0; for (const q of P) { const e = at(q); if (e < near) { near = e; q0 = q; } }
    if (near < 0.004) break;
    const e = 0.02, [x, y, z] = [q0[0] + w.position.x, q0[1] + w.position.y, q0[2] + w.position.z];
    v.set(solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e));
    if (v.lengthSq() < 1e-9) break;
    w.position.addScaledVector(v.normalize(), -near - 0.02);
  }
  for (let k = 0; k < 14 && P.reduce((n, q) => n + (at(q) < 0), 0) > P.length * 0.72; k++) w.position.addScaledVector(out, 0.04);
}

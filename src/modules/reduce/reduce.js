// Lighter copies of the meshes of a heavy model. The model is not changed.
// First goes what is drawn twice. The rest is for Molde, which removes
// triangles and checks the shape, the outline and some poses.
import { BufferAttribute, BufferGeometry } from 'three';
import { bonePose, indexOf, readMesh, writeMesh } from './exchange.js';

// Beyond this the memory of a browser tab is not enough.
export const MAX_INPUT = 1500000;
// Each try allows more change than the one before. In percent of the size, and degrees.
const LIMITS = [
  { error: .4, motion: .8, silhouette: 1.5, normal: 17, uv: 5 },
  { error: 1.2, motion: 2.4, silhouette: 4, normal: 35, uv: 24 },
  { error: 3, motion: 6, silhouette: 10, normal: 70, uv: 200 },
];

const copies = mesh => mesh.isInstancedMesh ? mesh.count : 1;
const faces = (mesh, geometry = mesh.geometry) => copies(mesh) * Math.floor((geometry.index?.count ?? geometry.attributes.position.count) / 3);
export const countTriangles = meshes => meshes.reduce((n, m) => n + faces(m), 0);

// The fleece of a character is one skin drawn several times, each a little
// further out and with fewer fibres. A style brings a surface of its own.
const layer = mesh => /^fibra(\d+)/.exec([mesh.material].flat()[0]?.name ?? '')?.[1];
// The loader gives each layer a parent of its own, so the skeleton tells whose it is.
const owner = mesh => mesh.skeleton?.bones[0] ?? mesh.parent;
export function withoutLayers(meshes) {
  const based = new Set(meshes.filter(m => layer(m) === '0').map(owner));
  return meshes.filter(m => !(Number(layer(m)) > 0 && based.has(owner(m))));
}

function withIndex(geometry, index, groups = []) {
  const next = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) next.setAttribute(name, attribute);
  next.setIndex(new BufferAttribute(index, 1));
  groups.forEach(g => next.addGroup(g.start, g.count, g.materialIndex));
  next.userData = { ...geometry.userData };
  return next;
}
const spansOf = (mesh, geometry) => Array.isArray(mesh.material) && geometry.groups.length ? geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
// Keeps the triangles that `wanted(first corner)` chooses, part by part.
function choose(mesh, geometry, index, wanted) {
  const out = [], groups = [];
  for (const { start, count, materialIndex } of spansOf(mesh, geometry)) {
    const from = out.length;
    for (let i = start; i + 2 < Math.min(index.length, start + count); i += 3) if (wanted(i)) out.push(index[i], index[i + 1], index[i + 2]);
    groups.push({ start: from, count: out.length - from, materialIndex });
  }
  return withIndex(geometry, Uint32Array.from(out), geometry.groups.length ? groups : []);
}

// Hair and leaves are often drawn once from each side. One side is enough when
// the style draws both.
export function withoutBacks(mesh) {
  const { geometry } = mesh, index = indexOf(geometry), seen = new Set(), twins = new Set(), size = geometry.attributes.position.count;
  // A corner number and a turn: the same three corners the other way round are the back.
  const key = (a, b, c) => { while (a > b || a > c) [a, b, c] = [b, c, a]; return (BigInt(a) * BigInt(size) + BigInt(b)) * BigInt(size) + BigInt(c); };
  for (let i = 0; i + 2 < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    if (seen.has(key(a, c, b))) twins.add(i); else seen.add(key(a, b, c));
  }
  if (!twins.size) return geometry;
  const next = choose(mesh, geometry, index, i => !twins.has(i));
  next.userData.open = true;
  return next;
}

// Thousands of tiny separate pieces: hair, feathers, grass.
function strands(geometry) {
  const index = geometry.index.array, up = Int32Array.from({ length: geometry.attributes.position.count }, (_, i) => i);
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i + 2 < index.length; i += 3) { up[find(index[i + 1])] = find(index[i]); up[find(index[i + 2])] = find(index[i]); }
  const ids = new Map();
  for (let i = 0; i < index.length; i += 3) { const r = find(index[i]); if (!ids.has(r)) ids.set(r, ids.size); }
  return ids.size > 500 && index.length / 3 / ids.size <= 12 ? i => ids.get(find(index[i])) : undefined;
}

// Its licence and those of its parts are in public/molde-notices.txt.
// A few engines at once, each with one mesh.
export async function moldeInWorkers(jobs, { signal } = {}) {
  const results = [], workers = [], queue = jobs.map((job, i) => [job, i]);
  const run = async () => {
    let worker;
    while (queue.length) {
      signal?.throwIfAborted();
      const [job, i] = queue.shift();
      if (!worker) { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); workers.push(worker); }
      const answer = await new Promise(resolve => {
        worker.onmessage = e => resolve(e.data);
        worker.onerror = e => { e.preventDefault(); resolve({ error: e.message }); };
        worker.postMessage(job);
      });
      results[i] = answer.bytes;
      if (!answer.bytes) { console.warn('Molde:', answer.error); worker.terminate(); worker = undefined; }
    }
  };
  try { await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, Math.min(4, (navigator.hardwareConcurrency ?? 2) - 1))) }, run)); }
  finally { workers.forEach(w => w.terminate()); }
  return results;
}

/**
 * @param meshes the visible meshes of one model, at rest
 * @param poses puts the model in one pose after another and calls back in each
 * @returns the meshes to draw, the `geometries` to use instead of theirs, and the triangles before and after
 */
export async function lighten(meshes, { budget, poses, molde = moldeInWorkers } = {}) {
  const before = countTriangles(meshes), list = withoutLayers(meshes), geometries = new Map(), total = () => list.reduce((n, m) => n + faces(m, geometries.get(m)), 0);
  if (before > MAX_INPUT) throw new RangeError('TOO_LARGE');
  const answer = () => ({ meshes: list, geometries, before, after: total() });
  const hair = [], solid = [];
  for (const mesh of list) {
    const once = withoutBacks(mesh), geometry = once === mesh.geometry ? withIndex(once, indexOf(once), once.groups) : once, strand = strands(geometry);
    // Whoever paints the model needs to know which triangles are too thin for a drawing.
    if (strand) geometry.userData.fine = true;
    geometries.set(mesh, geometry);
    (strand ? hair : solid).push({ mesh, geometry, strand, count: faces(mesh, geometry) });
  }
  if (total() <= budget) return answer();

  const sum = parts => parts.reduce((n, p) => n + p.count, 0), hairs = sum(hair), solids = sum(solid);
  // Hair takes what the body leaves, and never less than two fifths.
  const room = Math.max(budget * .4, budget - solids);
  if (hairs > room) for (const { mesh, geometry, strand } of hair) {
    const keep = room / hairs, index = geometry.index.array;
    geometries.set(mesh, choose(mesh, geometry, index, i => { const s = strand(i); return Math.floor((s + 1) * keep) > Math.floor(s * keep); }));
  }
  if (total() <= budget) return answer();

  const matrices = new Map(solid.filter(p => p.mesh.isSkinnedMesh).map(p => [p.mesh, []]));
  if (matrices.size) { const note = () => matrices.forEach((l, mesh) => l.push(bonePose(mesh))); if (poses) poses(note); else note(); }
  const ratio = Math.max(.005, .97 * (budget - Math.min(hairs, room)) / solids);
  let work = solid.filter(p => p.count / copies(p.mesh) > 60);
  for (const limits of LIMITS) {
    const jobs = work.map(({ mesh, geometry }) => {
      const spans = spansOf(mesh, geometry).filter(s => s.count > 0).map(s => ({ ...s, count: Math.min(s.count, geometry.index.count - s.start) })), pose = matrices.get(mesh);
      return { spans, glb: writeMesh(geometry, geometry.index.array, spans, pose), ratio, limits: { ...limits, frames: Math.max(2, pose?.length ?? 2) } };
    });
    const done = await molde(jobs.map(({ glb, ratio, limits }) => ({ glb, ratio, limits })));
    work.forEach((part, i) => {
      if (!done[i]) return;
      const next = readMesh(done[i], jobs[i].spans);
      next.userData = { ...part.geometry.userData };
      if (!part.geometry.groups.length) next.clearGroups();
      if (faces(part.mesh, next) < faces(part.mesh, geometries.get(part.mesh))) geometries.set(part.mesh, next);
    });
    if (total() <= budget) return answer();
    // Only what is still far from its share is tried again.
    work = work.filter(p => faces(p.mesh, geometries.get(p.mesh)) > p.count * ratio * 1.1);
    if (!work.length) break;
  }
  throw new RangeError('TOO_LARGE');
}

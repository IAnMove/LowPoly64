import * as THREE from 'three';
import { createCustomGeometry } from './custom-geometries.js';
import { applyVertexColors } from './vertex-colors.js';

// Each block is a complete copy. Translate the block as a unit so the relative
// heights of, for example, trunk and branches are unchanged on a slope.
export function groundCopies(group, stride, root) {
  const surfaces = [];
  root.updateMatrixWorld(true);
  root.traverseVisible(node => {
    if (node.isMesh && node.userData.isTerrain) surfaces.push(node);
  });
  const fail = message => { throw Object.assign(new Error(message), { code: 'VALIDATION_ERROR' }); };
  if (!surfaces.length) fail('No terrain found. Add terrain or omit snap_to_terrain.');
  if (group.children.length % stride) fail('A terrain block must contain a whole number of parts.');
  const top = Math.max(...surfaces.map(node => new THREE.Box3().setFromObject(node).max.y)) + 1;
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0,-1,0);
  group.updateMatrixWorld(true);
  const moves = [];
  for (let i = 0; i < group.children.length; i += stride) {
    const block = group.children.slice(i, i + stride);
    const box = new THREE.Box3();
    for (const part of block) box.expandByObject(part, true);
    box.getCenter(ray.ray.origin);
    ray.ray.origin.y = top;
    const hit = ray.intersectObjects(surfaces, false)[0];
    if (!hit) fail('Copy ' + (1 + i / stride) + ' is outside the terrain. Move it inside or omit snap_to_terrain.');
    const delta = hit.point.y - box.min.y;
    if (block.some(child => Math.abs(child.position.y + delta) > 1000))
      fail('The terrain placement would exceed the editor height limit.');
    moves.push({ block, delta });
  }
  for (const { block, delta } of moves) for (const part of block) part.position.y += delta;
  group.updateMatrixWorld(true);
}

// Integer hash and smooth value noise keep a saved seed independent of Math.random.
function hash(x, z, seed) {
  let n = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const smooth = x => THREE.MathUtils.smoothstep(x, 0, 1);
function noise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const sample = j => THREE.MathUtils.lerp(hash(xi, j, seed), hash(xi + 1, j, seed), smooth(x - xi));
  return THREE.MathUtils.lerp(sample(zi), sample(zi + 1), smooth(z - zi));
}

export function terrainGeometry({
  size: [width, depth], color, edge_color, style = 'hills', height = Math.min(width, depth) * 0.1,
  seed = 1, segments: cells = 22, flat_radius: flat = 0,
}) {
  const vertices = [], faces = [], colors = [];
  const base = new THREE.Color(color);
  const edge = edge_color ? new THREE.Color(edge_color) : base.clone().multiplyScalar(0.55);
  const dx = width / cells, dz = depth / cells;
  // All triangles overlapping the guaranteed clearing must be level, including
  // triangles whose corners happen to be just outside the requested disk.
  const pad = flat ? Math.hypot(dx, dz) * 1.4 : 0;
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      const x = (i - cells / 2 + (i && i < cells ? (hash(i,j,seed + 1) - 0.5) * 0.34 : 0)) * dx;
      const z = (j - cells / 2 + (j && j < cells ? (hash(i,j,seed + 2) - 0.5) * 0.34 : 0)) * dz;
      const u = x / width, v = z / depth;
      const radius = Math.hypot(x, z), rim = Math.hypot(u, v) * 2;
      const level = smooth((radius - flat - pad) / (Math.min(width, depth) * 0.19));
      const n = 0.72 * noise(u * 5, v * 5, seed) + 0.28 * noise(u * 12, v * 12, seed);
      const ridge = style === 'plain' ? 0
        : style === 'island' ? 0.16 * n - smooth((rim + (n - 0.5) * 0.23 - 0.59) * 2.5)
        : style === 'valley' ? (0.32 + n * 0.68) * smooth(Math.abs(u) * 2)
        : n * (0.32 + 0.68 * smooth(rim));
      vertices.push([x, height * level * ridge, z]);
      const shade = base.clone().lerp(edge, smooth(rim * 0.88 + 0.28 * (n - 0.5)));
      shade.multiplyScalar(0.83 + 0.22 * n + 0.11 * hash(i,j,seed + 3));
      colors.push('#' + shade.getHexString());
      if (!i || !j) continue;
      const d = vertices.length - 1, c = d - 1, b = d - cells - 1, a = b - 1;
      if (hash(i, j, seed) < 0.5) faces.push([a,c,b], [b,c,d]);
      else faces.push([a,c,d], [a,d,b]);
    }
  }
  const geometry = createCustomGeometry(vertices, faces);
  applyVertexColors(geometry, colors);
  return geometry;
}

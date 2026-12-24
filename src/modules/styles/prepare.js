// The slow half of a style, away from the page: one unwrap for a model made of
// loose pieces, and the maps that every style reads.
import { bake, charts, pack } from '../objects/skin-atlas.js';
import { faceVector } from '../objects/skin-mesh.js';
import { texelReader } from '../objects/texel-reader.js';
import { ATLAS, bakeStyleMaps } from './bake.js';

// Gives every triangle a place of its own in one atlas. Those of the hair
// (`fine`) are smaller than a texel there, so they share a sample of their colour.
export function unwrapPieces({ position, normal, group, fine, texels }) {
  const count = position.length / 9, ids = new Map(), tris = [];
  let lo = Infinity, hi = -Infinity;
  for (const v of position) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const step = (hi - lo || 1) * 1e-5, three = (a, i) => [a[i], a[i + 1], a[i + 2]];
  for (let t = 0; t < count; t++) {
    const p = [0, 3, 6].map(o => three(position, t * 9 + o));
    const v = p.map(q => { const key = group[t] + ':' + q.map(x => Math.round(x / step)).join(); if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key); });
    tris.push({ group: group[t], t, v, p, n: [0, 3, 6].map(o => three(normal, t * 9 + o)) });
  }
  const read = texelReader(texels), samples = new Map(), own = fine?.some(Boolean) ? tris.filter(tri => !fine[tri.t]) : tris;
  if (own !== tris) {
    const area = own.reduce((sum, { p: [a, b, c] }) => sum + Math.hypot(...faceVector(a, b, c)) / 2, 0), side = .025 * Math.sqrt(Math.max(area, .05 * (hi - lo) ** 2));
    for (const tri of tris) if (fine[tri.t]) {
      const colour = read(tri.t, 1 / 3, 1 / 3), key = colour.map(v => v >> 4).join();
      if (!samples.has(key)) {
        const sample = { group: -1 - samples.size, t: -1, v: [0, 1, 2].map(k => 's' + samples.size + k), p: [[0, 0, 0], [side, 0, 0], [0, side, 0]], n: [[0, 0, 1], [0, 0, 1], [0, 0, 1]], colour };
        samples.set(key, sample);
        own.push(sample);
      }
      tri.sample = samples.get(key);
    }
  }
  const list = charts(own, () => 1);
  let size = ATLAS, layout;
  // Thousands of separate pieces need more room for the gaps between them.
  try { layout = pack(list, size); } catch { size *= 2; layout = pack(list, size); }
  const texel = (tri, w, out) => { (tri.colour ?? read(tri.t, w[1], w[2])).forEach((v, a) => { out[a] = v; }); };
  const [rgb] = bake(own, list, layout, size, texel), image = new Uint8Array(size * size * 4), uv = new Float32Array(count * 6);
  for (let q = 0; q < size * size; q++) { image.set(rgb.subarray(q * 3, q * 3 + 3), q * 4); image[q * 4 + 3] = 255; }
  // The last corner of a sliver has no texels of its own.
  tris.forEach((tri, t) => ((tri.sample ?? tri).uv ?? [[0, 0], [0, 0], [0, 0]]).forEach((c, k) => { uv[t * 6 + k * 2] = c[0]; uv[t * 6 + k * 2 + 1] = c[1]; }));
  return { uv, image, size };
}

export function prepareStyle({ model, image, options, pieces }) {
  if (!pieces) return bakeStyleMaps(model, image, options);
  const { uv, image: colour, size } = unwrapPieces(pieces), index = Uint32Array.from({ length: pieces.position.length / 3 }, (_, i) => i);
  const maps = bakeStyleMaps({ position: pieces.position, normal: pieces.normal, uv, index }, colour, { ...options, size, loose: true });
  return { ...maps, uv, colour };
}

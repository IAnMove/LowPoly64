import { Box3, Vector3 } from 'three';

// These geometries have convex, aligned rings in their own Y frame.
// Read the compiler's actual vertices, including scale and lathe shoulders.
// Discard cap centers and the duplicated vertices at the UV seam.
const supported = new Set(['cube', 'cylinder', 'cone', 'taperedBox', 'pyramid', 'lathe', 'limbLoft', 'sphere']);

function ringAtLevel(points) {
  const box = new Box3().setFromPoints(points);
  const mid = box.getCenter(new Vector3());
  const radius = box.getSize(new Vector3()).length();
  if (radius < 1e-8) return [mid];
  const unique = [];
  for (const point of points) {
    if (point.distanceTo(mid) < radius * 1e-7 || unique.some((p) => p.distanceTo(point) < radius * 1e-7)) continue;
    unique.push(point);
  }
  const angle = (v) => (Math.atan2(v.z - mid.z, v.x - mid.x) + 2 * Math.PI + 1e-6) % (2 * Math.PI);
  return unique.sort((a, b) => angle(a) - angle(b));
}

function sections(leaf) {
  const levels = new Map();
  for (const v of leaf.surface.points) {
    if (!levels.has(v.y)) levels.set(v.y, []);
    levels.get(v.y).push(v);
  }
  return [...levels].sort(([a], [b]) => a - b).map(([y, points]) => ({ y, ring: ringAtLevel(points) }));
}

export function surfaceBand(part, base, path, invalid) {
  if (!base) invalid(path + '/on', 'Choose an earlier body for the band.');
  const leaf = base.leaves[0];
  if (base.leaves.length !== 1 || !supported.has(leaf.geometry.type))
    invalid(path + '/on', 'Band needs one box, taper, pyramid, cylinder, cone, sphere, loft or lathe.');
  const [low, high] = part.range;
  if (high - low < 0.0001) invalid(path + '/range', 'Use two increasing heights from 0 to 1.');
  const rows = sections(leaf);
  const n = Math.max(...rows.map((r) => r.ring.length));
  if (n < 3 || rows.some(({ ring }) => ring.length !== n && ring.length !== 1))
    invalid(path + '/on', 'Choose a body with matching cross sections.');
  const bottom = rows[0].y, height = rows.at(-1).y - bottom;
  const from = bottom + height * low, to = bottom + height * high;
  const levels = [from, ...rows.map((row) => row.y).filter((y) => y > from + 1e-8 && y < to - 1e-8), to];
  const scale = new Vector3().setFromMatrixScale(leaf.matrix);
  const vertices = [], faces = [];
  const quad = (a, b, c, d) => faces.push([a, b, c], [c, d, a]);
  for (const [level, y] of levels.entries()) {
    const k = rows.findIndex((r, i) => i > 0 && y <= r.y + 1e-8);
    const a = rows[k - 1], b = rows[k];
    const t = (y - a.y) / (b.y - a.y);
    const ring = Array.from({ length: n }, (_, j) =>
      a.ring[j % a.ring.length].clone().lerp(b.ring[j % b.ring.length], t).multiply(scale));
    const mid = new Box3().setFromPoints(ring).getCenter(new Vector3());
    for (const point of ring) {
      const normal = point.clone().sub(mid);
      if (normal.lengthSq() < 1e-12) invalid(path + '/range', 'Keep the band away from a pointed tip.');
      vertices.push(point, point.clone().add(normal.setLength(part.thickness ?? 0.01)));
    }
    const offset = level * n * 2;
    for (let j = 0; j < n; j++) {
      const p = offset + 2 * j, q = offset + 2 * ((j + 1) % n);
      if (level === 0) quad(p, p + 1, q + 1, q);
      if (level === levels.length - 1) quad(p, q, q + 1, p + 1);
      if (level > 0) {
        const u = p - 2 * n, v = q - 2 * n;
        quad(u + 1, p + 1, q + 1, v + 1);
        quad(u, v, q, p);
      }
    }
  }
  const frame = leaf.matrix.clone().scale(new Vector3(1, 1, 1).divide(scale));
  const center = new Box3().setFromPoints(vertices).getCenter(new Vector3());
  const local = vertices.map((p) => p.sub(center).toArray());
  const at = center.applyMatrix4(frame).toArray();
  return { geometry: { type: 'custom', vertices: local, faces }, at, matrix: frame.setPosition(0, 0, 0) };
}

import { Vector3 } from 'three';

// A closed chamfered cuboid. Each corner has one vertex per adjacent face.
export function bevel(size, fraction = 0.18) {
  const cut = Math.min(...size) * fraction;
  const vertices = [];
  const faces = [];
  const polygon = (indices) => {
    const [a, b, c] = indices.map((i) => new Vector3(...vertices[i]));
    if (b.sub(a).cross(c.sub(a)).dot(a) < 0) indices.reverse();
    for (let i = 2; i < indices.length; i++) faces.push([indices[0], indices[i - 1], indices[i]]);
  };
  const id = (corner, axis) => corner * 3 + axis;
  for (let corner = 0; corner < 8; corner++) {
    for (let axis = 0; axis < 3; axis++) {
      vertices.push(
        size.map((length, i) => (corner & (1 << i) ? 1 : -1) * (length / 2 - (i === axis ? 0 : cut))),
      );
    }
    polygon([0, 1, 2].map((axis) => id(corner, axis)));
  }
  for (let axis = 0; axis < 3; axis++) {
    const j = (axis + 1) % 3,
      k = (axis + 2) % 3;
    for (const start of [0, 1 << axis]) {
      polygon(
        [start, start | (1 << j), start | (1 << j) | (1 << k), start | (1 << k)].map((n) => id(n, axis)),
      );
    }
    for (let start = 0; start < 8; start++) {
      if (start & (1 << axis)) continue;
      const end = start | (1 << axis);
      polygon([id(start, j), id(start, k), id(end, k), id(end, j)]);
    }
  }
  return { type: 'custom', vertices, faces };
}

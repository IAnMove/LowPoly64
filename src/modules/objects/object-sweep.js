import { Box3, Vector3, Quaternion } from 'three';

// Section centers are explicit. Transport the previous cross section along
// the curve so a vertical tangent never flips the sides of the tube.
export function sweep(path, where, invalid) {
  const sides = 6;
  const points = path.map(([x, y, z]) => new Vector3(x, y, z));
  const directions = [];
  for (const [i, p] of points.entries()) {
    const diameter = path[i][3];
    if (diameter < 0.01 || diameter > 100)
      invalid(where + '/' + i + '/3', 'Use a diameter between 0.01 and 100.');
    if (i === 0) continue;
    const edge = p.clone().sub(points[i - 1]);
    if (edge.length() < 0.01) invalid(where + '/' + i, 'Keep consecutive centers at least 0.01 apart.');
    directions.push(edge.normalize());
  }
  const vertices = [],
    faces = [];
  const normal = directions[0].clone();
  const seed = Math.abs(normal.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  const u = seed.addScaledVector(normal, -normal.dot(seed)).normalize();
  const turn = new Quaternion();
  for (const [i, p] of points.entries()) {
    if (i > 0) {
      const incoming = directions[i - 1],
        outgoing = directions[i] || incoming;
      if (incoming.dot(outgoing) < -0.95) invalid(where + '/' + i, 'Add a bend before reversing direction.');
      const tangent = incoming.clone().add(outgoing).normalize();
      u.applyQuaternion(turn.setFromUnitVectors(normal, tangent));
      normal.copy(tangent);
    }
    const v = new Vector3().crossVectors(normal, u);
    for (let j = 0; j < sides; j++) {
      const angle = (Math.PI * 2 * j) / sides;
      const r = path[i][3] / 2;
      vertices.push(
        p
          .clone()
          .addScaledVector(u, r * Math.cos(angle))
          .addScaledVector(v, r * Math.sin(angle)),
      );
      if (i === 0) continue;
      const a = (i - 1) * sides + j,
        b = (i - 1) * sides + ((j + 1) % sides);
      faces.push([a, b, a + sides], [b, b + sides, a + sides]);
    }
  }
  const last = vertices.length - sides;
  for (let i = 1; i < sides - 1; i++) faces.push([0, i + 1, i], [last, last + i, last + i + 1]);
  const center = new Box3().setFromPoints(vertices).getCenter(new Vector3());
  return {
    at: center.toArray(),
    geometry: { type: 'custom', vertices: vertices.map((v) => v.sub(center).toArray()), faces },
  };
}

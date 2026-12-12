// Axis-aligned CSG. Partition on the exact planes of the operands rather than
// sampling at a fixed resolution. Each cell has constant membership throughout.
export function rectangularSolid(part, path, invalid) {
  const fail = (message) => invalid(path + '/ops', message);
  const boxes = [{ op: 'add', size: part.size, at: [0, 0, 0] }, ...part.ops].map(({ op, size, at }) => ({
    op,
    ranges: size.map((length, i) => [-1, 1].map((s) => +(at[i] + (s * length) / 2).toFixed(8))),
  }));
  const axes = [0, 1, 2];
  const planes = axes.map((i) => [...new Set(boxes.flatMap((b) => b.ranges[i]))].sort((a, b) => a - b));
  const inside = (p) => {
    let filled = false;
    for (const { op, ranges } of boxes) {
      const hit = ranges.every(([min, max], i) => min < p[i] && p[i] < max);
      if (op === 'intersect') filled &&= hit;
      else if (hit) filled = op === 'add';
    }
    return filled;
  };
  const offsets = [1, 20, 400]; // at most 18 planes per dimension, leave a border
  const key = ([x, y, z]) => x + y * 20 + z * 400;
  const cells = (axes) => {
    const result = new Set();
    for (let z = 0; z < axes[2].length - 1; z++)
      for (let y = 0; y < axes[1].length - 1; y++)
        for (let x = 0; x < axes[0].length - 1; x++) {
          const index = [x, y, z];
          if (inside(index.map((v, i) => (axes[i][v] + axes[i][v + 1]) / 2))) result.add(key(index));
        }
    return result;
  };
  const indices = (k) => [k % 20, Math.floor(k / 20) % 20, Math.floor(k / 400)];
  const occupied = cells(planes);
  if (!occupied.size) fail('The result is empty. Reduce the cut or move the intersection.');
  // Drop unused internal planes (e.g. after a second operation fills a hole).
  const grid = planes.map((points, i) => {
    const active = new Set();
    for (const k of occupied) {
      const index = indices(k)[i];
      if (!occupied.has(k - offsets[i])) active.add(index);
      if (!occupied.has(k + offsets[i])) active.add(index + 1);
    }
    return points.filter((_, index) => active.has(index));
  });
  const filled = new Set();
  for (const k of occupied) {
    const cell = indices(k).map((v, i) => grid[i].indexOf(planes[i][v]));
    if (!cell.includes(-1)) filled.add(key(cell));
  }
  const vertices = [],
    faces = [],
    ids = new Map();
  function vertex(index) {
    const k = key(index);
    if (!ids.has(k)) {
      ids.set(k, vertices.length);
      vertices.push(index.map((v, i) => grid[i][v]));
    }
    return ids.get(k);
  }
  for (const cell of filled)
    for (const axis of axes)
      for (const sign of [-1, 1]) {
        if (filled.has(cell + sign * offsets[axis])) continue;
        const ring = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].map(([u, v]) => {
          const index = indices(cell);
          index[axis] += sign > 0 ? 1 : 0;
          index[(axis + 1) % 3] += u;
          index[(axis + 2) % 3] += v;
          return vertex(index);
        });
        if (sign < 0) ring.reverse();
        const [a, b, c, d] = ring;
        faces.push([a, b, c], [a, c, d]);
        if (faces.length > 2048 || vertices.length > 1024)
          fail('Too many faces. Split this solid into two parts.');
      }
  // The link of each vertex must be one cycle. This also rejects corners
  // touching at just a point, which a simple edge count would miss.
  const links = vertices.map(() => new Map());
  const pinch = () => fail('Parts touch along an edge or point. Overlap them or leave a gap.');
  for (const face of faces)
    for (const i of axes) {
      const link = links[face[i]],
        a = face[(i + 1) % 3];
      if (link.has(a)) pinch();
      link.set(a, face[(i + 2) % 3]);
    }
  for (const link of links) {
    const first = link.keys().next().value;
    let a = first;
    while (link.has(a)) {
      const next = link.get(a);
      link.delete(a);
      a = next;
    }
    if (a !== first || link.size) pinch();
  }
  return { type: 'custom', vertices, faces };
}

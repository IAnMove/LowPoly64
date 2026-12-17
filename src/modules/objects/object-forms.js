import { ShapeUtils, Vector2 } from 'three';

const EPS = 1e-8;
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const edge = (loop, i) => [loop[i], loop[(i + 1) % loop.length]];
function intersects(a, b, c, d) {
  if (
    ['x', 'y'].some(
      (k) =>
        Math.max(a[k], b[k]) + EPS < Math.min(c[k], d[k]) ||
        Math.max(c[k], d[k]) + EPS < Math.min(a[k], b[k]),
    )
  )
    return false;
  const side = (p, q, r) => (Math.abs(cross(p, q, r)) < EPS ? 0 : Math.sign(cross(p, q, r)));
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

function contains(loop, p) {
  let inside = false;
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = edge(loop, i);
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function contour(input, where, hole, invalid) {
  const loop = input.map((p) => new Vector2(...p));
  if (loop[0].equals(loop.at(-1))) loop.pop();
  if (loop.length < 3) invalid(where, 'Use at least three distinct corners.');
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = edge(loop, i);
    if (a.distanceTo(b) < EPS) invalid(where + '/' + i, 'Remove repeated corners.');
    const c = loop[(i + 2) % loop.length];
    if (Math.abs(cross(a, b, c)) < EPS)
      invalid(where + '/' + ((i + 1) % loop.length), 'Remove the redundant corner on this straight edge.');
    for (let j = i + 2; j < loop.length; j++) {
      if (i === 0 && j === loop.length - 1) continue;
      if (intersects(a, b, ...edge(loop, j)))
        invalid(where + '/' + j, 'Contour crosses or touches edge ' + i + '. Trace the perimeter in order.');
    }
  }
  if (Math.abs(ShapeUtils.area(loop)) < EPS) invalid(where, 'Contour needs a nonzero area.');
  if (ShapeUtils.isClockWise(loop) !== hole) loop.reverse();
  return loop;
}

// Build shared front/back rings and bridge the edges, including each hole.
// Opposite winding on the inside keeps the inner walls visible from the void.
export function extrude(part, path, invalid) {
  const outline = contour(part.outline, path + '/outline', false, invalid);
  const loops = [outline];
  for (const [i, input] of (part.holes || []).entries()) {
    const where = path + '/holes/' + i;
    const h = contour(input, where, true, invalid);
    for (const loop of loops) {
      if (loop === outline ? !contains(loop, h[0]) : contains(loop, h[0]) || contains(h, loop[0]))
        invalid(where, 'Keep holes strictly inside the outline and outside one another.');
      if (loop.some((_, i) => h.some((_, j) => intersects(...edge(loop, i), ...edge(h, j)))))
        invalid(where, 'Hole touches or crosses another contour.');
    }
    loops.push(h);
  }
  const cap = ShapeUtils.triangulateShape(outline, loops.slice(1));
  const points = loops.flat(),
    n = points.length;
  if (cap.length !== n - 2 + 2 * (loops.length - 1))
    invalid(path + '/outline', 'Could not triangulate. Adjust coincident or aligned corners.');
  const [width, height, depth] = part.size;
  const fit = (axis, length) => {
    const coords = outline.map((p) => p[axis]),
      min = Math.min(...coords),
      max = Math.max(...coords);
    return (p) => ((p[axis] - min) / (max - min) - 0.5) * length;
  };
  const x = fit('x', width),
    y = fit('y', height);
  const vertices = [1, -1].flatMap((sign) => points.map((p) => [x(p), y(p), (sign * depth) / 2]));
  const faces = [];
  for (const [a, b, c] of cap) {
    if (cross(points[a], points[b], points[c]) <= EPS)
      invalid(path + '/outline', 'Cap has a degenerate triangle. Move nearly aligned corners.');
    faces.push([a, b, c], [a + n, c + n, b + n]);
  }
  let start = 0;
  for (const loop of loops) {
    loop.forEach((_, i) => {
      const a = i + start,
        b = ((i + 1) % loop.length) + start;
      faces.push([a, a + n, b], [b, a + n, b + n]);
    });
    start += loop.length;
  }
  return { type: 'custom', vertices, faces };
}

// Fit all rings, including offsets, into the stated size. Retain the native
// editable loft so that a user can further shape the model in the viewport.
export function loft(part, path, invalid) {
  const rows = part.sections;
  for (const [i, [y, w, d]] of rows.entries()) {
    if (
      rows[i].length === 4 ||
      w < 0.001 ||
      d < 0.001 ||
      (i === 0 ? y !== 0 : y - rows[i - 1][0] < 0.0001) ||
      (i === rows.length - 1 && y !== 1)
    )
      invalid(
        path + '/sections/' + i,
        'Use [height,width,depth] or [height,width,depth,dx,dz]. Heights must rise from 0 to 1, widths and depths in 0.001..1.',
      );
  }
  const [width, height, depth] = part.size;
  const fit = (index, length) => {
    const lo = Math.min(...rows.map((r) => (r[index + 2] ?? 0) - r[index] / 2));
    const hi = Math.max(...rows.map((r) => (r[index + 2] ?? 0) + r[index] / 2));
    const scale = length / (hi - lo);
    return (r) => [(r[index] / 2) * scale, ((r[index + 2] ?? 0) - (lo + hi) / 2) * scale];
  };
  const x = fit(1, width),
    z = fit(2, depth);
  const sections = rows.map((row) => {
    const [radiusX, offsetX] = x(row),
      [radiusZ, offsetZ] = z(row);
    return { y: (row[0] - 0.5) * height, radiusX, radiusZ, offsetX, offsetZ };
  });
  return { type: 'limbLoft', params: { sides: 8, sections, capTop: true, capBottom: true,
    ...(part.boxiness?{boxiness:part.boxiness}:{}) } };
}

import { ShapeUtils, Vector2 } from 'three';
import { inflatedContour } from './inflated-contour.js';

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

// The drawing tool can check a proposed opening against the actual edge
// before emitting workshop text. The strict mesh path uses the same test.
function holeConflict(loops,h) {
  for(const loop of loops){
    const misplaced=loop===loops[0] ? !contains(loop,h[0]) : contains(loop,h[0])||contains(h,loop[0]);
    if(misplaced)
      return 'Keep holes strictly inside the outline and outside one another.';
    if(loop.some((_,i)=>h.some((_,j)=>intersects(...edge(loop,i),...edge(h,j)))))
      return 'Hole touches or crosses another contour.';
  }
}
export function fitsOpening(outline,points){
  const vectors=rows=>rows.map(p=>new Vector2(...p));
  return !holeConflict([vectors(outline)],vectors(points));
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

// The interior is to the left of every oriented edge, including around
// holes. Limit the offset at sharp tips, then test the original cap triangles
// for inversions. On a thin web the radius shrinks before losing the opening.
function rim(loops, points, cap, size, steps) {
  const edges = [], offsets = [];
  let radius = Math.min(...size) * .155, start = 0;
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const current = start + i, next = start + (i + 1) % loop.length;
      const prev = start + (i + loop.length - 1) % loop.length;
      edges.push([current, next]);
      const u = points[current].clone().sub(points[prev]);
      const v = points[next].clone().sub(points[current]);
      const short = Math.min(u.length(), v.length());
      u.normalize(); v.normalize();
      const divisor = 1 + u.dot(v);
      if (divisor < 1e-5) return;
      const offset = new Vector2(-u.y - v.y, u.x + v.x).divideScalar(divisor);
      radius = Math.min(radius, short * .35 / offset.length());
      offsets.push(offset);
    }
    start += loop.length;
  }
  const inset = (r) => points.map((p, i) => p.clone().addScaledVector(offsets[i], r));
  const fits = (loop) => cap.every(([a,b,c]) =>
    cross(loop[a], loop[b], loop[c]) > cross(points[a], points[b], points[c]) * .08);
  for (let attempt = 0; attempt < 8; attempt++, radius /= 2) {
    if (radius < .00004) return;
    if (!fits(inset(radius)) || !fits(inset(radius / 2))) continue;
    const vertices = [], faces = [], n = points.length, back = (2 * steps + 1) * n;
    for (const sign of [1,-1]) for (let j = 0; j <= steps; j++) {
      const angle = (sign > 0 ? j : steps - j) * Math.PI / (2 * steps);
      const ring = inset(radius * (1 - Math.sin(angle)));
      const z = sign * (size[2] / 2 - radius * (1 - Math.cos(angle)));
      const first = vertices.length;
      for (const p of ring) vertices.push([p.x, p.y, z]);
      if (first) for (const [a,b] of edges) {
        const i = first + a, k = first + b;
        faces.push([i-n,i,k-n], [k-n,i,k]);
      }
    }
    for (const [a,b,c] of cap) faces.push([a,b,c], [back+a,back+c,back+b]);
    return { type: 'custom', vertices, faces };
  }
}

// An exactly horizontal bridge between separate holes can line up with a
// third corner. In that case Earcut can skip a vertex or make a zero-area
// triangle. Use a bounded integer grid and other sweep directions only
// to propose indices. Geometry keeps the original unrounded points. Check
// winding, nonzero areas, and that only oriented rim edges stay unpaired.
function triangulateCap(loops,points) {
  const count=points.length-2+2*(loops.length-1);
  const sound=cap=>cap.length===count&&cap.every(([a,b,c])=>cross(points[a],points[b],points[c])>EPS);
  const initial=ShapeUtils.triangulateShape(loops[0],loops.slice(1));
  if(loops.length===1||sound(initial))return initial;
  // The largest transformed coordinate is 3e6. Cross products of its
  // integer differences are still exact in JavaScript.
  const scale=1e6/Math.max(...points.map(p=>Math.max(Math.abs(p.x),Math.abs(p.y))));
  const lattice=loops.map(loop=>loop.map(p=>new Vector2(Math.round(p.x*scale),Math.round(p.y*scale))));
  for(const [a,b] of [[1,0],[2,1],[-1,2],[-2,-1],[1,-2],[2,-1],[1,2],[-2,1],[-1,-2]]){
    const [rim,...holes]=lattice.map(loop=>loop.map(({x,y})=>new Vector2(a*x-b*y,a*y+b*x)));
    const cap=ShapeUtils.triangulateShape(rim,holes);
    if(!sound(cap))continue;
    const directed=new Set();
    const key=(a,b)=>a*points.length+b;
    for(const t of cap)for(let k=0;k<3;k++)directed.add(key(...edge(t,k)));
    if(directed.size!==3*count)continue;
    let base=0;
    for(const loop of loops){
      for(let i=0;i<loop.length;i++)directed.delete(key(base+i,base+(i+1)%loop.length));
      base+=loop.length;
    }
    if(directed.size===3*count-points.length&&[...directed].every(k=>
      directed.has(key(k%points.length,Math.floor(k/points.length)))))return cap;
  }
  return initial;
}

// Build shared front/back rings and bridge the edges, including each hole.
// Opposite winding on the inside keeps the inner walls visible from the void.
export function extrude(part, path, invalid, tier = 0) {
  const outline = contour(part.outline, path + '/outline', false, invalid);
  const loops = [outline];
  for (const [i, input] of (part.holes || []).entries()) {
    const where = path + '/holes/' + i;
    const h = contour(input, where, true, invalid);
    const issue=holeConflict(loops,h);
    if(issue)invalid(where,issue);
    loops.push(h);
  }
  const points = loops.flat(),
    n = points.length;
  const cap = triangulateCap(loops,points);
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
  if (part.inflate) return inflatedContour(points.map(p => new Vector2(x(p),y(p))),cap,loops,depth,tier);
  if (tier) {
    const rounded = rim(loops, points.map(p => new Vector2(x(p), y(p))), cap, part.size, tier);
    if (rounded) return rounded;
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

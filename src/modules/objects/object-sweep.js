import { Box3, Vector3, Quaternion } from 'three';

// Section centers are explicit. Transport the previous cross section along
// the curve so a vertical tangent never flips the sides of the tube.
export function sweep(path, where, invalid, wall, sides = wall ? 8 : 6, brush) {
  const points = path.map(([x, y, z]) => new Vector3(x, y, z));
  const directions = [];
  for (const [i, p] of points.entries()) {
    const diameter = path[i][3];
    if (diameter < 0.01 || diameter > 100)
      invalid(where + '/' + i + '/3', 'Use a diameter between 0.01 and 100.');
    if (wall && wall >= diameter/2 - 1e-6)
      invalid(where.replace(/\/path$/, '/wall'), 'Use a wall thinner than the narrowest radius.');
    if (i === 0) continue;
    const edge = p.clone().sub(points[i - 1]);
    if (edge.length() < (brush ? .01 - 1e-10 : .01)) invalid(where + '/' + i, 'Keep consecutive centers at least 0.01 apart.');
    directions.push(edge.normalize());
  }
  if (brush) {
    if (brush.depths && brush.depths.length !== points.length)
      invalid(where.replace(/\/path$/, '/brush/depths'), 'Provide one depth per path point.');
    // A sharp return in a raised line cannot share a cross section (the
    // tangent vanishes). Join two independently closed strokes at the cusp.
    const corners=directions.flatMap((v,i)=>i && directions[i-1].dot(v)<-.95?[i]:[]);
    if(!corners.length)return paintStroke(path, points, directions, brush, sides);
    const vertices=[],faces=[];
    let first=0;
    for(const last of [...corners,points.length-1]){
      const range=list=>list?.slice(first,last+1);
      const section=paintStroke(range(path),range(points),directions.slice(first,last),
        {...brush,depths:range(brush.depths)},sides);
      const offset=vertices.length,at=new Vector3(...section.at);
      for(const v of section.geometry.vertices)vertices.push(new Vector3(...v).add(at));
      for(const f of section.geometry.faces)faces.push(f.map(i=>i+offset));
      first=last;
    }
    return centeredMesh(vertices,faces);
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
  if (wall) {
    // Share transported rings and reverse the inner winding. Join the two
    // rims instead of capping the mouth, so the hollow interior is editable.
    const n = vertices.length;
    for (let i=0;i<n;i++) {
      const p = points[Math.floor(i/sides)];
      vertices.push(vertices[i].clone().sub(p).setLength(vertices[i].distanceTo(p)-wall).add(p));
    }
    faces.push(...faces.map(([a,b,c]) => [a+n,c+n,b+n]));
    for (let i=0;i<sides;i++) {
      const j = (i+1)%sides;
      faces.push([i,i+n,j],[j,i+n,j+n],
        [last+i,last+j,last+i+n],[last+j,last+j+n,last+i+n]);
    }
  } else {
    for (let i = 1; i < sides - 1; i++) faces.push([0, i + 1, i], [last, last + i, last + i + 1]);
  }
  const center = new Box3().setFromPoints(vertices).getCenter(new Vector3());
  return {
    at: center.toArray(),
    geometry: { type: 'custom', vertices: vertices.map((v) => v.sub(center).toArray()), faces },
  };
}

// Interpolating Hermite segments pass through the authored knots. Limit the
// handle lengths at a short segment and interpolate radii monotonically:
// even a one-centimetre tip following a broad stroke must stay positive.
function paintStroke(path, points, directions, brush, resolution) {
  const { depths, plane = 'xy' } = brush;
  const last = points.length - 1;
  const lengths = directions.map((_, i) => points[i + 1].distanceTo(points[i]));
  const tangents = points.map((_, i) => {
    if (!i || i === last) return directions[i ? i - 1 : 0];
    const a = directions[i - 1], b = directions[i];
    return a.clone().add(b).normalize();
  });
  const samples = [];
  const sections = points.map((point, i) => ({
    point, normal:tangents[i], width:path[i][3] / 2, depth:(depths?.[i] ?? path[i][3]) / 2,
  }));
  for (let i = 0; i < last; i++) {
    const a = sections[i], b = sections[i + 1];
    samples.push(a);
    const steps = last === 1 ? 1 : resolution < 8 ? 2 : 3;
    const reachA = Math.min(lengths[i], lengths[i - 1] ?? Infinity);
    const reachB = Math.min(lengths[i], lengths[i + 1] ?? Infinity);
    for (let j = 1; j < steps; j++) {
      const t = j / steps, s = 1 - t, f = t * t * (3 - 2 * t);
      const point = a.point.clone().lerp(b.point, f)
        .addScaledVector(a.normal, reachA * t * s * s)
        .addScaledVector(b.normal, -reachB * t * t * s);
      const normal = b.point.clone().sub(a.point).multiplyScalar(6 * s * t)
        .addScaledVector(a.normal, reachA * s * (1 - 3 * t))
        .addScaledVector(b.normal, reachB * t * (3 * t - 2)).normalize();
      samples.push({ point, normal, width:a.width + f * (b.width - a.width), depth:a.depth + f * (b.depth - a.depth) });
    }
  }
  samples.push(sections[last]);

  // A rounded shoulder and a single pole, avoiding overlapping end disks.
  // Limit protrusion of a broad end on a short stroke.
  const ends = [0, last].map((i, end) => {
    const { point, normal, width, depth } = sections[i];
    const r = Math.min(width, depth, lengths[i ? i - 1 : 0] / 2) * (end ? 1 : -1);
    const shoulder = {
      point:point.clone().addScaledVector(normal, r * Math.SQRT1_2),
      normal, width:width * Math.SQRT1_2, depth:depth * Math.SQRT1_2,
    };
    if (end) samples.push(shoulder);
    else samples.unshift(shoulder);
    return point.clone().addScaledVector(normal, r);
  });

  // Width initially lies in the drawing plane. Parallel transport keeps
  // the section continuous through vertical portions and twists.
  const sides = 4 * Math.ceil(resolution / 4);
  const turn = new Quaternion(), normal = tangents[0].clone();
  const axis = new Vector3();
  axis[plane === 'xy' ? 'z' : plane === 'xz' ? 'y' : 'x'] = 1;
  const u = new Vector3().crossVectors(normal, axis);
  if (u.lengthSq() < .04) {
    u.set(plane === 'yz' ? 0 : 1, plane === 'yz' ? 1 : 0, 0);
    u.addScaledVector(normal, -u.dot(normal));
  }
  u.normalize();
  const vertices = [], faces = [];
  for (const [i, section] of samples.entries()) {
    u.applyQuaternion(turn.setFromUnitVectors(normal, section.normal));
    normal.copy(section.normal);
    const v = new Vector3().crossVectors(normal, u);
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides;
      vertices.push(section.point.clone()
        .addScaledVector(u, section.width * Math.cos(angle))
        .addScaledVector(v, section.depth * Math.sin(angle)));
      if (!i) continue;
      const a = (i - 1) * sides + j, b = (i - 1) * sides + ((j + 1) % sides);
      faces.push([a,b,a + sides], [b,b + sides,a + sides]);
    }
  }
  const pole = vertices.length, end = pole - sides;
  vertices.push(...ends);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    faces.push([pole,j,i], [pole + 1,end + i,end + j]);
  }
  return centeredMesh(vertices,faces);
}

function centeredMesh(vertices,faces) {
  const center = new Box3().setFromPoints(vertices).getCenter(new Vector3());
  return {
    at:center.toArray(),
    geometry:{ type:'custom', vertices:vertices.map(v => v.sub(center).toArray()), faces },
  };
}

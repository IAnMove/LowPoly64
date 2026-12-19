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
  const rows = [...levels].sort(([a], [b]) => a - b).map(([y, points]) => ({ y, ring: ringAtLevel(points) }));
  if (leaf.beveled) {
    // Each arc converges on a single cap corner, including the original
    // two-point chamfer. Keep the correspondence as the strip crosses it.
    const count = rows[1].ring.length / 4;
    if (Number.isInteger(count)) {
      for (const row of [rows[0],rows.at(-1)]) row.ring = row.ring.flatMap(p => Array(count).fill(p));
    }
  }
  return rows;
}

// A ring has two contours at some heights. Connecting one convex loop
// per section would bridge its hole. Clip each original facet to the
// requested strip, weld the shared cuts and stitch just the open edges.
function clippedBand(part,leaf,scale,path,invalid) {
  const {points,indices}=leaf.surface;
  const mesh=points.map(p=>p.clone().multiply(scale));
  const box=new Box3().setFromPoints(mesh);
  const height=box.max.y-box.min.y;
  const [lo,hi]=part.range.map(t=>box.min.y+t*height);
  const precision=1e8/box.getSize(new Vector3()).length();
  const weld=new Map(),edges=new Map();
  const skin=[],triangles=[],normals=[];
  function vertex(p) {
    const key=p.toArray().map(v=>Math.round(v*precision)).join(',');
    if (!weld.has(key)) {
      weld.set(key,skin.length);
      skin.push(p);
      normals.push(new Vector3());
    }
    return weld.get(key);
  }
  function clip(polygon,y,sign) {
    const output=[];
    for (let i=0;i<polygon.length;i++) {
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      const da=(a.y-y)*sign,db=(b.y-y)*sign;
      if (da>=0) output.push(a);
      if (da*db<0) output.push(a.clone().lerp(b,da/(da-db)));
    }
    return output;
  }
  function boundary(i,j) {
    if (!edges.delete(j+':'+i)) edges.set(i+':'+j,[i,j]);
  }
  const point=i=>mesh[indices?indices[i]:i];
  for(let i=0;i<(indices?.length ?? mesh.length);i+=3) {
    const tri=[point(i),point(i+1),point(i+2)];
    const polygon=clip(clip(tri,lo,1),hi,-1);
    if(polygon.length<3) continue;
    const ring=[...new Set(polygon.map(vertex))];
    if (ring.length<3) continue;
    const normal=tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).normalize();
    ring.forEach((v,j)=>{
      normals[v].add(normal);
      boundary(v,ring[(j+1)%ring.length]);
    });
    for (let j=2;j<ring.length;j++) triangles.push([ring[0],ring[j-1],ring[j]]);
  }
  if(!triangles.length) invalid(path+'/range','Use a band covering part of this surface.');
  const vertices=[],faces=[];
  const thickness=part.thickness??.01;
  skin.forEach((p,i)=>vertices.push(p,p.clone().add(normals[i].setLength(thickness))));
  for (const [a,b,c] of triangles) faces.push([2*a,2*c,2*b],[2*a+1,2*b+1,2*c+1]);
  for (const [a,b] of edges.values()) faces.push([2*a,2*b,2*b+1],[2*a,2*b+1,2*a+1]);
  return framed(leaf,scale,vertices,faces);
}

export function surfaceBand(part, leaf, path, invalid) {
  const [low, high] = part.range;
  if (high - low < 0.0001) invalid(path + '/range', 'Use two increasing heights from 0 to 1.');
  const scale = new Vector3().setFromMatrixScale(leaf.matrix);
  if (leaf.geometry.type==='torus' || leaf.geometry.type==='wedge' || leaf.extruded)
    return clippedBand(part,leaf,scale,path,invalid);
  if (!(leaf.beveled || supported.has(leaf.geometry.type)))
    invalid(path + '/on', 'Band needs one box, bevel, taper, pyramid, cylinder, ring, wedge, extrude, hex, cone, sphere, loft or lathe.');
  const rows = sections(leaf);
  const n = Math.max(...rows.map((r) => r.ring.length));
  if (n < 3 || rows.some(({ ring }) => ring.length !== n && ring.length !== 1))
    invalid(path + '/on', 'Choose a body with matching cross sections.');
  const bottom = rows[0].y, height = rows.at(-1).y - bottom;
  const from = bottom + height * low, to = bottom + height * high;
  const levels = [from, ...rows.map((row) => row.y).filter((y) => y > from + 1e-8 && y < to - 1e-8), to];
  const vertices = [], faces = [];
  const quad = (a, b, c, d) => {
    if (a !== b && b !== c) faces.push([a, b, c]);
    if (c !== d && d !== a) faces.push([c, d, a]);
  };
  let previous;
  for (const [level, y] of levels.entries()) {
    const k = rows.findIndex((r, i) => i > 0 && y <= r.y + 1e-8);
    const a = rows[k - 1], b = rows[k];
    const t = (y - a.y) / (b.y - a.y);
    const ring = Array.from({ length: n }, (_, j) =>
      a.ring[j % a.ring.length].clone().lerp(b.ring[j % b.ring.length], t).multiply(scale));
    const mid = new Box3().setFromPoints(ring).getCenter(new Vector3());
    const indices = [];
    for (const [j,point] of ring.entries()) {
      if (leaf.beveled && j > 0 && point.distanceToSquared(ring[j-1]) < 1e-22) {
        indices.push(indices[j-1]);
        continue;
      }
      indices.push(vertices.length);
      const normal = point.clone().sub(mid);
      if (normal.lengthSq() < 1e-12) invalid(path + '/range', 'Keep the band away from a pointed tip.');
      vertices.push(point, point.clone().add(normal.setLength(part.thickness ?? 0.01)));
    }
    for (let j = 0; j < n; j++) {
      const next = (j + 1) % n;
      const p = indices[j], q = indices[next];
      if (level === 0) quad(p, p + 1, q + 1, q);
      if (level === levels.length - 1) quad(p, q, q + 1, p + 1);
      if (level > 0) {
        const u = previous[j], v = previous[next];
        quad(u + 1, p + 1, q + 1, v + 1);
        quad(u, v, q, p);
      }
    }
    previous=indices;
  }
  return framed(leaf,scale,vertices,faces);
}

function framed(leaf,scale,vertices,faces) {
  const frame = leaf.matrix.clone().scale(new Vector3(1, 1, 1).divide(scale));
  const center = new Box3().setFromPoints(vertices).getCenter(new Vector3());
  const local = vertices.map((p) => p.sub(center).toArray());
  const at = center.applyMatrix4(frame).toArray();
  return { geometry: { type: 'custom', vertices: local, faces }, at, matrix: frame.setPosition(0, 0, 0) };
}

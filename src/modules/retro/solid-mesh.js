import { sweepFrames, coilFrames, surfaceDistance } from './bends.js';
import { sections } from './landforms.js';
import { CatmullRomCurve3, LineCurve3, ShapeUtils, Vector2, Vector3 } from 'three';
import { handleLayout, contactDepth } from './surface-handle.js';
import { checkSolid, extrusionOutline, latheSection, primitiveSize } from './solid-fields.js';

const tau = 2 * Math.PI;
const X = new Vector3(1, 0, 0);
const back = new Vector3(0, 0, -1);

function mesh() {
  const vertices = [], faces = [], uvs = [];
  function add(p, u, v) {
    uvs.push([u, v]);
    return vertices.push(p) - 1;
  }
  function quad(a, b, c, d) {
    faces.push([a, b, c], [a, c, d]);
  }
  return { data: { vertices, faces, uvs }, add, faces, quad };
}

// u × v follows the path. Lathed profiles, pipes and arches share a single
// sweep, including radial end caps. Distance along the surface determines V
// even on horizontal ledges of a lathe, where height alone would collapse UVs.
function sweep(frames, sides, closed = false) {
  const { data, add, faces, quad } = mesh();
  const distance=surfaceDistance(frames);
  const row = [];
  frames.forEach(({ center, u, v, r }, k) => {
    const ring = [], t = distance[k] / distance.at(-1);
    for (let i = 0; i < sides; i++) {
      const angle = tau * i / sides + Math.PI / 2;
      const p = center.clone().addScaledVector(u, r * Math.cos(angle)).addScaledVector(v, r * Math.sin(angle));
      frames[k].seat?.(p);
      // One apex vertex per sector keeps the UVs local without a zero-area quad.
      ring.push(add(p.toArray(), (i + (r ? 0 : .5)) / sides, t));
    }
    if (r) ring.push(add(data.vertices[ring[0]].slice(), 1, t));
    row.push(ring);
    if (!k) return;
    const prev = row[k - 1];
    for (let i = 0; i < sides; i++) {
      if (!r) faces.push([prev[i], prev[i + 1], ring[i]]);
      else if (!frames[k - 1].r) faces.push([prev[i], ring[i + 1], ring[i]]);
      else quad(prev[i], prev[i + 1], ring[i + 1], ring[i]);
    }
  });
  if (!closed) {
    for (const k of [0, frames.length - 1]) {
      if (!frames[k].r) continue;
      const center = add(frames[k].center.toArray(), .5, .5);
      const rim = [];
      for (let i = 0; i < sides; i++) {
        const a = tau * i / sides;
        rim.push(add(data.vertices[row[k][i]].slice(), .5 + .5 * Math.cos(a), .5 + .5 * Math.sin(a)));
      }
      for (let i = 0; i < sides; i++) {
        const a = rim[i], b = rim[(i + 1) % sides];
        faces.push(k ? [center, a, b] : [center, b, a]);
      }
    }
  }
  return data;
}

export function pipeCurve({ profile }, low) {
  const points = profile.map(p => new Vector3(...p));
  const closed = points[0].equals(points.at(-1));
  const steps = points.length === 2 ? 1 : (points.length - 1) * (low ? 2 : 4);
  if (closed) points.pop();
  const curve = points.length === 2 ? new LineCurve3(...points) : new CatmullRomCurve3(points, closed);
  return { curve, steps, closed };
}

function pipe({ profile, radius = .04 }, low) {
  const { curve, steps, closed } = pipeCurve({ profile }, low);
  const { normals, binormals } = curve.computeFrenetFrames(steps, closed);
  const frames = normals.map((u, i) => ({
    center: curve.getPointAt(i / steps), u, v: binormals[i], r: radius,
  }));
  // The endpoint tangents in Three use different one-sided differences.
  // Share the exact first frame at the UV seam to prevent a hairline gap.
  if (closed) frames[steps] = frames[0];
  return sweep(frames, low ? 6 : 8, closed);
}

function ring({ radius = .5, thickness = radius * .1, arc = 360 }, low) {
  const steps = Math.max(2, Math.ceil((low ? 14 : 24) * arc / 360));
  const frames = [];
  for (let i = 0; i <= steps; i++) {
    const a = i === steps && arc === 360 ? 0 : tau * (arc / 360) * i / steps;
    const u = new Vector3(Math.cos(a), Math.sin(a), 0);
    frames.push({ center: u.clone().multiplyScalar(radius), u, v: back, r: thickness });
  }
  return sweep(frames, low ? 6 : 8, arc === 360);
}

export function extrude({ profile, depth = .2 }) {
  const pts = extrusionOutline(profile).map(p => new Vector2(...p));
  const triangles = ShapeUtils.triangulateShape(pts, []);
  const { data, add, faces, quad } = mesh();
  const min = pts[0].clone(), max = pts[0].clone();
  for (const p of pts) { min.min(p); max.max(p); }
  const z = depth / 2, n = pts.length;
  const rim = [0];
  for (let i = 0; i < n; i++) rim.push(rim[i] + pts[i].distanceTo(pts[(i + 1) % n]));
  for (const h of [-z, z]) {
    for (const { x, y } of pts) add([x, y, h], (x - min.x) / (max.x - min.x), (y - min.y) / (max.y - min.y));
  }
  for (const [a, b, c] of triangles) faces.push([c, b, a], [n + a, n + b, n + c]);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], u = rim[i] / rim[n], v = rim[i + 1] / rim[n];
    quad(add([a.x, a.y, -z], u, 0), add([b.x, b.y, -z], v, 0),
      add([b.x, b.y, z], v, 1), add([a.x, a.y, z], u, 1));
  }
  return data;
}

export function cylinderSides(spec){
  return Math.abs(spec.roll??0)%180===90?12:10;
}

const directions={right:[1,0,0],left:[-1,0,0],front:[0,0,1],back:[0,0,-1]};
const up=new Vector3(0,1,0);
const latheSides=low=>low?9:16;

// Two rounded bends and a straight rail. Fit each end ring to the actual
// polygonal cross-section instead of burying a torus in the object.
export function handleMeshes(spec,era){
  const layout=handleLayout(spec,primitiveSize(spec));
  if(layout.error)throw new RangeError(layout.error);
  const {sides,low,high,far,bend,radius}=layout;
  const coarse=era==='ps1';
  const n=spec.kind==='lathe'?latheSides(coarse):cylinderSides(spec);
  return sides.map(side=>{
    const outward=new Vector3(...directions[side]);
    const v=outward.clone().cross(up);
    const frames=[];
    const frame=(depth,y,a,seat)=>{
      const center=outward.clone().multiplyScalar(depth).setY(y);
      const u=outward.clone().multiplyScalar(-Math.sin(a)).setY(Math.cos(a));
      frames.push({center,u,v,r:radius,seat});
    };
    const contact=(y,a)=>{
      const depth=(h,t)=>contactDepth(spec,layout,side,h,t,n);
      frame(depth(y,0),y,a,p=>p.addScaledVector(outward,depth(p.y,p.dot(v))-p.dot(outward)));
    };
    const steps=coarse?3:5;
    contact(low,0);
    for(let i=0;i<=steps;i++){
      const a=i/steps*Math.PI/2;
      frame(far-bend+bend*Math.sin(a),low+bend-bend*Math.cos(a),a);
    }
    for(let i=0;i<=steps;i++){
      const a=(1+i/steps)*Math.PI/2;
      frame(far-bend+bend*Math.sin(a),high-bend-bend*Math.cos(a),a);
    }
    contact(high,Math.PI);
    return sweep(frames,coarse?6:8);
  });
}

export function solidMesh(spec, era) {
  const error = checkSolid(spec);
  if (error) throw new RangeError(error);
  const low = era === 'ps1';
  switch (spec.kind) {
    case 'coil': return sweep(coilFrames(spec,low),low?6:8);
    case 'sweep': return sweep(sweepFrames(spec.profile,low),low?6:8);
    case 'loft': {
      // Rotate the Y-axis generator about X. Each station can bend the
      // centerline and scale its width and height independently.
      const sides=low?8:12;
      const shape=sections(sides,spec.profile.length,(j,_i,x,z)=>{
        const [distance,rx,ry,y]=spec.profile[j];
        return [rx*x,y-ry*z,distance];
      });
      // A cap spans a diameter, not the entire circumference of the widest
      // station. Keep the printed motif at its physical scale across the rim.
      if(spec.finish&&!spec.finish.art&&!spec.finish.text){
        const p=spec.profile;
        const width=Math.max(...p.map(([,x,y])=>Math.PI*(x+y)));
        const length=p.at(-1)[0]-p[0][0];
        let k=p.length*(sides+1);
        for(const [,x,y] of [p[0],p.at(-1)]){
          k++;
          for(let i=0;i<sides;i++,k++){
            const angle=tau*i/sides;
            shape.uvs[k]=[.5+Math.sin(angle)*Math.min(.29,x/width),
              .5-Math.cos(angle)*Math.min(.48,y/length)];
          }
        }
      }
      return shape;
    }
    case 'lathe':
      return sweep(latheSection(spec.profile,spec.wall).map(([r, y]) => ({ center: new Vector3(0, y, 0), u: X, v: back, r })),latheSides(low));
    case 'extrude': return extrude(spec);
    case 'pipe': return pipe(spec, low);
    case 'ring': return ring(spec, low);
    default: throw new Error('Unsupported solid.');
  }
}

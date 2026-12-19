import { Box3, Ray, Triangle, Vector3 } from 'three';

// Exact nearest features for pairs already known to be separated. Limit the
// optional search independently of the compiler budget. If it cannot finish,
// keep the ordinary disconnected warning rather than suggesting a bad move.
const axes = ['x','y','z'];
export function lowerBound(a,b) {
  let total = 0;
  for (const k of axes) total += Math.max(0, b.min[k]-a.max[k], a.min[k]-b.max[k]) ** 2;
  return total;
}

function worldSurface(pivot) {
  const mesh = pivot.children[0], geometry = mesh.geometry;
  const pos = geometry.attributes.position;
  const points = Array.from({length:pos.count},(_,i) =>
    new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld));
  const vertex = (i) => points[geometry.index?.getX(i) ?? i];
  const count = geometry.index?.count ?? pos.count;
  return {vertices:points,faces:triangleList(count/3,i=>[vertex(i*3),vertex(i*3+1),vertex(i*3+2)])};
}

function triangleList(count,vertices){
  const triangles = [];
  for(let i=0;i<count;i++){
    const vs=vertices(i);
    const face = new Triangle(...vs);
    if (face.getArea() > 1e-13) triangles.push({ vs, face, box:new Box3().setFromPoints(vs) });
  }
  return triangles;
}

function closest(features, target, best, budget) {
  const closest = new Vector3(), u = new Vector3(), v = new Vector3(), w = new Vector3();
  const first = new Vector3(), second = new Vector3();
  function record(a,b) {
    const distance = a.distanceToSquared(b);
    if (distance < best.squared) {
      best.squared = distance;
      best.from.copy(a);
      best.to.copy(b);
    }
  }
  for (const a of features) for (const b of target) {
    if (--budget.pairs < 0) return false;
    if (lowerBound(a.box,b.box) >= best.squared) continue;
    for (const p of a.vs) record(p,b.face.closestPointToPoint(p,closest));
    for (const p of b.vs) record(a.face.closestPointToPoint(p,closest),p);
    // Endpoints are covered by the vertex-vs-triangle checks above.
    // Two skew edges can have their shortest segment in both interiors.
    for (let i=0;i<3;i++) for (let j=0;j<3;j++) {
      const p=a.vs[i], q=b.vs[j];
      u.subVectors(a.vs[(i+1)%3],p);
      v.subVectors(b.vs[(j+1)%3],q);
      w.subVectors(p,q);
      const uu=u.lengthSq(), vv=v.lengthSq(), uv=u.dot(v);
      const den=uu*vv-uv*uv;
      if (den <= 1e-12*uu*vv) continue;
      const s=(uv*v.dot(w)-vv*u.dot(w))/den;
      const t=(uu*v.dot(w)-uv*u.dot(w))/den;
      if (s>0 && s<1 && t>0 && t<1) record(first.copy(p).addScaledVector(u,s),second.copy(q).addScaledVector(v,t));
    }
  }
  return true;
}

// Subdivide long triangle lists on their widest axis. The near branch
// tightens the distance bound for the other branch. This keeps fine
// spheres from consuming the entire allowance before reaching a path.
function tree(faces) {
  const box=new Box3();
  for(const f of faces)box.union(f.box);
  if(faces.length<=8)return {box,faces};
  const width=box.getSize(new Vector3());
  const axis=axes.reduce((a,b)=>width[a]>=width[b]?a:b);
  const position=f=>f.box.min[axis]+f.box.max[axis];
  faces.sort((a,b)=>position(a)-position(b));
  const split=faces.length>>1;
  return {box,size:width[axis],left:tree(faces.slice(0,split)),right:tree(faces.slice(split))};
}

function nearest(a,b,best,budget) {
  if(--budget.pairs<0)return false;
  if(lowerBound(a.box,b.box)>=best.squared)return true;
  if(a.faces&&b.faces)return closest(a.faces,b.faces,best,budget);
  const first=b.faces||(!a.faces&&a.size>=b.size);
  const branch=first?a:b, target=first?b:a;
  const left=lowerBound(branch.left.box,target.box),right=lowerBound(branch.right.box,target.box);
  const check=half=>first?nearest(half,b,best,budget):nearest(a,half,best,budget);
  return left<=right?check(branch.left)&&check(branch.right):check(branch.right)&&check(branch.left);
}

// These islands have already passed the inspector's separating-axis
// test. Return an exact nearest segment or nothing if the search exceeds
// its budget. Surface data only lives for the lifetime of this measurement.
export function islandDistance(budget) {
  const cache = new Map();
  function faces(node) {
    if (!cache.has(node)) cache.set(node, tree(worldSurface(node).faces));
    return cache.get(node);
  }
  return (a, b, max) => {
    const best = { squared:max * max, from:new Vector3(), to:new Vector3() };
    if (!nearest(faces(a),faces(b),best,budget) || best.squared >= max * max) return;
    return best.to.sub(best.from);
  };
}

// Confirm separation on the proposed direction before using the witness
// segment. The closest-feature search on its own cannot prove that two
// solids are disjoint (a face may already cross an edge of the other).
export function separatedContact(source,target,budget={pairs:40000}){
  const facetsOf=mesh=>triangleList(mesh.faces.length,i=>mesh.faces[i].map(index=>mesh.vertices[index]));
  return contactWitness(source,target,facetsOf(source),facetsOf(target),budget);
}

// Use the same triangle calculation with the editor's transformed meshes.
export function pivotContact(first,second,budget){
  if (budget.pairs<=0) return;
  const source=worldSurface(first),target=worldSurface(second);
  return contactWitness(source,target,source.faces,target.faces,budget);
}

function contactWitness(source,target,a,b,budget){
  const best={squared:Infinity,from:new Vector3(),to:new Vector3()};
  if(!closest(a,b,best,budget)||!Number.isFinite(best.squared)||best.squared<1e-10)return;
  const direction=best.to.clone().sub(best.from).normalize();
  const gap=Math.sqrt(best.squared);
  const low=Math.min(...target.vertices.map(p=>direction.dot(p)));
  const high=Math.max(...source.vertices.map(p=>direction.dot(p)));
  if(low-high<1e-5)return;
  const ray=new Ray(best.from,direction),q=new Vector3();
  let inside=Infinity;
  for(const {vs} of b){
    if(!ray.intersectTriangle(...vs,false,q))continue;
    const distance=best.from.distanceTo(q)-gap;
    if(distance>1e-5)inside=Math.min(inside,distance);
  }
  if(!Number.isFinite(inside))return;
  return {from:best.from,to:best.to,direction,gap,inside};
}

const clean = (x) => +x.toFixed(7) || 0;
const point = (p) => p.toArray().map(clean);

// A floating island can contain a frame, a curved cable and a bulb. Treat
// it as one rigid translation, including all the points of a swept tube.
function movePatch({part,path}, delta) {
  if (part.attach || part.from || part.on || delta.length() > 0.5) return;
  const xyz = (v) => point(new Vector3(...v).add(delta));
  const inside = (v) => v.slice(0,3).every((n) => Math.abs(n) <= 500);
  if (part.path) {
    const value = part.path.map((v) => [...xyz(v),v[3]]);
    if (value.every(inside)) return {op:'replace',path:path+'/path',value};
  } else {
    const value = xyz(part.at ?? [0,0,0]);
    if (inside(value)) return {op:part.at ? 'replace':'add',path:path+'/at',value};
  }
}

export function meshGaps(rows, connected, known, touching) {
  const budget = { pairs: 180000 };
  const supported = [], source = new Set(), result = [];
  let i = 0;
  const faces = (entry) => (entry.facets ??= worldSurface(entry.pivot).faces);
  for (const row of rows) {
    const free = [];
    for (const pivot of row.children) {
      const entry = { pivot, row, index:i, box:new Box3().setFromObject(pivot,true) };
      if (connected.has(i++)) supported.push(entry);
      else free.push(entry);
    }
    const p = row.part;
    if (free.length === row.children.length && row.boxes.length === 1 && !p.attach?.gap &&
      !known.some((issue) => issue.piece === p.name)) source.add(free);
  }
  while (source.size && result.length < 12) {
    const first = source.values().next().value;
    source.delete(first);
    const island = [first];
    for (const earlier of island) for (const next of source) {
      if (!earlier.some((a) => next.some((b) => touching(a.index,b.index)))) continue;
      island.push(next);
      source.delete(next);
    }
    const free = island.flat();
    const pairs = free.flatMap((entry) => supported.map((other) =>
      ({ entry,other,min:lowerBound(entry.box,other.box) }))).sort((a,b)=>a.min-b.min);
    const best = { squared:Infinity, from:new Vector3(), to:new Vector3() };
    for (const {entry,other,min} of pairs) {
      if (min >= best.squared) break;
      const old = best.squared;
      if (!closest(faces(entry),faces(other),best,budget)) return result;
      if (best.squared < old) best.support = other;
    }
    if (!best.support || best.squared < 1e-12) continue;
    const delta = best.to.clone().sub(best.from);
    const members = island.map((group) => group[0].row);
    const patches = members.map((row) => movePatch(row,delta));
    const together = members.map((m)=>m.part.name);
    // A band or an attached cap has no independent world coordinates.
    // Moving its parent exactly once also translates the child. Offer a
    // patch only at a root and only for a closed chain of internal mounts.
    const canMove = patches.some(Boolean) && members.every(({part},k) => patches[k] ||
      (!part.mirror && !part.repeat && !part.radial && !part.from &&
       together.includes(part.on ?? part.attach?.to)));
    members.forEach(({part,path}, index) => {
      const patch = canMove && patches[index];
      result.push({
        code:'MESH_GAP', piece:part.name, related:best.support.row.part.name, severity:'warning',
        path:patch ? patch.path : path,
        measure:{ value:clean(delta.length()),unit:'scene unit',delta:point(delta),from:point(best.from),to:point(best.to),
          ...(together.length > 1 ? {together} : {}) },
        suggestion:'Nearest supported surface. Check the translation vector or declare an intentional attach.gap.',
        ...(patch ? {patch} : {}),
      });
    });
  }
  return result;
}

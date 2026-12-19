import { STYLES, styleComponents } from './object-styles.js';
import { Box3, Euler, MathUtils, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { GEOMETRY_BUILDERS } from '../viewport/geometry-builders.js';
import { normalizeGeometryDefinition } from '../viewport/custom-geometries.js';
import { COMPONENTS } from './object-components.js';
import { sweep } from './object-sweep.js';
import { DEFAULT_PALETTE, LINK_POINTS, MAX_DEPTH, MAX_PARTS, MAX_PIECES, MAX_TRIANGLES } from './object-schema.js';
import { checkMarks, reflectedMarks } from './front-art.js';
import { surfaceBand } from './surface-band.js';
import { strokePath } from './surface-stroke.js';

const axes = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };
const faces = {
  top: ['y', 1],
  bottom: ['y', -1],
  left: ['x', -1],
  right: ['x', 1],
  front: ['z', 1],
  back: ['z', -1],
};
const vec = (a) => new Vector3(...a);
const center = (box) => box.getCenter(new Vector3());
const size = (box) => box.getSize(new Vector3());
const xyz = (v) => v.toArray().map((n) => (Math.abs(n) < 1e-10 ? 0 : n));
const rounded = (v) => v.toArray().map((n) => (Math.abs(n) < 0.000005 ? 0 : +n.toFixed(5)));
const translation = (v) => new Matrix4().makeTranslation(v.x, v.y, v.z);

export function invalid(path, message, details = [{ path, message }], issueCode = 'INVALID_DESIGN') {
  const error = new Error(path + ' ' + message);
  error.code = 'INVALID_OBJECT_RECIPE';
  error.issueCode = issueCode;
  error.details = details;
  throw error;
}

// Bounds come from the very same vertices used by the viewport. In particular
// a tilted cone or wedge need not reach the corners of its rotated box.
function surface(geometry) {
  const def = normalizeGeometryDefinition(geometry);
  const buffer = GEOMETRY_BUILDERS[def.type](def.params);
  const pos = buffer.getAttribute('position');
  const points = Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i));
  const indices = buffer.index?.array;
  buffer.dispose();
  return { points, indices };
}

function boundsOf(leaves) {
  const box = new Box3(),
    point = new Vector3();
  for (const leaf of leaves)
    for (const vertex of leaf.surface.points) {
      box.expandByPoint(point.copy(vertex).applyMatrix4(leaf.matrix));
    }
  return box;
}

// Cast from outside, in the local frame of the assembly. Test actual triangles
// on both sides, since the mesh may already be reflected or non-uniformly fit.
function intersectSurface(leaves, point, normal, reach) {
  const ray = new Ray(point.clone().addScaledVector(normal,reach), normal.clone().negate());
  const hit = new Vector3(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let distance = Infinity;
  for (const {
    surface: { points, indices },
    matrix,
  } of leaves) {
    const vertex = (v, i) => v.copy(points[indices ? indices[i] : i]).applyMatrix4(matrix);
    for (let i = 0; i < (indices?.length ?? points.length); i += 3) {
      if (ray.intersectTriangle(vertex(a, i), vertex(b, i + 1), vertex(c, i + 2), false, hit))
        distance = Math.min(distance, hit.distanceTo(ray.origin));
    }
  }
  return Number.isFinite(distance) ? ray.at(distance, point) : null;
}

// A mounted plate has a contact area, not just a point. At the edge
// of a rounded support the center ray may miss even though part of the
// plate overlaps the support. Probe inside its footprint, only adjusting
// depth. No hit still fails the mount. Ordinary surface() is unchanged.
function seatPad(leaves,point,normal,axis,plane,box,shape,path) {
  const span=size(box).multiplyScalar(.5);
  const hits=[point.clone()];
  const u=plane[0],v=plane[1];
  const corner=shape==='disc'?.62:.87;
  for(const sign of [-1,1]) {
    const sample=(x,y)=>{
      const p=point.clone();
      p[u]+=x*span[u];p[v]+=y*span[v];
      hits.push(p);
    };
    sample(.86*sign,0);
    sample(0,.86*sign);
    sample(sign*corner,corner);
    sample(sign*corner,-corner);
  }
  let best;
  for(const probe of hits) {
    if(intersectSurface(leaves,probe,normal,1) && (!best || (probe[axis]-best[axis])*normal[axis]>0)) best=probe;
  }
  if(!best) invalid(path+'/surface','No surface under this fitting. Move it closer to the support.');
  point[axis]=best[axis];
}

// An off-silhouette relief is explicitly allowed to follow the nearest
// edge. A miss cannot have its closest projected point inside a triangle.
// Test the three edges in screen-plane coordinates, then lift that point
// with the same interpolation parameter. Prefer the visible edge in ties.
function nearestEdge(leaves, point, normal) {
  const best = new Vector3(), edge = new Vector3(), diff = new Vector3(), q = new Vector3();
  let distance = Infinity;
  function test(a,b) {
    edge.subVectors(b,a).addScaledVector(normal,-edge.dot(normal));
    const lengthSq = edge.lengthSq();
    const t = lengthSq ? Math.max(0,Math.min(1,diff.subVectors(point,a).dot(edge) / lengthSq))
      : Number(b.dot(normal) > a.dot(normal));
    q.lerpVectors(a,b,t);
    diff.subVectors(q,point);
    const d = diff.addScaledVector(normal,-diff.dot(normal)).lengthSq();
    if (d < distance - 1e-12 || Math.abs(d - distance) <= 1e-12 && q.dot(normal) > best.dot(normal)) {
      distance = d;
      best.copy(q);
    }
  }
  for (const { surface:{points,indices}, matrix } of leaves) {
    const world = points.map(p=>p.clone().applyMatrix4(matrix));
    const get = i => world[indices ? indices[i] : i];
    for (let i=0; i<(indices?.length ?? world.length); i+=3) {
      const a=get(i), b=get(i+1), c=get(i+2);
      test(a,b); test(b,c); test(c,a);
    }
  }
  if (Number.isFinite(distance)) return point.copy(best);
}
function surfacePoint(leaves,point,normal,reach,path,align,extent,nearest) {
  const hit=intersectSurface(leaves,point,normal,reach);
  if (hit) return hit;
  if (nearest && nearestEdge(leaves,point,normal)) return point;
  const message='No surface here. Change align or at, select a copy or turn off surface.';
  const location=path+'/surface';
  // A coordinate near the silhouette can just miss a coarse polygon.
  // Suggest a measured inward correction for a front detail only. The
  // strict compiler still rejects the original coordinates and holes.
  const body=leaves[0];
  if (align && Math.max(...align.map(Math.abs))>=.6 && leaves.length===1 &&
      (body.beveled || ['sphere','lathe','limbLoft','cylinder','cone','taperedBox','pyramid'].includes(body.geometry.type))) {
    for (const factor of [.99,.98,.96]) {
      const to=align.map(n=>+(n*factor).toFixed(6));
      const delta=new Vector3((to[0]-align[0])*extent.x,(to[1]-align[1])*extent.y,0);
      if (delta.length()>.02) break;
      if (intersectSurface(leaves,point.clone().add(delta),normal,reach))
        invalid(location,message,[{path:location,message,snap:{from:[...align],to}}]);
    }
  }
  invalid(location,message);
}

function anchor(ref, siblings, path, box = new Box3(new Vector3(), new Vector3()), offset = new Vector3(), rim) {
  if (Array.isArray(ref)) return vec(ref);
  const target = siblings.get(ref.to);
  if (!target) invalid(path + '/to', 'Use an earlier sibling name. Cannot attach to ' + ref.to + '.');
  let { leaves, bounds, perCopy } = target;
  if (ref.copy !== undefined) {
    if (ref.copy > leaves.length / perCopy)
      invalid(path + '/copy', 'Choose a copy from 1 to ' + leaves.length / perCopy + '.',undefined,'OUT_OF_RANGE');
    leaves = leaves.slice((ref.copy - 1) * perCopy, ref.copy * perCopy);
    bounds = boundsOf(leaves);
  }
  if (ref.pin) {
    const suffix = '__' + ref.pin;
    leaves = leaves.filter((leaf) => leaf.name.endsWith(suffix));
    if (!leaves.length) invalid(path + '/pin', 'Unknown anchor ' + ref.pin + '.', undefined, 'UNKNOWN_ANCHOR');
    bounds = boundsOf(leaves);
  }
  if (ref.face==='center') return center(bounds);
  if(ref.pad && (!ref.surface || ref.tip)) invalid(path+'/pad','A pad needs surface contact on an axis-aligned face.');
  if (ref.tip) {
    if (leaves.length!==1 || !['top','bottom'].includes(ref.face) || ref.align || ref.surface || ref.gap || ref.self)
      invalid(path+'/tip','Use a single part and top or bottom for an end mount. No align, surface, gap or self.');
    const [{surface:{points},matrix}]=leaves;
    const local=new Box3().setFromPoints(points);
    const tip=center(local);
    tip.y=ref.face==='top'?local.max.y:local.min.y;
    return tip.applyMatrix4(matrix).add(offset).sub(center(box));
  }
  const [axis, sign] = faces[ref.face];
  const point = center(bounds);
  const extent = size(bounds);
  if (!ref.center) extent.sub(size(box));
  extent.multiplyScalar(0.5);
  const plane = axis === 'x' ? ['z', 'y'] : axis === 'y' ? ['x', 'z'] : ['x', 'y'];
  plane.forEach((key, i) => {
    point[key] += (ref.align?.[i] ?? 0) * extent[key] + offset[key];
  });
  point[axis] = sign > 0 ? bounds.max[axis] : bounds.min[axis];
  if (ref.surface) {
    const normal = axes[axis].clone().multiplyScalar(sign);
    const detail=ref.face==='front' && (ref.center || path.includes('/points/')) &&
      !ref.gap && !ref.pin && !offset.lengthSq();
    if(ref.pad) seatPad(leaves,point,normal,axis,plane,box,ref.pad,path);
    else surfacePoint(leaves,point,normal,1,path,detail && ref.align,extent,ref.nearest);
    if (rim) Object.assign(rim,{leaves, point:point.clone(), normal, reach:size(bounds).length()+1});
  }
  point[axis] += sign * (ref.gap ?? 0);
  const origin = center(box);
  if (!ref.center) origin[axis] = sign > 0 ? box.min[axis] : box.max[axis];
  origin[axis] -= offset[axis];
  return point.sub(origin);
}

// Non-uniform fitting across a rotated child can shear it. A Three transform
// cannot represent shear. In that case only, retain its exact mesh instead
// of decomposing a distorted rotation or introducing a nested scene graph.
function flatten(leaf, palette) {
  const { matrix, name, geometry, color, path } = leaf;
  const position = new Vector3().setFromMatrixPosition(matrix);
  if (position.toArray().some((v) => !Number.isFinite(v) || Math.abs(v) > 1000))
    invalid(path, 'A copy is outside ±1000.');
  const result = {
    name,
    position: xyz(position),
    color: palette[color] || color,
    materialType: 'Lambert',
    ...(leaf.print ? {print:leaf.print} : {}),
    ...(leaf.marks ? {marks:leaf.marks} : {}),
    ...(leaf.material ? {surfaceHint:leaf.material} : {}),
    ...(leaf.detail ? {detail:leaf.detail} : {}),
    ...(leaf.assetShape ? {assetShape:leaf.assetShape} : {}),
    vertexColors: { top: '#ffffff', bottom: '#d9dce6' },
  };
  const scale = new Vector3().setFromMatrixScale(matrix);
  const basis = new Matrix4().extractRotation(matrix);
  const [x, y, z] = [0, 1, 2].map((i) => new Vector3().setFromMatrixColumn(basis, i));
  const shear = Math.max(Math.abs(x.dot(y)), Math.abs(x.dot(z)), Math.abs(y.dot(z)));
  const reversed = matrix.determinant() < 0;
  if (reversed && leaf.marks && shear<1e-7) {
    // Reflected custom meshes need their own right-handed local frame.
    // Baking the whole transform here would turn a local front motif
    // into a world-space projection and lose it on a rotated copy.
    const vertices=leaf.surface.points.map(v=>[-v.x,v.y,v.z]);
    const indices=leaf.surface.indices??vertices.map((_,i)=>i),faces=[];
    for(let i=0;i<indices.length;i+=3)faces.push([indices[i],indices[i+2],indices[i+1]]);
    const forward=matrix.clone().multiply(new Matrix4().makeScale(-1,1,1));
    return flatten({...leaf,matrix:forward,geometry:{type:'custom',vertices,faces},
      marks:reflectedMarks(leaf.marks)},palette);
  }
  if (!reversed && shear < 1e-7 && scale.toArray().every((n) => n > 0 && n <= 100)) {
    const rotation = new Euler().setFromRotationMatrix(basis, 'XYZ');
    result.rotation = xyz(new Vector3(rotation.x, rotation.y, rotation.z));
    result.geometry = geometry;
    if (leaf.scaled || scale.toArray().some((n) => Math.abs(n - 1) > 1e-8)) result.scale = scale.toArray();
  } else {
    if (leaf.marks) invalid(path+'/marks','Keep surface drawings free of shear when scaling a module.');
    if (leaf.print) invalid(path+'/print','Keep printed boxes free of shear when scaling a module.');
    const local = matrix.clone().setPosition(0, 0, 0);
    const vertices = leaf.surface.points.map((v) => xyz(v.clone().applyMatrix4(local)));
    if (vertices.some((v) => v.some((n) => !Number.isFinite(n) || Math.abs(n) > 1000)))
      invalid(path, 'Component exceeds the editable mesh limits.');
    const indices = leaf.surface.indices ?? vertices.map((_, i) => i);
    const faces = [];
    for (let i = 0; i < indices.length; i += 3)
      faces.push([indices[i], indices[i + (reversed ? 2 : 1)], indices[i + (reversed ? 1 : 2)]]);
    result.geometry = { type: 'custom', vertices, faces };
    result.rotation = [0, 0, 0];
  }
  return result;
}

// New connector points bind to individual instances. Existing face
// anchors retain their original bounds and copy semantics.
function endpoints(ref,siblings,path) {
  if (!LINK_POINTS.includes(ref.face)) return [anchor(ref,siblings,path)];
  if (ref.align || ref.gap!==undefined || ref.surface)
    invalid(path+'/face','Use a box face for align, gap or surface.');
  const target=siblings.get(ref.to);
  if (!target) invalid(path+'/to','Choose an earlier part.',undefined,'UNKNOWN_PART');
  const end=ref.face==='center'?ref:{...ref,face:ref.face==='tip'?'top':'bottom',tip:true};
  if (ref.copy!==undefined || target.leaves.length===target.perCopy) return [anchor(end,siblings,path)];
  return Array.from({length:target.leaves.length/target.perCopy},(_,i)=>
    anchor({...end,copy:i+1},siblings,path));
}

function span(part, path, siblings) {
  const starts=endpoints(part.from,siblings,path+'/from'), ends=endpoints(part.to,siblings,path+'/to');
  // A held prop can reference a mirrored hand. Use the nearest pair of
  // distinct anchors, breaking exact ties in authored copy order.
  let start=starts[0], end=ends[0], best=Infinity;
  for (const a of starts) for (const b of ends) {
    const d=a.distanceToSquared(b);
    if (d>=.0001 && d<best) { best=d; start=a; end=b; }
  }
  const direction = end.clone().sub(start);
  const length = direction.length();
  if (length < 0.01 || length > 1000)
    invalid(path + '/to', 'Use endpoints between 0.01 and 1000 units apart.');
  let primitive={shape:part.shape==='beam'?'box':'cylinder',size:[part.width,length,part.width]};
  if (part.endWidth!==undefined) {
    if (part.shape!=='rod') invalid(path+'/endWidth','Use an end diameter on a round rod only.');
    // Follow the anchors, including after a pose edit. Soft shoulders
    // are inside the segment, so the two local endpoints remain exact.
    const d=Math.max(part.width,part.endWidth),a=part.width/d,b=part.endWidth/d;
    primitive={shape:'lathe',size:[d,length,d],capTop:true,capBottom:true,
      profile:[[.74*a,0],[a,.16],[.52*a+.48*b,.53],[b,.86],[.8*b,1]]};
  }
  return {
    at: start.lerp(end, 0.5).toArray(),
    rotation: new Quaternion().setFromUnitVectors(axes.y, direction.normalize()),
    primitive,
  };
}

function primitiveLeaf(part, geometryFor, path, siblings, tubeSides) {
  checkMarks(part,path,invalid);
  if (part.print) {
    const {pattern,rows,text}=part.print;
    if (part.shape!=='box') invalid(path+'/print','Print on a box. A thin box can act as a separate sign.');
    if (pattern==='pixels') {
      if (!rows || rows.some((s)=>s.length!==rows[0].length))
        invalid(path+'/print/rows','Use equally wide rows of palette indices.');
    } else if (rows) invalid(path+'/print/rows','Use rows with pattern pixels only.');
    if (pattern==='sign' && !text?.trim()) invalid(path+'/print/text','Give the sign a title.');
    if (text && !['sign','cover'].includes(pattern)) invalid(path+'/print/text','Text is for sign or cover.');
  }
  if (part.shape === 'band') {
    const support=siblings.get(part.on);
    if (!support || support.perCopy!==1)
      invalid(path+'/on','Band needs one earlier body per copy.');
    // Follow every transform of a repeated body in its own local frame.
    // A module made of unrelated meshes is still ambiguous.
    const leaves=support.leaves.map((body,i)=>{
      const {at,matrix,geometry}=surfaceBand(part,body,path,invalid);
      return {name:i?String(i+1):'',geometry,surface:surface(geometry),
        matrix:matrix.setPosition(...at),asymmetric:true,color:part.color || 'accent'};
    });
    return {leaves};
  }
  if (part.shape === 'sweep' || part.shape === 'tube' || part.shape === 'stroke') {
    const projected=part.shape==='stroke';
    const points=projected ? strokePath(part,path,(ref,at)=>anchor(part.trace ? {...ref,copy:1,nearest:true} : ref,siblings,at),invalid) : part.path;
    const { at, geometry } = sweep(points, path + (projected?'/points':'/path'), invalid, part.wall, tubeSides, part.trace ? {} : part.brush);
    return {
      leaves: [
        {
          name: '',
          geometry,
          surface: surface(geometry),
          matrix: new Matrix4(),
          asymmetric: true,
          ...(part.marks ? {marks:part.marks} : {}),
          color: part.color || 'body',
        },
      ],
      // A mounted path is local to its bounding box. Absolute path
      // coordinates remain unchanged for all unmounted strokes.
      line: { at: part.attach ? part.at : part.at ? at.map((v,i)=>v+part.at[i]) : at },
    };
  }
  const line = part.from && span(part, path, siblings);
  const { geometry, scale, asymmetric } = geometryFor(line?.primitive || part, path);
  const matrix = new Matrix4();
  if (scale) matrix.makeScale(...scale);
  return {
    leaves: [
      {
        name: '',
        geometry,
        surface: surface(geometry),
        matrix,
        scaled: !!scale,
        beveled: part.shape === 'bevel',
        extruded: part.shape === 'extrude',
        ...(part.print ? {print:part.print} : {}),
        ...(part.marks ? {marks:part.marks} : {}),
        asymmetric,
        color: part.color || 'body',
      },
    ],
    line,
  };
}

// Public to the headless reference fitter so a mounted axis is never guessed.
export function placementRotation(part) {
  const rotation = new Quaternion().setFromEuler(new Euler(...(part.rotation || [0, 0, 0]).map(MathUtils.degToRad)));
  if (part.attach?.self) {
    const normal = (face) => {
      const [axis, sign] = faces[face];
      return axes[axis].clone().multiplyScalar(sign);
    };
    const sourceFace = normal(part.attach.self).applyQuaternion(rotation);
    rotation.premultiply(new Quaternion().setFromUnitVectors(sourceFace, normal(part.attach.face).negate()));
  }
  return rotation;
}

function place(part, source, siblings, path) {
  const rotation = source.line?.rotation || placementRotation(part);
  const transform = new Matrix4().makeRotationFromQuaternion(rotation);
  if (part.use) {
    if (part.size) transform.scale(vec(part.size).divide(size(source.bounds)));
    transform.multiply(translation(center(source.bounds).negate()));
  }
  const leaves = source.leaves.map((leaf) => ({
    ...leaf,
    path,
    ...(part.material ? {material:part.material} : {}),
    ...(part.detail ? {detail:part.detail} : {}),
    color: part.palette?.[leaf.color] ?? STYLES[part.style]?.palette[leaf.color] ?? leaf.color,
    matrix: transform.clone().multiply(leaf.matrix),
  }));
  const offset = vec(source.line?.at || part.at || [0, 0, 0]);
  const ref = part.radial?.pivot;
  const rim = ref && part.attach?.surface && part.attach.to===ref ? {} : null;
  if (part.attach) {
    offset.copy(anchor(part.attach, siblings, path + '/attach', boundsOf(leaves), offset, rim));
  }
  if (ref && !siblings.has(ref)) invalid(path+'/radial/pivot', 'Choose an earlier part.');
  if (part.mirrorAbout && (!part.mirror || !siblings.has(part.mirrorAbout)))
    invalid(path + '/mirrorAbout', 'Choose an earlier sibling and a mirror axis.');
  return {
    leaves, offset, rim, pivot: ref && center(siblings.get(ref).bounds),
    origin: part.mirrorAbout && center(siblings.get(part.mirrorAbout).bounds),
  };
}

function copies(part, placed, path, remaining) {
  const { leaves, offset } = placed;
  const columns = part.repeat?.count || part.radial?.count || 1;
  const rows = part.repeat?.rows ?? 1, count = rows*columns;
  const step = vec(part.repeat?.step || [0, 0, 0]);
  const rowStep=vec(part.repeat?.rowStep ?? [0,0,0]);
  if ((rows>1)!==Boolean(part.repeat?.rowStep) || (rows>1 && !step.clone().cross(rowStep).lengthSq()))
    invalid(path+'/repeat/rowStep','Use rows and a second non-parallel step together.');
  if (part.repeat && part.radial) invalid(path + '/radial', 'Choose repeat or radial, not both.');
  if (part.repeat && !step.lengthSq()) invalid(path + '/repeat/step', 'Use a non-zero step.');
  const xs = part.mirror?.includes('x') ? [1, -1] : [1];
  const zs = part.mirror?.includes('z') ? [1, -1] : [1];
  if (leaves.length * count * xs.length * zs.length > remaining)
    invalid(path, 'Reduce repeats or mirrors. Maximum ' + MAX_PIECES + ' pieces.', undefined, 'GEOMETRY_LIMIT');
  const result = [],
    seen = new Set();
  for (let i = 0; i < count; i++) {
    const centered = part.repeat?.centered;
    const col = i%columns - (centered ? (columns-1)/2 : 0);
    const row = Math.floor(i/columns) - (centered ? (rows-1)/2 : 0);
    const motion = translation(offset.clone().addScaledVector(step,col).addScaledVector(rowStep,row));
    if (placed.pivot) motion.premultiply(translation(placed.pivot.clone().negate()));
    if (part.radial) {
      const turn = new Matrix4().makeRotationAxis(axes[part.radial.axis], (2 * Math.PI * i) / count);
      motion.premultiply(turn);
      if (placed.pivot) motion.premultiply(translation(placed.pivot));
      if (placed.rim && i) {
        // The hub may be oval or faceted. Resample its triangles for each
        // copy rather than assuming every point lies on a perfect circle.
        // Transfer only the change in contact so an intentional gap survives.
        const {point,normal,leaves:hub,reach} = placed.rim;
        const aim = point.clone().sub(placed.pivot).applyMatrix4(turn).add(placed.pivot);
        const hit = surfacePoint(hub,aim.clone(),normal.clone().transformDirection(turn),reach,path+'/attach');
        motion.premultiply(translation(hit.sub(aim)));
      }
    }
    for (const x of xs)
      for (const z of zs) {
        const reflect = new Matrix4().makeScale(x, 1, z);
        const placement = reflect.clone().multiply(motion);
        if (placed.origin) {
          const { x: cx, z: cz } = placed.origin;
          placement.premultiply(translation(new Vector3((1 - x) * cx, 0, (1 - z) * cz)));
        }
        const key = rounded(new Vector3().setFromMatrixPosition(placement)).join(',');
        if (seen.has(key))
          invalid(
            path,
            'Copies coincide. Move the center off the mirror plane or radial axis, or change the spacing.',
          );
        seen.add(key);
        const prefix = part.name + (i ? '_' + (i + 1) : '') + (x < 0 ? '_X' : '') + (z < 0 ? '_Z' : '');
        // Recipe primitives are symmetric about local X and Z. Reflecting both
        // bases keeps triangle winding and normals outward, including submodules.
        for (const leaf of leaves) {
          const name = prefix + (leaf.name ? '__' + leaf.name : '');
          if (name.length > 80)
            invalid(path + '/name', 'Shorten nested names. The expanded name exceeds 80 characters: ' + name);
          const matrix = placement.clone().multiply(leaf.matrix);
          if (!leaf.asymmetric) matrix.multiply(reflect);
          const color=part.colors ? part.colors[i%part.colors.length] : leaf.color;
          const vary=leaf.print && i && ['cover','boards','brick','tile'].includes(leaf.print.pattern);
          result.push({ ...leaf, name, matrix, color,
            ...(!leaf.asymmetric&&x<0&&leaf.marks ? {marks:reflectedMarks(leaf.marks)} : {}),
            ...(vary ? {print:{...leaf.print,seed:((leaf.print.seed ?? 0)+i)%65536}} : {}) });
        }
      }
  }
  return result;
}

// Report cycles separately from a missing sibling or an out-of-order mount.
function checkReferences(parts, base) {
  const sources = new Map(parts.map((part, i) => [part.name, i]));
  const visiting = new Set(), done = new Set();
  function visit(index) {
    if (done.has(index)) return;
    visiting.add(index);
    const p = parts[index];
    const refs = {
      'attach/to': p.attach?.to, 'from/to': p.from?.to, 'to/to': p.to?.to,
      on: p.on, 'radial/pivot': p.radial?.pivot, mirrorAbout: p.mirrorAbout,
    };
    for (const [field, name] of Object.entries(refs)) {
      if (!name) continue;
      const path = base + '/parts/' + index + '/' + field;
      if (!sources.has(name)) invalid(path, 'Use an earlier sibling name. Cannot attach to ' + name + '.', undefined, 'UNKNOWN_PART');
      const next = sources.get(name);
      if (visiting.has(next)) invalid(path, 'Circular attachment to ' + name + '.', undefined, 'REFERENCE_CYCLE');
      visit(next);
    }
    visiting.delete(index);
    done.add(index);
  }
  parts.forEach((_, i) => visit(i));
}

export function assemble(recipe, geometryFor, tubeSides) {
  const definitions = new Map(),
    complete = new Map(),
    visiting = new Set();
  const palette = { ...DEFAULT_PALETTE, ...STYLES[recipe.style]?.palette, ...recipe.palette };
  let declared = recipe.parts.length;
  for (const [index, module] of (recipe.modules || []).entries()) {
    const path = '/modules/' + index;
    // Older user recipes could already define these names before the
    // workshop kits existed. An explicit local definition takes precedence.
    const added = ['gear','axle','hinge','strut','piston','sail','chimney','balcony',...styleComponents];
    if (definitions.has(module.name) || (Object.hasOwn(COMPONENTS, module.name) && !added.includes(module.name)))
      invalid(path + '/name', 'Duplicate or reserved module name ' + module.name);
    declared += module.parts.length;
    if (declared > MAX_PARTS)
      invalid(path + '/parts', 'Maximum ' + MAX_PARTS + ' declared parts across the recipe.');
    definitions.set(module.name, { parts: module.parts, path });
  }
  function resolve(name, path) {
    if (complete.has(name)) return complete.get(name);
    if (visiting.has(name)) invalid(path, 'Circular module reference: ' + [...visiting, name].join(' → '), undefined, 'REFERENCE_CYCLE');
    if (visiting.size >= MAX_DEPTH) invalid(path, 'Maximum module depth is ' + MAX_DEPTH + '.');
    const def =
      definitions.get(name) ||
      (Object.hasOwn(COMPONENTS, name) && { parts: COMPONENTS[name].parts, path: '/components/' + name });
    if (!def) invalid(path, 'Unknown module ' + name + '. Define it in modules or use a built-in component.', undefined, 'UNKNOWN_COMPONENT');
    visiting.add(name);
    const result = scope(def.parts, def.path);
    visiting.delete(name);
    complete.set(name, result);
    return result;
  }

  function scope(parts, base) {
    const leaves = [],
      siblings = new Map(),
      names = new Set(),
      layout = [];
    let depth = 0, cost = 0;
    checkReferences(parts, base);
    for (const [index, part] of parts.entries()) {
      const path = base + '/parts/' + index;
      if (siblings.has(part.name)) invalid(path + '/name', 'Duplicate part ' + part.name);
      const source = part.use
        ? resolve(part.use, path + '/use')
        : primitiveLeaf(part, geometryFor, path, siblings, tubeSides);
      if (part.use) depth = Math.max(depth, source.depth + 1);
      else if (tubeSides) for (const leaf of source.leaves) leaf.assetShape = part.shape;
      if (depth > MAX_DEPTH) invalid(path + '/use', 'Maximum module depth is ' + MAX_DEPTH + '.');
      const placed = place(part, source, siblings, path);
      const expanded = copies(part, placed, path, MAX_PIECES - leaves.length);
      const triangles = expanded.reduce(
        (sum, { surface }) => sum + (surface.indices?.length ?? surface.points.length) / 3, 0,
      );
      cost += triangles;
      if (cost > MAX_TRIANGLES)
        invalid(path, 'Reduce geometry to at most ' + MAX_TRIANGLES + ' triangles.', undefined, 'GEOMETRY_LIMIT');
      for (const leaf of expanded) {
        if (names.has(leaf.name)) invalid(path + '/name', 'Duplicate expanded name ' + leaf.name);
        names.add(leaf.name);
        leaves.push(leaf);
      }
      const box = boundsOf(expanded);
      siblings.set(part.name, { bounds: box, leaves: expanded, perCopy: source.leaves.length });
      if (!base) {
        layout.push({
          name: part.name,
          ...(part.use ? { use: part.use } : {}),
          pieces: expanded.length,
          triangles,
          center: rounded(center(box)),
          size: rounded(size(box)),
        });
      }
    }
    const bounds = boundsOf(leaves);
    if (
      size(bounds)
        .toArray()
        .some((n) => !Number.isFinite(n) || n < 1e-8)
    )
      invalid(base + '/parts', 'The assembly has no measurable volume.');
    return { leaves, bounds, layout, depth };
  }
  const root = scope(recipe.parts, '');
  for (const [name, def] of definitions) resolve(name, def.path);
  return {
    name: recipe.name.trim(),
    pieces: root.leaves.map((leaf) => flatten(leaf, palette)),
    layout: root.layout,
    paletteSlots: [
      ...new Set(root.leaves.map((leaf) => leaf.color).filter((color) => Object.hasOwn(palette, color))),
    ],
  };
}

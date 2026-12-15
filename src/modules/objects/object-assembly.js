import { STYLES, styleComponents } from './object-styles.js';
import { Box3, Euler, MathUtils, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { GEOMETRY_BUILDERS } from '../viewport/geometry-builders.js';
import { normalizeGeometryDefinition } from '../viewport/custom-geometries.js';
import { COMPONENTS } from './object-components.js';
import { sweep } from './object-sweep.js';
import { DEFAULT_PALETTE, MAX_DEPTH, MAX_PARTS, MAX_PIECES, MAX_TRIANGLES } from './object-schema.js';
import { surfaceBand } from './surface-band.js';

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
function surfacePoint(leaves, point, normal, reach, path) {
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
  if (!Number.isFinite(distance))
    invalid(path + '/surface', 'No surface here. Change align or at, select a copy or turn off surface.');
  return ray.at(distance, point);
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
  const [axis, sign] = faces[ref.face];
  const point = center(bounds);
  const extent = size(bounds).sub(size(box)).multiplyScalar(0.5);
  const plane = axis === 'x' ? ['z', 'y'] : axis === 'y' ? ['x', 'z'] : ['x', 'y'];
  plane.forEach((key, i) => {
    point[key] += (ref.align?.[i] ?? 0) * extent[key] + offset[key];
  });
  point[axis] = sign > 0 ? bounds.max[axis] : bounds.min[axis];
  if (ref.surface) {
    const normal = axes[axis].clone().multiplyScalar(sign);
    surfacePoint(leaves,point,normal,1,path);
    if (rim) Object.assign(rim,{leaves, point:point.clone(), normal, reach:size(bounds).length()+1});
  }
  point[axis] += sign * (ref.gap ?? 0);
  const origin = center(box);
  origin[axis] = (sign > 0 ? box.min[axis] : box.max[axis]) - offset[axis];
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
    vertexColors: { top: '#ffffff', bottom: '#d9dce6' },
  };
  const scale = new Vector3().setFromMatrixScale(matrix);
  const basis = new Matrix4().extractRotation(matrix);
  const [x, y, z] = [0, 1, 2].map((i) => new Vector3().setFromMatrixColumn(basis, i));
  const shear = Math.max(Math.abs(x.dot(y)), Math.abs(x.dot(z)), Math.abs(y.dot(z)));
  const reversed = matrix.determinant() < 0;
  if (!reversed && shear < 1e-7 && scale.toArray().every((n) => n > 0 && n <= 100)) {
    const rotation = new Euler().setFromRotationMatrix(basis, 'XYZ');
    result.rotation = xyz(new Vector3(rotation.x, rotation.y, rotation.z));
    result.geometry = geometry;
    if (leaf.scaled || scale.toArray().some((n) => Math.abs(n - 1) > 1e-8)) result.scale = scale.toArray();
  } else {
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

function span(part, path, siblings) {
  const start = anchor(part.from, siblings, path + '/from'),
    end = anchor(part.to, siblings, path + '/to');
  const direction = end.clone().sub(start);
  const length = direction.length();
  if (length < 0.01 || length > 1000)
    invalid(path + '/to', 'Use endpoints between 0.01 and 1000 units apart.');
  return {
    at: start.lerp(end, 0.5).toArray(),
    rotation: new Quaternion().setFromUnitVectors(axes.y, direction.normalize()),
    primitive: { shape: part.shape === 'beam' ? 'box' : 'cylinder', size: [part.width, length, part.width] },
  };
}

function primitiveLeaf(part, geometryFor, path, siblings) {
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
    const { at, matrix, geometry } = surfaceBand(part, siblings.get(part.on), path, invalid);
    return {
      leaves: [{ name: '', geometry, surface: surface(geometry), matrix, asymmetric: true, color: part.color || 'accent' }],
      line: { at },
    };
  }
  if (part.shape === 'sweep' || part.shape === 'tube') {
    const { at, geometry } = sweep(part.path, path + '/path', invalid, part.wall);
    return {
      leaves: [
        {
          name: '',
          geometry,
          surface: surface(geometry),
          matrix: new Matrix4(),
          asymmetric: true,
          color: part.color || 'body',
        },
      ],
      line: { at },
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
        ...(part.print ? {print:part.print} : {}),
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

export function assemble(recipe, geometryFor) {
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
        : primitiveLeaf(part, geometryFor, path, siblings);
      if (part.use) depth = Math.max(depth, source.depth + 1);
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

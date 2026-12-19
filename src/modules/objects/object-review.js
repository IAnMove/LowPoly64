import * as THREE from 'three';
import { buildPieceGroups } from '../viewport/piece-groups.js';
import { evaluateStyleBudget, styleBudget } from '../viewport/style-budget.js';
import { compileObject } from './object-design.js';
import { copyCount } from './object-schema.js';
import { normalizeDesign } from './template-source.js';
import { bindObjectMotion } from './object-motion.js';
import { fitIssues, partRows } from './object-fits.js';
import { meshGaps } from './object-clearance.js';
import { applyPrints } from './print-map.js';

// Keep authoring metadata out of the editor's saved scenes and GLB extras.
const designs = new WeakMap();
const sources = new WeakMap();
export const objectSource = (group) => sources.get(group);

// Math.sin/cos may differ by one double-precision ULP between JS engines.
// Round only at serialization, well below the precision of vertex data.
export const serializedTransform = n => Math.round(n * 1e12) / 1e12;

export function buildObject(input, createGroup = buildPieceGroups, decorate, paint=true) {
  const recipe = normalizeDesign(input);
  const definition = compileObject(recipe);
  const group = createGroup(definition, { compileAnimations: false });
  group.name = definition.name;
  const box = new THREE.Box3().setFromObject(group, true);
  const offset = box.getCenter(new THREE.Vector3());
  offset.y = box.min.y;
  if (recipe.origin) offset.fromArray(recipe.origin);
  // A scene batch can restore the authored world coordinates when committing
  // the grounded preview, including asymmetric groups and rotated vertices.
  designs.set(group, {
    layout: definition.layout,
    paletteSlots: definition.paletteSlots,
    baseCenter: offset.toArray(),
  });
  // Ground the actual vertices, including tilted legs. Keep the root at the base.
  for (const child of group.children) {
    child.position.sub(offset);
    // The editor's editable JSON accepts local coordinates up to ±1000.
    // Grounding can move a tall stack beyond that even if each row fit.
    if (child.position.toArray().some((n) => Math.abs(n) > 1000)) {
      disposeObject(group);
      const error = new Error(
        '/parts Reduce the spacing or size. After centering, ' + child.name + ' is outside ±1000.',
      );
      error.code = 'INVALID_OBJECT_RECIPE';
      error.details = [{ path: '/parts', part: child.name }];
      throw error;
    }
  }
  group.updateMatrixWorld(true);
  applyPrints(group,definition.pieces,decorate,paint?recipe:null,definition);
  let joints = [];
  if (recipe.motion) {
    const copies = new Map(recipe.parts.map((p)=>[p.name,copyCount(p)]));
    joints = bindObjectMotion(group, definition.layout, recipe.motion, copies);
  }
  sources.set(group, { design: recipe, joints, ...designs.get(group) });
  return group;
}

export function disposeObject(group) {
  group.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    node.userData.texture?.dispose();
    node.material.dispose();
  });
}

// A bounding box intersection is not proof of occlusion. For an opaque
// cuboid, however, every vertex strictly inside its six planes is conclusive.
function enclosedParts(group, boxes, tolerance) {
  const hidden = new Map();
  const point = new THREE.Vector3();
  const transform = new THREE.Matrix4();
  group.children.forEach((outer, i) => {
    const shell = outer.children[0];
    if (shell.userData.geometryType !== 'cube' || shell.material.transparent || shell.material.opacity < 1)
      return;
    const inverse = shell.matrixWorld.clone().invert();
    shell.geometry.computeBoundingBox();
    const interior = shell.geometry.boundingBox.clone().expandByScalar(-tolerance);
    group.children.forEach((inner, j) => {
      if (i === j || hidden.has(inner.name) || !boxes[i].containsBox(boxes[j])) return;
      const mesh = inner.children[0],
        pos = mesh.geometry.getAttribute('position');
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      for (let k = 0; k < pos.count; k++) {
        if (!interior.containsPoint(point.fromBufferAttribute(pos, k).applyMatrix4(transform))) return;
      }
      hidden.set(inner.name, outer.name);
    });
  });
  return [...hidden];
}

// A badge beside a tapered pot can be inside its axis-aligned bounds yet
// completely clear of the slope. A gap on any face normal proves separation.
// For concave parts the converse need not hold, so the review is conservative.
function meshProjections(mesh) {
  const {
    index,
    attributes: { position },
  } = mesh.geometry;
  const points = Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
  );
  const vertex = (i) => points[index ? index.getX(i) : i];
  const projections = [];
  const n = index?.count ?? position.count;
  for (let i = 0; i < n; i += 3) {
    const axis = THREE.Triangle.getNormal(vertex(i), vertex(i + 1), vertex(i + 2), new THREE.Vector3());
    if (!axis.lengthSq() || projections.some((p) => Math.abs(p.axis.dot(axis)) > 0.999999)) continue;
    let min = Infinity,
      max = -Infinity;
    for (const point of points) {
      const d = point.dot(axis);
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
    projections.push({ axis, min, max });
  }
  return { points, projections };
}

function separated(a, b, tolerance) {
  return a.projections.some(({ axis, min, max }) => {
    let below = true,
      above = true;
    for (const point of b.points) {
      const d = point.dot(axis);
      if (d >= min - tolerance) below = false;
      if (d <= max + tolerance) above = false;
      if (!below && !above) return false;
    }
    return true;
  });
}

// Count detached groups as well as meshes. Losing one small connector can
// split a prop into two islands while reducing the number of loose meshes.
// Reuse the same contact test and intentional clearances as the inspector.
function connectedGroups(children,connected,bridges,touching) {
  const free=new Set(children.map((_,i)=>i).filter(i=>!connected.has(i)));
  if (free.size>128) return; // bound extra pair tests on large imports
  const groups=[];
  while (free.size) {
    const queue=[free.values().next().value];
    free.delete(queue[0]);
    groups.push(queue);
    for (const i of queue) for (const j of free) {
      if (!bridges.get(children[i])?.includes(j) && !bridges.get(children[j])?.includes(i) && !touching(i,j)) continue;
      queue.push(j);
      free.delete(j);
    }
  }
  return groups;
}

export function inspectObject(group, { complete=false, islands=false } = {}) {
  const source = objectSource(group);
  const { metrics, warnings, withinBudget } = evaluateStyleBudget(group,styleBudget(source?.design?.finish));
  const bounds = new THREE.Box3().setFromObject(group, true);
  const size = bounds.getSize(new THREE.Vector3());
  const rows = source && partRows(group, source);
  const issues = [...warnings];
  if (rows) issues.push(...fitIssues(rows).map((issue) => ({ id: issue.code, ...issue })));
  const tolerance = size.length() * 0.0001;
  const boxes = group.children.map((node) => new THREE.Box3().setFromObject(node, true));
  const hidden = enclosedParts(group, boxes, tolerance);
  const connected = new Set();
  const surfaces = new Map();
  const duplicates = [];
  boxes.forEach((box, i) => {
    const piece = group.children[i];
    const mesh = piece.children[0];
    // Identical shapes and transforms can flicker even when their colors differ.
    const key = JSON.stringify([
      piece.matrix.elements,
      mesh.userData.geometryType,
      mesh.userData.geometryParams,
    ]);
    if (surfaces.has(key)) duplicates.push([surfaces.get(key), piece.name]);
    else surfaces.set(key, piece.name);
    if (box.min.y <= bounds.min.y + tolerance) connected.add(i);
    box.expandByScalar(tolerance);
  });
  const projections = [];
  // A declared clearance is a design constraint. Follow that connection
  // when traversing the support graph, without masking unrelated floaters.
  const bridges = new Map();
  for (const row of rows ?? []) {
    const ref = row.part.attach;
    if (!ref?.gap) continue;
    const support = rows.find((r) => r.part.name === ref.to);
    for (const node of support.children) {
      const connectedParts = bridges.get(node) ?? [];
      for (const child of row.children) connectedParts.push(group.children.indexOf(child));
      bridges.set(node, connectedParts);
    }
  }
  const shape = (i) => (projections[i] ??= meshProjections(group.children[i].children[0]));
  const touching = (i,j) => {
    if (!boxes[i].intersectsBox(boxes[j])) return false;
    const a=shape(i), b=shape(j);
    return !separated(a,b,tolerance) && !separated(b,a,tolerance);
  };
  for (const index of connected) {
    for (const child of bridges.get(group.children[index]) ?? []) connected.add(child);
    boxes.forEach((_, i) => {
      if (!connected.has(i) && touching(index,i)) connected.add(i);
    });
  }
  const floating = group.children.filter((_, i) => !connected.has(i)).map((node) => node.name);
  if (duplicates.length)
    issues.push({ id: 'coincident', count: duplicates.length, pairs: duplicates.slice(0, 8) });
  if (hidden.length)
    issues.push({
      id: 'enclosed',
      count: hidden.length,
      pairs: hidden.slice(0, 8),
      hint: 'Each pair is [hidden part, outer box]. Use attach to bring a detail to the face.',
    });
  if (floating.length) {
    if (rows && !islands) issues.push(...meshGaps(rows, connected, issues, touching).map((issue) => ({ id:issue.code, ...issue })));
    issues.push({ id: 'disconnected', count: floating.length, parts: complete?floating:floating.slice(0,12) });
  }
  if (metrics.meshes > 2 && metrics.materialColors.length === 1) issues.push({ id: 'single-color' });
  const design = designs.get(group);
  const groups=complete && floating.length ? connectedGroups(group.children,connected,bridges,touching)?.length : undefined;
  return {
    ...(islands ? { islands:connectedGroups(group.children,new Set(),bridges,touching) } : {}),
    ...(complete && floating.length?{unattached:{meshes:floating.length,...(groups!==undefined?{groups}:{})}}:{}),
    ...(design || {}),
    pieces: metrics.meshes,
    triangles: metrics.triangles,
    colors: metrics.materialColors,
    size: size.toArray().map((n) => +n.toFixed(4)),
    withinBudget,
    issues,
    visualReviewRequired: true,
  };
}

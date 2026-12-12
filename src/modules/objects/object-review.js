import * as THREE from 'three';
import { buildGroupFromDefinition } from '../viewport/templates.js';
import { evaluateStyleBudget } from '../viewport/style-budget.js';
import { compileObject } from './object-design.js';
import { bindObjectMotion } from './object-motion.js';

// Keep authoring metadata out of the editor's saved scenes and GLB extras.
const designs = new WeakMap();

export function buildObject(recipe) {
  const definition = compileObject(recipe);
  const group = buildGroupFromDefinition(definition, { compileAnimations: false });
  designs.set(group, { layout: definition.layout, paletteSlots: definition.paletteSlots });
  group.name = definition.name;
  const box = new THREE.Box3().setFromObject(group, true);
  const offset = box.getCenter(new THREE.Vector3());
  offset.y = box.min.y;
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
  if (recipe.motion) {
    const part = recipe.parts.find(item => item.name === recipe.motion.target);
    const copies = (part.repeat?.count || part.radial?.count || 1) * (part.mirror === 'xz' ? 4 : part.mirror ? 2 : 1);
    bindObjectMotion(group, definition.layout, recipe.motion, copies);
  }
  return group;
}

export function disposeObject(group) {
  group.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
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

export function inspectObject(group) {
  const { metrics, warnings, withinBudget } = evaluateStyleBudget(group);
  const bounds = new THREE.Box3().setFromObject(group, true);
  const size = bounds.getSize(new THREE.Vector3());
  const issues = [...warnings];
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
  const shape = (i) => (projections[i] ??= meshProjections(group.children[i].children[0]));
  for (const index of connected) {
    boxes.forEach((box, i) => {
      if (connected.has(i) || !boxes[index].intersectsBox(box)) return;
      const a = shape(index),
        b = shape(i);
      if (!separated(a, b, tolerance) && !separated(b, a, tolerance)) connected.add(i);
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
  if (floating.length)
    issues.push({ id: 'disconnected', count: floating.length, parts: floating.slice(0, 12) });
  if (metrics.meshes > 2 && metrics.materialColors.length === 1) issues.push({ id: 'single-color' });
  const design = designs.get(group);
  return {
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

export function frameFirstObject(group, camera, controls) {
  const sphere = new THREE.Box3().setFromObject(group, true).getBoundingSphere(new THREE.Sphere());
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const limitingAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
  const distance = THREE.MathUtils.clamp(
    (sphere.radius * 1.18) / Math.sin(limitingAngle),
    controls.minDistance,
    controls.maxDistance,
  );
  controls.target.copy(sphere.center);
  camera.position.set(0.7, 0.42, 1).setLength(distance).add(sphere.center);
  controls.update();
}

export function createPreviewRenderer(canvas) {
  return new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
}

export function previewScene(group) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141820);
  scene.add(group, new THREE.HemisphereLight(0xfffaff, 0xd7e3ff, 1.65));
  const key = new THREE.DirectionalLight(0xffedd5, 2.15);
  key.position.set(-4, 7, 5);
  const rim = new THREE.DirectionalLight(0xbde7ff, 1.3);
  rim.position.set(4, 3, -5);
  scene.add(key, rim);
  return scene;
}

export const previewAngles = {
  'three-quarter': [0.7, 0.42, 1],
  front: [0, 0, 1],
  profile: [1, 0, 0],
  back: [0, 0, -1],
};

export function aimPreview(camera, box, view, group) {
  const center = box.getCenter(new THREE.Vector3());
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
  camera.near = radius * 0.1;
  camera.far = radius * 6;
  camera.position.copy(center).add(new THREE.Vector3(...previewAngles[view]).setLength(radius * 3));
  camera.lookAt(center);
  camera.updateMatrixWorld();
  // Fit the silhouette itself. A diagonal wing or a long beak can leave
  // most of the corners of the enclosing box empty.
  const projected = new THREE.Box3(),
    point = new THREE.Vector3(),
    matrix = new THREE.Matrix4();
  group.traverse((node) => {
    if (!node.isMesh) return;
    matrix.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld);
    const position = node.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++)
      projected.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(matrix));
  });
  const aspect = camera.right / camera.top;
  const extent =
    Math.max(projected.max.x / aspect, projected.max.y, -projected.min.x / aspect, -projected.min.y) * 1.12;
  camera.zoom = 1 / extent;
  camera.updateProjectionMatrix();
  return center;
}

// Render an isolated, uncommitted group. No editor camera, selection or history changes.
export function renderObjectViews(
  group,
  width = 448,
  height = width,
  views = ['three-quarter', 'front', 'profile'],
  sharedRenderer,
) {
  const renderer = sharedRenderer || createPreviewRenderer();
  const scene = previewScene(group);
  try {
    renderer.setSize(width, height, false);
    const box = new THREE.Box3().setFromObject(group, true);
    const aspect = width / height;
    return views.map((view) => {
      const camera = new THREE.OrthographicCamera(-aspect, aspect, 1, -1);
      aimPreview(camera, box, view, group);
      renderer.render(scene, camera);
      return {
        view,
        width,
        height,
        filename: view + '.png',
        mimeType: 'image/png',
        data: renderer.domElement.toDataURL('image/png').split(',')[1],
      };
    });
  } finally {
    scene.remove(group);
    if (!sharedRenderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
}

export function renderComponentThumbnails(components) {
  const renderer = createPreviewRenderer();
  const images = new Map();
  try {
    for (const { id, source } of components) {
      const sample = buildObject(source ?? { name: id, parts: [{ name: 'sample', use: id }] });
      try {
        const [view] = renderObjectViews(sample, 128, 88, ['three-quarter'], renderer);
        images.set(id, 'data:image/png;base64,' + view.data);
      } finally {
        disposeObject(sample);
      }
    }
    return images;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

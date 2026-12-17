import * as THREE from 'three';
import { groundProbe } from './contact-shadows.js';
import { ensureAgentId } from '../agent/agent-object-ids.js';

const rounded = n => Math.round(n * 1000) / 1000;
const corners = box => Array.from({ length: 8 }, (_, i) => new THREE.Vector3(
  i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z,
));

export function frameBounds(camera, bounds, margin = 1.16) {
  const target = bounds.getCenter(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const inverse = camera.quaternion.clone().invert();
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2);
  let distance = 0.2;
  for (const point of corners(bounds)) {
    const local = point.sub(target).applyQuaternion(inverse);
    const halfHeight = Math.max(Math.abs(local.x) / camera.aspect, Math.abs(local.y));
    distance = Math.max(distance, local.z + 0.1, local.z + margin * halfHeight / tan);
  }
  const position = target.clone().addScaledVector(direction, -distance);
  if (distance > 1500 || [...target.toArray(), ...position.toArray()].some(v => !Number.isFinite(v) || Math.abs(v) > 1000)) return null;
  return { position: position.toArray(), target: target.toArray(), fov: camera.fov };
}

// Keep intentional close-ups. If an edit grows beyond a previously
// complete view, compare both versions with the same wider framing.
export function comparisonFrame(camera, view, before, after) {
  if (!view || !before || !after) return;
  const shot=camera.clone(false);
  shot.fov=view.fov;
  shot.updateProjectionMatrix();
  function aim(pose) {
    shot.position.fromArray(pose.position);
    shot.lookAt(...pose.target);
    shot.updateMatrixWorld(true);
  }
  aim(view);
  const box=b=>new THREE.Box3(new THREE.Vector3(...b.min),new THREE.Vector3(...b.max));
  const fits=b=>corners(b).every(point=>{
    const v=point.project(shot);
    return Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<=1;
  });
  const a=box(before), b=box(after);
  if (!fits(a) || fits(b)) return;
  const pose=frameBounds(shot,a.union(b),1.1);
  if (!pose) return;
  aim(pose);
  return {pose,shot};
}

function inspectRoot(object, probe) {
  const bounds = new THREE.Box3();
  let lowest, unlit = true, opaque = false, meshes = 0;
  object.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.userData.isProxy || mesh.material?.opacity < 0.08) return;
    if (mesh.userData.isTerrain) return;
    const box = new THREE.Box3();
    // expandByObject also includes descendants, so isolate this part.
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (!mesh.children.length && mesh.geometry.attributes.position?.count <= 12000 && !mesh.isInstancedMesh)
      box.setFromObject(mesh, true);
    else box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    if (box.isEmpty()) return;
    if (!lowest || lowest.min.y > box.min.y) lowest = box;
    if (!mesh.material?.isMeshBasicMaterial) unlit = false;
    if ((mesh.material?.opacity ?? 1) >= 0.5) opaque = true;
    bounds.union(box);
    meshes++;
  });
  if (bounds.isEmpty() || !Number.isFinite(bounds.min.y + bounds.max.y)) return null;
  const foot = lowest.getCenter(new THREE.Vector3());
  const ground = probe(foot.x, foot.z);
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.z);
  const tolerance = Math.max(0.012, Math.min(0.085, size.y * 0.015));
  const gap = ground ? bounds.min.y - ground.y : null;
  // Airborne effects, scattered forests and objects perched on props are
  // intentionally not inferred to be one misplaced ground-level assembly.
  const gapLimit = Math.min(0.65, size.y * 0.21, span * 0.4);
  const nearGround = opaque && ground && Math.abs(gap) > tolerance && Math.abs(gap) < Math.min(size.y * 0.95, 1.5);
  const groundedCandidate = nearGround && Math.abs(gap) <= gapLimit && !unlit
    && (meshes === 1 || span < size.y * 3.5) && ground.normal.y > 0.8;
  return { object, bounds, size, gap, nearGround, groundedCandidate, unlit };
}

export function inspectScene({ root, camera, meter, targets = null, lighting = null }) {
  root.updateWorldMatrix(true, true);
  camera.updateMatrixWorld(true);
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(vp);
  const probe = groundProbe(root);
  const records = root.children.filter(node => node.visible && !node.userData.isTerrain && !node.userData.isProxy)
    .map(node => inspectRoot(node, probe)).filter(Boolean);
  const inspected = targets ? records.filter(record => targets.includes(record.object)) : records;
  const issues = [];
  const moves = [];
  const exposure = meter.exposure;
  const dark = exposure.samples > 40 && exposure.darkPercent >= 46 && exposure.mean < 24;
  const lift = dark && (lighting?.bounce ?? 0) < 1.25 && records.some(r => !r.unlit && meter.counts.has(r.object));
  if (dark) issues.push({ code: 'dark', fixable: lift });
  if (exposure.samples > 40 && exposure.brightPercent > 40) issues.push({ code: 'clipped_highlights' });
  let visible = 0;
  for (const r of inspected) {
    const { object, bounds, nearGround, gap, groundedCandidate } = r;
    const id = ensureAgentId(object);
    const name = String(object.userData.name || object.name || id).slice(0, 80);
    const push = (code, fields = {}) => issues.push({ code, id, name, ...fields });
    const pixels = meter.counts.get(object) || 0;
    if (pixels) visible++;
    if (!frustum.intersectsBox(bounds)) push('outside');
    else if (!pixels) push('occluded_or_tiny');
    else if (pixels < 5) push('tiny');
    else if (meter.edges?.has(object)) push('edge');
    const supported = gap > 0 && records.some(b => b !== r && b.bounds.max.y <= bounds.min.y + 0.025
      && b.bounds.max.y >= bounds.min.y - 0.025
      && b.bounds.max.x >= bounds.min.x && b.bounds.min.x <= bounds.max.x
      && b.bounds.max.z >= bounds.min.z && b.bounds.min.z <= bounds.max.z);
    const y = object.position.y - gap;
    const fixable = !!groundedCandidate && !supported && Math.abs(y) <= 1000;
    if (nearGround && !supported && !r.unlit)
      push(gap > 0 ? 'floating' : 'buried', { deltaY: rounded(-gap), fixable });
    if (fixable) moves.push({ id, object, y });
  }
  issues.sort((a,b) => Number(!!b.fixable) - Number(!!a.fixable));
  const summary = { checked: inspected.length, visible, exposure, issues: issues.slice(0, 32),
    issueCount: issues.length, fixable: moves.length + Number(lift) };
  return { summary, records: inspected, moves, lift };
}

export function planRepairs(review, camera, options = {}) {
  const moves = options.ground === false ? [] : review.moves;
  const lighting = review.lift && options.fill !== false ? { bounce: 1.25 } : null;
  let pose = null;
  if (options.frame && review.records.length) {
    const bounds = new THREE.Box3();
    for (const record of review.records) {
      const move = moves.find(m => m.object === record.object);
      const shift = move ? move.y - move.object.position.y : 0;
      bounds.union(record.bounds.clone().translate(new THREE.Vector3(0, shift, 0)));
    }
    pose = frameBounds(camera, bounds);
  }
  return { moves, lighting, camera: pose };
}

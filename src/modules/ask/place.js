// Finds free floor for a new model, as near as possible to where the camera looks.
import { Box3, Raycaster, Vector3 } from 'three';
import { state } from '../shared/state.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera } from '../viewport/scene-settings.js';

const DOWN = new Vector3(0, -1, 0);

// A floor is wide and low: standing on it is not a collision.
const isFloor = box => box.max.y < 0.35 && Math.min(box.max.x - box.min.x, box.max.z - box.min.z) > 1.5;

// Whether a thing of this size fits in a spot, and whether the camera would see it there.
function judge(half, obstacles, toCamera) {
  // Grass and pebbles are stepped over, and what is under the ground does not count.
  const walls = obstacles.filter(box => !box.isEmpty() && !isFloor(box) && box.max.y > Math.min(0.3, half.y * 0.3));
  // What would hide half of the newcomer from the camera, up to a few metres in front.
  const screens = walls.filter(box => box.max.y > half.y);
  const seen = (x, z) => screens.every(b => {
    for (let far = 0.25; far < 8; far += 0.25) {
      const px = x + toCamera.x * far, pz = z + toCamera.z * far;
      if (px + half.x * 0.5 > b.min.x && px - half.x * 0.5 < b.max.x && pz > b.min.z && pz < b.max.z) return false;
    }
    return true;
  });
  const clear = (x, z) => walls.every(b => x + half.x < b.min.x || x - half.x > b.max.x || z + half.z < b.min.z || z - half.z > b.max.z);
  return { clear, seen };
}

export function freeSpot(half, obstacles, target, toCamera) {
  const { clear, seen } = judge(half, obstacles, toCamera);
  const side = new Vector3(toCamera.z, 0, -toCamera.x), step = Math.max(0.35, Math.max(half.x, half.z) * 0.6);
  // Towards the camera first, so that nothing in the scene hides the newcomer.
  for (let ring = 0; ring <= 24; ring++)
    for (let ahead = ring; ahead >= -ring; ahead--)
      for (const across of Math.abs(ahead) === ring ? Array.from({ length: 2 * ring + 1 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2)) : [-ring, ring]) {
        const x = target.x + (toCamera.x * ahead + side.x * across) * step, z = target.z + (toCamera.z * ahead + side.z * across) * step;
        if (clear(x, z) && seen(x, z)) return { x, z };
      }
  return { x: target.x + toCamera.x * step * 25, z: target.z + toCamera.z * step * 25 };
}

// The bones of a character only follow a move when they are asked to.
export function bounds(...groups) {
  const box = new Box3();
  for (const group of groups) {
    group.updateMatrixWorld(true);
    group.traverse(node => { if (node.isSkinnedMesh) node.skeleton.update(); });
    box.expandByObject(group, true);
  }
  return box;
}

// The newcomers of a place are its protagonists: closer, with what surrounds them.
export function approach(groups) {
  const box = bounds(...groups);
  if (box.isEmpty()) return;
  const size = box.getSize(new Vector3()), margin = Math.max(size.x, size.y, size.z) * 0.6;
  box.expandByVector(new Vector3(margin, 0, margin));
  box.max.y += margin;
  const view = frameBounds(state.camera, box, 1.05), { position, target } = view ?? {};
  // Never farther than the view of the whole place.
  if (view && new Vector3(...position).distanceTo(new Vector3(...target)) < state.camera.position.distanceTo(state.orbitControls.target)) editCamera(view);
}

// `size` is the largest measure that the thing should have.
export function resize(group, size) {
  const measure = bounds(group).getSize(new Vector3());
  if (size) group.scale.multiplyScalar(size / Math.max(measure.x, measure.y, measure.z, 0.01));
}

// The place that the scene keeps for a protagonist, or some steps towards the camera
// when a wall crosses it or hides it.
export function comeForward(spot, half, obstacles, toCamera) {
  const tall = obstacles.filter(box => box.max.y > half.y * 0.7), { clear, seen } = judge(half.clone().multiplyScalar(0.8), tall, toCamera);
  for (let far = 0; far <= 12; far += 0.5) {
    const x = spot.x + toCamera.x * far, z = spot.z + toCamera.z * far;
    if (clear(x, z) && seen(x, z)) return { x, z };
  }
  return { x: spot.x, z: spot.z };
}

export function around(others, height) {
  const obstacles = [];
  for (const other of others) {
    other.updateWorldMatrix(true, true);
    other.traverseVisible(node => {
      if (!node.isMesh || node.userData.isTerrain || node.userData.isProxy) return;
      const own = new Box3().setFromObject(node);
      // What hangs overhead does not stand in the way.
      if (own.min.y < Math.max(0.5, height)) obstacles.push(own);
    });
  }
  return obstacles;
}

export function settle(group, others, size, place) {
  resize(group, size);
  let box = bounds(group);
  const measure = box.getSize(new Vector3());
  const target = state.orbitControls.target, toCamera = state.camera.position.clone().sub(target).setY(0);
  if (toCamera.lengthSq() < 1e-6) toCamera.set(0, 0, 1);
  toCamera.normalize();
  if (place) {
    group.rotation.y += place.turn * Math.PI / 180;
    group.position.set(0, 0, 0);
    box = bounds(group);
    const half = box.getSize(new Vector3()).multiplyScalar(0.5);
    const { x, z } = place.y > 0.5 ? place : comeForward(place, half, around(others, measure.y), toCamera);
    group.position.set(x - (box.min.x + box.max.x) / 2, place.y - box.min.y, z - (box.min.z + box.max.z) / 2);
    group.updateMatrixWorld(true);
    return;
  }
  const spot = freeSpot(measure.clone().multiplyScalar(0.5), around(others, measure.y), target, toCamera);
  const ray = new Raycaster(new Vector3(spot.x, 500, spot.z), DOWN), hit = ray.intersectObjects(others, true).find(({ point }) => point.y < 0.6);
  const middle = box.getCenter(new Vector3());
  group.position.x += spot.x - middle.x;
  group.position.z += spot.z - middle.z;
  group.position.y += (hit?.point.y ?? 0) - box.min.y;
  group.updateMatrixWorld(true);
}

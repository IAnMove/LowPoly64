// Finds free floor for a new model, as near as possible to where the camera looks.
import { Box3, Raycaster, Vector3 } from 'three';
import { state } from '../shared/state.js';

const DOWN = new Vector3(0, -1, 0);

// A floor is wide and low: standing on it is not a collision.
const isFloor = box => box.max.y < 0.35 && Math.min(box.max.x - box.min.x, box.max.z - box.min.z) > 1.5;

export function freeSpot(half, obstacles, target, toCamera) {
  const walls = obstacles.filter(box => !box.isEmpty() && !isFloor(box));
  const side = new Vector3(toCamera.z, 0, -toCamera.x), step = Math.max(0.35, Math.max(half.x, half.z) * 0.6);
  const clear = (x, z) => walls.every(b => x + half.x < b.min.x || x - half.x > b.max.x || z + half.z < b.min.z || z - half.z > b.max.z);
  // Towards the camera first, so that nothing in the scene hides the newcomer.
  for (let ring = 0; ring <= 24; ring++)
    for (let ahead = ring; ahead >= -ring; ahead--)
      for (const across of Math.abs(ahead) === ring ? Array.from({ length: 2 * ring + 1 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2)) : [-ring, ring]) {
        const x = target.x + (toCamera.x * ahead + side.x * across) * step, z = target.z + (toCamera.z * ahead + side.z * across) * step;
        if (clear(x, z)) return { x, z };
      }
  return { x: target.x + toCamera.x * step * 25, z: target.z + toCamera.z * step * 25 };
}

export function settle(group, others, size) {
  group.updateWorldMatrix(true, true);
  let box = new Box3().setFromObject(group, true);
  const measure = box.getSize(new Vector3());
  if (size) {
    group.scale.multiplyScalar(size / Math.max(measure.x, measure.y, measure.z, 0.01));
    group.updateWorldMatrix(true, true);
    box = new Box3().setFromObject(group, true);
    box.getSize(measure);
  }
  const target = state.orbitControls.target, toCamera = state.camera.position.clone().sub(target).setY(0);
  if (toCamera.lengthSq() < 1e-6) toCamera.set(0, 0, 1);
  toCamera.normalize();
  const obstacles = [];
  for (const other of others) {
    other.updateWorldMatrix(true, true);
    other.traverseVisible(node => {
      if (!node.isMesh || node.userData.isTerrain || node.userData.isProxy) return;
      const own = new Box3().setFromObject(node);
      // What hangs overhead does not stand in the way.
      if (own.min.y < Math.max(0.5, measure.y)) obstacles.push(own);
    });
  }
  const spot = freeSpot(measure.clone().multiplyScalar(0.5), obstacles, target, toCamera);
  const ray = new Raycaster(new Vector3(spot.x, 500, spot.z), DOWN), hit = ray.intersectObjects(others, true).find(({ point }) => point.y < 0.6);
  const middle = box.getCenter(new Vector3());
  group.position.x += spot.x - middle.x;
  group.position.z += spot.z - middle.z;
  group.position.y += (hit?.point.y ?? 0) - box.min.y;
  group.updateWorldMatrix(true, true);
}

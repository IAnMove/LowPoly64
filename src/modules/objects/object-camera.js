import * as THREE from 'three';

export const previewAngles = {
  'three-quarter': [0.7, 0.42, 1],
  front: [0, 0, 1],
  profile: [1, 0, 0],
  back: [0, 0, -1],
};

export function aimPreview(camera, box, view, group, focus) {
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
    if (!node.isMesh || (focus && !focus.has(node.parent))) return;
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

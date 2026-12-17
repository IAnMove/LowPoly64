import * as THREE from 'three';

// Shared with the scene reviewer. Use the actual triangles, even on a translated
// or scaled island. A miss outside an island is not an implicit ground plane.
export function groundProbe(root, allowFloor = true) {
  const surfaces = [];
  const bounds = new THREE.Box3();
  root.updateWorldMatrix(true, true);
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || !mesh.userData.isTerrain) return;
    surfaces.push(mesh);
    bounds.expandByObject(mesh);
  });
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  return (x, z) => {
    if (!surfaces.length) return allowFloor ? { y: 0, normal: new THREE.Vector3(0, 1, 0) } : null;
    if (x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z) return null;
    ray.ray.origin.set(x, bounds.max.y + 1, z);
    const hit = ray.intersectObjects(surfaces, false)[0];
    if (!hit) return null;
    const normal = hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld));
    if (normal.y < 0) normal.negate();
    return { y: hit.point.y, normal };
  };
}

const MAX_CONTACTS = 256;
const up = new THREE.Vector3(0, 1, 0);

function makeLayer() {
  const resolution = 64;
  const pixels = new Uint8Array(resolution * resolution * 4);
  for (let i = 0; i < pixels.length / 4; i++) {
    const x = (i % resolution + 0.5) / resolution * 2 - 1;
    const z = (Math.floor(i / resolution) + 0.5) / resolution * 2 - 1;
    const alpha = Math.max(0, 1 - x * x - z * z);
    pixels.set([255, 255, 255, Math.round(255 * alpha * alpha)], i * 4);
  }
  const map = new THREE.DataTexture(pixels, resolution, resolution);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map, color: '#0c0720', transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const layer = new THREE.InstancedMesh(plane, material, MAX_CONTACTS);
  layer.name = 'Retrovisor_ContactShadows';
  layer.count = 0;
  layer.frustumCulled = false;
  layer.raycast = () => {};
  layer.renderOrder = -1;
  return layer;
}

export function createContactShadows(scene, root) {
  // One draw for the whole editor. Keep the helper out of userObjects, exports,
  // picking and history. Static frames never raycast or rewrite GPU buffers.
  let layer, lastProbe = -Infinity, previousCount = -1, previousFloor;
  const poses = new WeakMap();
  const stamp = new THREE.Object3D();
  const box = new THREE.Box3(), center = new THREE.Vector3(), size = new THREE.Vector3();
  function update(settings, force = false) {
    const intensity = settings?.contact ?? (settings ? 0 : 0.55);
    if (!intensity || !root.visible || !root.children.length) {
      if (layer) layer.visible = false;
      previousCount = -1;
      return;
    }
    const now = performance.now();
    if (!force && now - lastProbe < 100) return;
    lastProbe = now;
    if (!layer) { layer = makeLayer(); scene.add(layer); }
    layer.visible = true;
    layer.material.opacity = intensity;
    // Full-body portraits have a sky and hidden construction guides.
    // The invisible stage at the feet still receives contact shadows.
    const portrait = settings?.world?.land === false && settings.contact > 0 && root.children.length === 1 &&
      root.children[0].children.some(child=>child.name==='Cabeza');
    const allowFloor = settings?.studio || portrait || (settings?.guides ?? true);
    const meshes = [];
    let dirty = force || previousFloor !== allowFloor;
    root.updateWorldMatrix(true, true);
    root.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.userData.isProxy || mesh.material?.opacity < 0.45) return;
      const pose = poses.get(mesh);
      if (!pose || pose.geometry !== mesh.geometry || !pose.matrix.equals(mesh.matrixWorld)) {
        poses.set(mesh, { geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() });
        dirty = true;
      }
      meshes.push(mesh);
    });
    if (!dirty && previousCount === meshes.length) return;
    previousFloor = allowFloor;
    previousCount = meshes.length;
    const probe = groundProbe(root, allowFloor);
    const footprints = [];
    layer.count = 0;
    for (const mesh of meshes) {
      if (mesh.userData.isTerrain || mesh.material?.isMeshBasicMaterial || mesh.isInstancedMesh) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      box.getCenter(center);
      box.getSize(size);
      const width = Math.min(size.x, size.z);
      if (width < 0.045 || size.y < 0.02) continue;
      const hit = probe(center.x, center.z);
      if (!hit || hit.normal.y < 0.55) continue;
      const lift = box.min.y - hit.y;
      if (lift > width * 0.48 || box.max.y < hit.y + 0.005) continue;
      // Do not stack a dozen opaque patches under the same detailed assembly.
      if (footprints.some(p => Math.abs(center.x - p.x) < p.w && Math.abs(center.z - p.z) < p.d)) continue;
      footprints.push({ x: center.x, z: center.z, w: size.x * 0.34, d: size.z * 0.34 });
      const scale = 1.95 - THREE.MathUtils.clamp(lift / width, 0, 0.5);
      stamp.position.set(center.x, hit.y + 0.003, center.z);
      stamp.scale.set(size.x * scale, 1, size.z * scale);
      stamp.quaternion.setFromUnitVectors(up, hit.normal);
      stamp.updateMatrix();
      layer.setMatrixAt(layer.count++, stamp.matrix);
      if (layer.count >= MAX_CONTACTS) break;
    }
    layer.instanceMatrix.needsUpdate = true;
  }
  return { update, dispose() {
    if (!layer) return;
    layer.removeFromParent();
    layer.geometry.dispose();
    layer.material.map.dispose();
    layer.material.dispose();
    layer.dispose();
  } };
}

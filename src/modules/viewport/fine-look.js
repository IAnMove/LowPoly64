// What is sculpted deserves smooth edges and real shadows. The retro looks keep
// their crisp pixels: this only acts when the scene has something sculpted.
import * as THREE from 'three';

const sculpted = object => Boolean(object.userData.clay || object.userData.character);
export const isFine = objects => objects.children.some(object => object.visible && sculpted(object));

let target, quad, stage, eye;
/** Draws with four samples for each pixel and leaves the result on the canvas. */
export function fineRender(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (!target) {
    target = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { picture: { value: target.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D picture; varying vec2 at; void main() { gl_FragColor = linearToOutputTexel(vec4(texture2D(picture, at).rgb, 1.0)); }',
    }));
    stage = new THREE.Scene().add(quad);
    eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
  const before = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  } finally { renderer.setRenderTarget(before); }
  renderer.render(stage, eye);
}

/** Real shadows of the sun, sharp around what is being looked at. Returns how to undo it. */
export function fineShadows(rig, settings, renderer, objects, { focus, distance }) {
  const sun = rig.children.find(light => light.isDirectionalLight && light.name === 'Sun');
  if (!sun || !renderer?.shadowMap || !isFine(objects)) return;
  const half = THREE.MathUtils.clamp(distance * 0.85, 2.5, 60), { camera } = sun.shadow, { enabled, type } = renderer.shadowMap, saved = [];
  const way = new THREE.Vector3().fromArray(settings.sun_position).normalize();
  sun.position.copy(way).multiplyScalar(half * 3).add(focus);
  sun.lookAt(focus);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(camera, { left: -half, right: half, bottom: -half, top: half, near: 0.1, far: half * 8 });
  camera.updateProjectionMatrix();
  sun.shadow.normalBias = half * 0.0022;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 3;
  objects.traverse(mesh => {
    if (!mesh.isMesh || mesh.isSprite || mesh.material?.transparent && mesh.material.opacity < 0.9 || mesh.material?.isMeshBasicMaterial) return;
    saved.push([mesh, mesh.castShadow, mesh.receiveShadow]);
    mesh.castShadow = !mesh.userData.isTerrain && mesh.material?.name !== 'glass';
    mesh.receiveShadow = true;
  });
  let floor;
  if (settings.studio) {
    // The floor of the studio is not seen: only the shadow that falls on it.
    const low = new THREE.Box3().setFromObject(objects).min.y;
    floor = new THREE.Mesh(new THREE.PlaneGeometry(half * 8, half * 8).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#060a18', opacity: 0.4 }));
    floor.name = 'Studio shadow';
    floor.position.set(focus.x, (Number.isFinite(low) ? low : 0) - 0.002, focus.z);
    floor.receiveShadow = true;
    floor.raycast = () => {};
    rig.add(floor);
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return () => {
    for (const [mesh, cast, receive] of saved) { mesh.castShadow = cast; mesh.receiveShadow = receive; }
    renderer.shadowMap.enabled = enabled;
    renderer.shadowMap.type = type;
    floor?.geometry.dispose();
    floor?.material.dispose();
    floor?.removeFromParent();
    sun.shadow.dispose();
  };
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCastGroup, disposeCast } from './builder.js';

export function castPreview(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minZoom = 0.72;
  controls.maxZoom = 3;
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = 2.7;
  scene.add(new THREE.HemisphereLight(0xfff9f2, 0xb4c5ed, 1.85));
  for (const [x, y, z, color, level] of [
    [-4, 7, 5, 0xffebcf, 1.83],
    [6, 3, 1, 0xd1e4ff, 0.75],
    [2, 4, -5, 0x95c9ff, 2.1],
  ]) {
    const light = new THREE.DirectionalLight(color, level);
    light.position.set(x, y, z);
    scene.add(light);
  }
  let group,
    mixer,
    frame,
    bounds,
    mode = 'full',
    motion = '',
    last = 0;
  const forward = new THREE.Vector3(0.395, 0.067, 1).normalize();
  function resize() {
    if (!bounds) return;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const size = bounds.getSize(new THREE.Vector3());
    const radius =
      Math.max(size.y * 0.576, (size.x * 0.625 * h) / w, (size.z * 0.6 * h) / w) *
      (motion === 'jump' && mode === 'full' ? 1.3 : 1);
    camera.left = (-radius * w) / h;
    camera.right = -camera.left;
    camera.top = radius;
    camera.bottom = -radius;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function frameModel(nextMode = mode, direction) {
    if (!group) return;
    mode = nextMode;
    const look = direction || camera.position.clone().sub(controls.target).normalize();
    const head = group.getObjectByName('HEAD');
    bounds = new THREE.Box3().setFromObject(mode === 'head' ? head : group, true);
    const center = bounds.getCenter(new THREE.Vector3());
    if (motion === 'jump' && mode === 'full') center.y += bounds.getSize(new THREE.Vector3()).y * 0.11;
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(look, 16);
    resize();
    controls.update();
  }
  function play(name) {
    motion = name;
    if (!mixer) return;
    mixer.stopAllAction();
    const clip = group.userData.animationClips.find((c) => c.name === name);
    if (clip) mixer.clipAction(clip).reset().play();
    group.updateMatrixWorld(true);
    frameModel();
  }
  function tick(time) {
    frame = requestAnimationFrame(tick);
    if (document.hidden || !canvas.isConnected || document.getElementById('console-templates')?.open) return;
    const dt = Math.min((time - last) / 1000, 0.075);
    last = time;
    if (motion) mixer?.update(dt);
    controls.update();
    renderer.render(scene, camera);
  }
  function show(plan, target) {
    const fresh = buildCastGroup(plan, target);
    fresh.position.set(0, 0, 0);
    fresh.rotation.set(0, Math.PI, 0);
    fresh.visible = true;
    fresh.updateMatrixWorld(true);
    const first = !group;
    if (group) {
      mixer.stopAllAction();
      scene.remove(group);
      disposeCast(group);
    }
    group = fresh;
    scene.add(group);
    mixer = new THREE.AnimationMixer(group);
    if (first) frameModel('full', forward);
    play(motion);
    let triangles = 0;
    group.traverse((o) => {
      if (o.isMesh) triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3;
    });
    return { triangles, clips: group.userData.animationClips.map((c) => c.name) };
  }
  frame = requestAnimationFrame(tick);
  return {
    show,
    play,
    view(id) {
      camera.zoom = 1;
      frameModel(
        id === 'head' ? 'head' : 'full',
        id === 'angle' ? forward : id === 'back' ? new THREE.Vector3(0, 0.04, -1) : new THREE.Vector3(0, 0.04, 1),
      );
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mixer?.stopAllAction();
      disposeCast(group);
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// Offline inspection of the unmodified GLB exported from the MCP trial.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { applySky } from '../src/modules/viewport/scene-lighting.js';

async function start() {
  const data = JSON.parse(document.getElementById('payload').textContent);
  const canvas = document.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(37, 1, 0.01, 500);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  const bytes = Uint8Array.from(atob(data.glb), c => c.charCodeAt(0));
  const asset = await new GLTFLoader().parseAsync(bytes.buffer, '');
  scene.add(asset.scene);
  const { lighting, camera: shot } = asset.scene.children[0]?.userData.retrovisorScene ?? {};
  if (lighting) {
    // Punctual lights already come from KHR_lights_punctual in the GLB.
    applySky(scene, lighting);
    scene.add(new THREE.AmbientLight(lighting.ambient, lighting.ambient_intensity));
  } else {
    const key = new THREE.DirectionalLight(0xffecd7, 2.05);
    key.position.set(4, 8, 5);
    scene.add(new THREE.HemisphereLight(0xe1eaff, 0xbcb4cf, 1.85), key);
  }
  document.querySelector('[data-view="autor"]').hidden = !shot;
  const box = new THREE.Box3().setFromObject(asset.scene, true);
  const center = box.getCenter(new THREE.Vector3());
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
  if (!Number.isFinite(radius) || !radius) throw Error('Geometría vacía');
  const views = { inicio: data.view, frente: [0, 0.32, 1], planta: [0, 1, 0.001], detalle: [0.25, 0.34, 1] };
  function frame(id) {
    dirty = true;
    const original = id === 'autor';
    camera.fov = original ? shot.fov : 37;
    camera.near = original ? 0.02 : radius / 2000;
    camera.far = Math.max(4000, radius * 40);
    camera.updateProjectionMatrix();
    orbit.minDistance = Math.min(0.1, radius / 20);
    orbit.maxDistance = Math.max(1500, radius * 8);
    if (original) {
      orbit.target.fromArray(shot.target);
      camera.position.fromArray(shot.position);
      orbit.update();
      return;
    }
    if (id === 'detalle' && data.detail) {
      orbit.target.fromArray(data.detail, 3);
      camera.position.fromArray(data.detail);
      orbit.update();
      return;
    }
    const axis = new THREE.Vector3(...views[id]).normalize();
    orbit.target.copy(center);
    camera.position.copy(center).addScaledVector(axis, 3 * radius);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const pos = new THREE.Vector3();
    let distance = 0;
    asset.scene.traverse(node => {
      if (!node.isMesh) return;
      const attr = node.geometry.attributes.position;
      for (let i = 0; i < attr.count; ++i) {
        pos.fromBufferAttribute(attr, i).applyMatrix4(node.matrixWorld).sub(center);
        distance = Math.max(distance, axis.dot(pos) +
          Math.max(Math.abs(pos.dot(up)), Math.abs(pos.dot(right)) / camera.aspect) / tan);
      }
    });
    camera.position.copy(center).addScaledVector(axis, distance * (id === 'detalle' ? 0.56 : 1.09));
    orbit.update();
  }
  let dirty = true;
  orbit.addEventListener('change', () => { dirty = true; });
  function resize() {
    dirty = true;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  frame(shot ? 'autor' : data.detail ? 'detalle' : 'inicio');
  new ResizeObserver(resize).observe(canvas);
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => frame(b.dataset.view));
  const points = [];
  asset.scene.traverse(node => { if (node.isPointLight) points.push(node); });
  const switchLights = document.getElementById('points');
  switchLights.hidden = !points.length;
  switchLights.onclick = () => {
    const on = !points[0].visible;
    for (const point of points) point.visible = on;
    switchLights.setAttribute('aria-pressed', String(on));
    switchLights.textContent = on ? 'Apagar luces locales' : 'Encender luces locales';
    dirty = true;
  };
  const turn = document.querySelector('#turn');
  turn.onclick = () => {
    orbit.autoRotate = !orbit.autoRotate;
    turn.setAttribute('aria-pressed', String(orbit.autoRotate));
    turn.textContent = orbit.autoRotate ? 'Pausar' : 'Girar';
  };
  const link = document.getElementById('download');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
  document.querySelector('output').textContent = data.stats.meshes + ' mallas   /   ' +
    data.stats.triangles.toLocaleString('es-ES') + ' triángulos';
  renderer.setAnimationLoop(() => {
    orbit.update();
    if (!dirty) return;
    renderer.render(scene, camera);
    dirty = false;
    document.body.dataset.ready = 'true';
  });
}
start().catch(e => { document.querySelector('output').textContent = e.message; console.error(e); });

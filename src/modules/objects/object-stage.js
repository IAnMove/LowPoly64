import { AnimationMixer, Box3, OrthographicCamera, Raycaster, Vector2, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  aimPreview,
  createPreviewRenderer,
  disposeObject,
  previewAngles,
  previewScene,
} from './object-preview.js';

// Keep one isolated renderer per dialog. Draw only when the camera or model changes.
// Picking resolves an expanded mesh back to its editable root part, including copies.
export function setupStage(dialog, lang) {
  const find = (s) => dialog.querySelector(s);
  const canvas = find('[data-hero]'),
    views = find('[data-views]'),
    picker = find('[data-pick]'),
    info = find('[data-info]');
  const names = Object.keys(previewAngles);
  const labels = ['3/4', lang('Frente', 'Front'), lang('Perfil', 'Side'), lang('Detrás', 'Back')];
  const camera = new OrthographicCamera(-1, 1, 1, -1);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.zoomSpeed = 1.2;
  const ray = new Raycaster();
  let renderer,
    scene,
    group,
    layout,
    bounds,
    start,
    index = 0,
    aiming = false;
  let owners = new Map();
  function draw() {
    if (scene) renderer.render(scene, camera);
  }
  function mark(i) {
    [...views.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  }
  function preset(i) {
    if (!group) return;
    index = i;
    aiming = true;
    controls.target.copy(aimPreview(camera, bounds, names[i], group));
    if (mixer) fitPlayback();
    controls.minZoom = camera.zoom * 0.5;
    controls.maxZoom = camera.zoom * 6;
    controls.update();
    aiming = false;
    mark(i);
    draw();
  }
  labels.forEach((text, i) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => preset(i);
    views.append(b);
  });
  controls.addEventListener('change', () => {
    if (!scene || aiming) return;
    mark(-1);
    draw();
  });
  function focus(name) {
    if (!group) return;
    picker.value = name;
    picker.dispatchEvent(new Event('partfocus'));
    const item = layout.find((part) => part.name === name);
    info.textContent = item
      ? item.size.map((n) => +n.toFixed(2)).join(' × ') + ' · ' + item.triangles + ' △'
      : lang('Arrastra para girar · Pulsa para elegir', 'Drag to orbit · Click to pick');
    for (const [mesh, owner] of owners) {
      mesh.material.emissive?.setHex(owner === name ? 0x503406 : 0);
    }
    draw();
  }
  picker.onchange = () => focus(picker.value);
  canvas.onpointerdown = (e) => {
    start = e.isPrimary ? [e.clientX, e.clientY] : null;
  };
  canvas.onpointercancel = () => {
    start = null;
  };
  canvas.onpointerup = (e) => {
    if (!group || !start || !e.isPrimary || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4)
      return;
    start = null;
    const r = canvas.getBoundingClientRect();
    const p = new Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
    ray.setFromCamera(p, camera);
    const hit = ray.intersectObject(group, true)[0];
    focus(owners.get(hit?.object) || '');
  };
  canvas.onkeydown = (e) => {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (!Object.hasOwn(moves, e.key) || !group) return;
    e.preventDefault();
    const [x, y] = moves[e.key];
    const v = camera.position.clone().sub(controls.target);
    if (x) v.applyAxisAngle(camera.up, (x * Math.PI) / 12);
    if (y) v.applyAxisAngle(camera.up.clone().cross(v).normalize(), (-y * Math.PI) / 12);
    camera.position.copy(controls.target).add(v);
    controls.update();
  };
  for (const button of dialog.querySelectorAll('[data-zoom]')) {
    button.onclick = () => {
      if (!group) return;
      camera.zoom = Math.max(
        controls.minZoom,
        Math.min(controls.maxZoom, camera.zoom * Number(button.dataset.zoom)),
      );
      camera.updateProjectionMatrix();
      draw();
    };
  }
  let mixer, frameId, beforePlayback;
  function fitPlayback() {
    const clip = group.userData.animationClips[0];
    const time = mixer.time;
    const center = controls.target.clone();
    const envelope = new Box3();
    const relative = new Vector3();
    // Project the full trajectory onto the two screen axes. An open lid
    // can extend far beyond the height of the initial pose.
    const view = camera.quaternion.clone().invert();
    const poses = Math.max(16, ...clip.tracks.map((t) => t.times.length - 1));
    const stride = Math.max(1, Math.ceil(poses / 48));
    for (let i = 0; i < poses; i += stride) {
      mixer.setTime((clip.duration * i) / poses);
      group.updateMatrixWorld(true);
      group.traverse((node) => {
        if (!node.isMesh) return;
        const pos = node.geometry.attributes.position;
        for (let j = 0; j < pos.count; j++)
          envelope.expandByPoint(
            relative
              .fromBufferAttribute(pos, j)
              .applyMatrix4(node.matrixWorld)
              .sub(center)
              .applyQuaternion(view),
          );
      });
    }
    mixer.setTime(time);
    const offset = envelope.getCenter(new Vector3()).applyQuaternion(camera.quaternion);
    const span = envelope.getSize(new Vector3());
    const radius = Math.max(span.x, span.y, span.z) * 0.57;
    controls.target.add(offset);
    camera.position
      .copy(controls.target)
      .add(new Vector3(0, 0, radius * 3).applyQuaternion(camera.quaternion));
    camera.zoom = 2 / (Math.max(span.x, span.y) * 1.12);
    camera.near = 0.01 * radius;
    camera.far = radius * 6;
    camera.updateProjectionMatrix();
    controls.minZoom = camera.zoom * 0.5;
    controls.maxZoom = camera.zoom * 6;
    controls.update();
  }
  function stopMotion() {
    cancelAnimationFrame(frameId);
    mixer?.stopAllAction();
    mixer = null;
    if (beforePlayback) {
      camera.copy(beforePlayback.camera);
      controls.target.copy(beforePlayback.target);
      controls.minZoom = beforePlayback.min;
      controls.maxZoom = beforePlayback.max;
      controls.update();
      beforePlayback = null;
    }
    draw();
  }
  function clear() {
    stopMotion();
    if (group) disposeObject(group);
    owners.clear();
    group = scene = layout = bounds = null;
    canvas.hidden = picker.disabled = views.hidden = true;
    find('[data-zooms]').hidden = true;
    picker.replaceChildren();
    info.textContent = '';
  }
  clear();
  return {
    clear,
    focus,
    toggleMotion() {
      const clip = group?.userData?.animationClips?.[0];
      if (mixer || !clip) {
        stopMotion();
        return false;
      }
      beforePlayback = {
        camera: camera.clone(),
        target: controls.target.clone(),
        min: controls.minZoom,
        max: controls.maxZoom,
      };
      mixer = new AnimationMixer(group);
      mixer.clipAction(clip).play();
      fitPlayback();
      let last = performance.now();
      const animate = (time) => {
        if (!mixer) return;
        mixer.update(Math.min(0.1, (time - last) / 1000));
        last = time;
        draw();
        frameId = requestAnimationFrame(animate);
      };
      frameId = requestAnimationFrame(animate);
      return true;
    },
    selected: () => picker.value,
    show(object, review) {
      renderer ??= createPreviewRenderer(canvas);
      renderer.setSize(832, 832, false);
      group = object;
      scene = previewScene(group);
      bounds = new Box3().setFromObject(group, true);
      layout = review.layout;
      let j = 0;
      picker.add(new Option(lang('Objeto completo', 'Full model'), ''));
      for (const row of layout) {
        picker.add(new Option(row.name + (row.pieces > 1 ? ' ×' + row.pieces : ''), row.name));
        for (let i = 0; i < row.pieces; i++) {
          group.children[j++].traverse((child) => {
            if (child.isMesh) owners.set(child, row.name);
          });
        }
      }
      canvas.setAttribute(
        'aria-label',
        group.name + ' · ' + lang('Girar con las flechas', 'Use arrow keys to rotate'),
      );
      canvas.hidden = picker.disabled = views.hidden = false;
      find('[data-zooms]').hidden = false;
      info.textContent = lang('Arrastra para girar · Pulsa para elegir', 'Drag to orbit · Click to pick');
      preset(index);
    },
    dispose() {
      clear();
      controls.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}

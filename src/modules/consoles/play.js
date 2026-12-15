import * as T from 'three';
import { backdrop } from './backdrop.js';
import { consoleTemplates } from './templates.js';

const keys = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

function shadow(scene, x, z, radius) {
  const group = new T.Group();
  for (let i = 0; i < 4; i++) {
    const disc = new T.Mesh(
      new T.CircleGeometry(radius * (1 - i * 0.16), 20),
      new T.MeshBasicMaterial({ color: 0x130f2a, transparent: true, opacity: 0.128, depthWrite: false }),
    );
    disc.rotation.x = -Math.PI / 2;
    group.add(disc);
  }
  group.position.set(x, 0.048, z);
  scene.add(group);
  return group;
}

export function mountGame(surface, { recipe, actor, stage, clips }, { progress, retro, itemLabel }) {
  const id = recipe.console,
    info = consoleTemplates[id],
    night = id === 'ps1';
  const abort = new AbortController();
  const on = (target, event, fn) => target.addEventListener(event, fn, { signal: abort.signal });
  const scene = new T.Scene(),
    sky = backdrop(id, recipe.variant);
  scene.add(sky.root, stage, actor);
  const camera = new T.PerspectiveCamera(35, 16 / 9, 0.08, 146);
  camera.position.set(0, night ? 4.1 : 4.7, 12.25);
  camera.lookAt(0, night ? 1.46 : 1.52, 0);
  camera.updateMatrixWorld();
  const canvas = surface.querySelector('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: !night, preserveDrawingBuffer: true });
  function resolution(low) {
    const w = low ? (night ? 480 : 512) : 960;
    renderer.setSize(w, (w * 9) / 16, false);
    canvas.style.imageRendering = low ? 'pixelated' : 'auto';
  }
  resolution(retro);
  scene.add(new T.HemisphereLight(night ? 0xdde5ff : 0xfff9f2, 0xb4c5ed, 1.85));
  for (const [x, y, z, color, power] of [
    [-4, 7, 5, 0xffebcf, 1.83],
    [6, 3, 1, 0xd1e4ff, 0.75],
    [3, 4, -3, night ? 0xff69bd : 0xb8edff, 2.17],
  ]) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const blades = stage.getObjectByName('ASPAS');
  const playerShadow = shadow(scene, 0, 0, 0.52);
  const sparks = new T.Group();
  const twinkle = new T.OctahedronGeometry(0.091);
  const glint = new T.MeshBasicMaterial({ color: night ? 0x8affff : 0xfff3a9 });
  for (let i = 0; i < 10; i++) sparks.add(new T.Mesh(twinkle, glint));
  scene.add(sparks);
  let burst = 1;
  const mixer = new T.AnimationMixer(actor);
  const actions = new Map(clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
  let action;
  function motion(name) {
    const next = actions.get(name);
    if (!next || action === next) return;
    action?.fadeOut(0.13);
    action = next.reset().fadeIn(0.13).play();
    surface.dataset.motion = name;
  }
  const start = actor.position.clone(),
    heading = actor.rotation.y;
  const [left, right, back, front] = info.limits;
  const pressed = new Set();
  const velocity = new T.Vector2();
  const target = new T.Vector2();
  let navigating = false,
    score = 0,
    elapsed = 0,
    jumpTime = 1;
  function jump() {
    if (jumpTime < 1) return;
    jumpTime = 0;
    motion('jump');
  }
  const items = info.spots.map(([x, z], index) => {
    const node = stage.getObjectByName('FICHA_' + index);
    const button = document.createElement('button');
    button.className = 'rv-pickup';
    button.setAttribute('aria-label', itemLabel + ' ' + (index + 1));
    button.dataset.pickup = index;
    const p = new T.Vector3(x, 0.636, z).project(camera);
    button.style.left = 50 * (1 + p.x) + '%';
    button.style.top = 50 * (1 - p.y) + '%';
    surface.append(button);
    button.onclick = () => {
      target.set(x, z);
      navigating = true;
      canvas.focus({ preventScroll: true });
    };
    return { node, button, x, z, base: node.position.y, shade: shadow(scene, x, z, 0.257) };
  });

  function reset() {
    actor.position.copy(start);
    actor.rotation.y = heading;
    score = 0;
    jumpTime = 1;
    burst = 1;
    navigating = false;
    pressed.clear();
    for (const item of items) {
      item.node.visible = item.shade.visible = true;
      item.button.hidden = false;
    }
    motion('idle');
    progress(0);
  }
  const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const ray = new T.Raycaster(),
    hit = new T.Vector3();
  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: (2 * (event.clientX - rect.left)) / rect.width - 1,
        y: 1 - (2 * (event.clientY - rect.top)) / rect.height,
      },
      camera,
    );
    if (!ray.ray.intersectPlane(ground, hit)) return;
    target.set(T.MathUtils.clamp(hit.x, left, right), T.MathUtils.clamp(hit.z, back, front));
    navigating = true;
  }
  on(canvas, 'pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    aim(e);
  });
  on(canvas, 'pointermove', (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) aim(e);
  });
  const panel = surface.closest('.rv-console');
  on(panel, 'keydown', (e) => {
    if (e.code === 'Space' && e.target === canvas) {
      e.preventDefault();
      if (!e.repeat) jump();
      return;
    }
    if (
      ['SELECT', 'TEXTAREA', 'INPUT'].includes(e.target.tagName) ||
      !Object.hasOwn(keys, e.code) ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    e.preventDefault();
    pressed.add(e.code);
    navigating = false;
  });
  on(panel, 'keyup', (e) => pressed.delete(e.code));
  on(window, 'blur', () => pressed.clear());

  function update(dt) {
    elapsed += dt;
    sky.animate(elapsed, dt);
    if (blades) blades.rotation.z = elapsed * 0.48;
    const pos = actor.position;
    velocity.set(0, 0);
    if (navigating) {
      velocity.set(target.x - pos.x, target.y - pos.z);
      if (velocity.length() < 0.018) navigating = false;
    } else {
      for (const code of pressed) {
        velocity.x += keys[code][0];
        velocity.y += keys[code][1];
      }
    }
    const distance = velocity.length();
    const walking = navigating && distance < 0.64;
    const step = Math.min(navigating ? distance : Infinity, dt * (walking ? 2.26 : 4.42));
    if (distance > 0.015) {
      velocity.normalize();
      pos.x = T.MathUtils.clamp(pos.x + velocity.x * step, left, right);
      pos.z = T.MathUtils.clamp(pos.z + velocity.y * step, back, front);
    }
    for (const [i, item] of items.entries()) {
      if (!item.node.visible) continue;
      item.node.position.y = item.base + 0.074 * Math.sin(elapsed * 3.1 + i);
      item.node.rotation.y = (night ? 0.38 : 1.04) * Math.sin(elapsed * 1.91 + i);
      if (Math.hypot(item.x - pos.x, item.z - pos.z) < 0.56) {
        item.node.visible = item.shade.visible = false;
        item.button.hidden = true;
        sparks.position.copy(item.node.position);
        burst = 0;
        progress(++score);
      }
    }
    sparks.visible = burst < 1;
    if (sparks.visible) {
      burst = Math.min(1, burst + dt * 1.81);
      sparks.children.forEach((star, i) => {
        const a = i * 2.39996;
        star.position.set(Math.sin(a) * burst, burst * (i % 2 ? 0.69 : 1.32), Math.cos(a) * burst);
        star.scale.set(1 - burst, (1 - burst) * 2.36, 1 - burst);
      });
    }
    const moving = distance > 0.018;
    const won = score === items.length;
    const angle = moving ? Math.PI + Math.atan2(velocity.x, velocity.y) : won ? Math.PI : actor.rotation.y;
    const diff = angle - actor.rotation.y;
    actor.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 16));
    // The clip crouches at 0.2s and lands at 0.8s. Add the flight arc
    // only between those marks, keeping the ground shadow under the player.
    jumpTime = Math.min(1, jumpTime + dt);
    const flight = T.MathUtils.clamp((jumpTime - 0.2) / 0.6, 0, 1);
    const lift = 4 * flight * (1 - flight);
    pos.y = start.y + 0.57 * lift;
    playerShadow.scale.setScalar(1 - 0.32 * lift);
    if (jumpTime === 1) motion(moving ? (walking ? 'walk' : 'run') : won ? 'cheer' : 'idle');
    playerShadow.position.x = pos.x;
    playerShadow.position.z = pos.z;
    mixer.update(dt);
    renderer.render(scene, camera);
  }
  reset();
  update(0);
  let last = performance.now(),
    frame;
  function loop(now) {
    if (document.visibilityState !== 'hidden' && !panel.querySelector('.rv-apply[open]'))
      update(Math.min(0.1, Math.max(0, (now - last) / 1000)));
    last = now;
    frame = requestAnimationFrame(loop);
  }
  frame = requestAnimationFrame(loop);
  return {
    reset,
    resolution,
    jump,
    dispose() {
      cancelAnimationFrame(frame);
      abort.abort();
      for (const item of items) item.button.remove();
      mixer.stopAllAction();
      mixer.uncacheRoot(actor);
      const resources = new Set();
      scene.traverse((node) => {
        if (node.geometry) resources.add(node.geometry);
        if (node.material) for (const mat of [node.material].flat()) resources.add(mat);
      });
      for (const resource of resources) resource.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.replaceWith(canvas.cloneNode(false));
    },
  };
}

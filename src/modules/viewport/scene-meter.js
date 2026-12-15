import * as THREE from 'three';

// Two small passes, one for actual lit pixels and one for frontmost object IDs.
// Ignore the bright sky, editor overlays and terrain when judging subject exposure.
export function measureFrame(state) {
  const { scene, camera, renderer, userObjects, stage } = state;
  const aspect = THREE.MathUtils.clamp(camera.aspect || 1, 0.1, 10);
  const width = Math.round(224 * Math.min(aspect, 1));
  const height = Math.round(224 * Math.min(1 / aspect, 1));
  const target = new THREE.WebGLRenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace });
  const colors = new Uint8Array(width * height * 4);
  const ids = new Uint8Array(colors.length);
  const previous = {
    background: scene.background, fog: scene.fog, target: renderer.getRenderTarget(),
    clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear,
  };
  const hidden = [], highlights = new Map(), materials = new Map(), labels = [];
  const counts = new Map(), edges = new Set();
  const objects = userObjects.children;
  const draw = pixels => {
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  };
  try {
    for (const child of scene.children) {
      if (!child.visible || child === userObjects || child.isLight || child === stage.rig) continue;
      child.visible = false;
      hidden.push(child);
    }
    userObjects.traverseVisible(mesh => {
      const original = state.originalEmissive.get(mesh.uuid);
      const color = mesh.material?.emissive;
      if (original && color && !highlights.has(color)) {
        highlights.set(color, color.clone());
        color.copy(original);
      }
    });
    scene.background = null;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.autoClear = true;
    draw(colors);
    scene.fog = null;
    objects.forEach((root, index) => {
      if (!root.visible) return;
      const label = new THREE.MeshBasicMaterial({ color: index + 1, fog: false, toneMapped: false, side: THREE.DoubleSide });
      labels.push(label);
      root.traverseVisible(mesh => {
        if (!mesh.isMesh || mesh.material?.opacity < 0.08) {
          if (mesh.isMesh || mesh.isLine || mesh.isSprite || mesh.isPoints) {
            mesh.visible = false;
            hidden.push(mesh);
          }
          return;
        }
        materials.set(mesh, mesh.material);
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(() => label) : label;
      });
    });
    draw(ids);
  } finally {
    for (const [mesh, material] of materials) mesh.material = material;
    for (const [color, old] of highlights) color.copy(old);
    for (const node of hidden) node.visible = true;
    for (const label of labels) label.dispose();
    scene.background = previous.background;
    scene.fog = previous.fog;
    renderer.setClearColor(previous.clear, previous.alpha);
    renderer.autoClear = previous.autoClear;
    renderer.setRenderTarget(previous.target);
    target.dispose();
  }
  let dark = 0, bright = 0, samples = 0, sum = 0;
  for (let i = 0; i < ids.length; i += 4) {
    const index = (ids[i] << 16 | ids[i + 1] << 8 | ids[i + 2]) - 1;
    const root = objects[index];
    if (!root || root.userData.isTerrain) continue;
    counts.set(root, (counts.get(root) || 0) + 1);
    const pixel = i / 4;
    if (pixel < width || pixel >= width * (height - 1) || pixel % width === 0 || pixel % width === width - 1)
      edges.add(root);
    const luma = (colors[i] * 0.213 + colors[i + 1] * 0.715 + colors[i + 2] * 0.072) / 255;
    sum += luma;
    samples++;
    if (luma < 0.105) dark++;
    if (luma > 0.965) bright++;
  }
  const ratio = n => samples ? Math.round(n / samples * 100) : null;
  return { counts, edges, area: width * height, exposure: {
    samples, mean: ratio(sum), darkPercent: ratio(dark), brightPercent: ratio(bright),
  } };
}

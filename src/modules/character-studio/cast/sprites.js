import * as T from 'three';

// A fixed orthographic frame for the whole action keeps the feet and scale
// consistent when the pose or the direction changes.
export async function spriteSheet(group, motion) {
  const frames = 8,
    directions = 8,
    tile = 128;
  const clip = group.userData.animationClips.find((c) => c.name === motion);
  if (!clip) throw new Error('Unknown clip ' + motion);
  const atlas = document.createElement('canvas');
  atlas.width = frames * tile;
  atlas.height = directions * tile;
  const context = atlas.getContext('2d');
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
  const mixer = new T.AnimationMixer(group);
  try {
    renderer.setSize(tile, tile, false);
    const scene = new T.Scene();
    const sun = new T.DirectionalLight(0xffefdd, 1.85);
    group.position.set(0, 0, 0);
    group.rotation.set(0, Math.PI, 0);
    group.scale.setScalar(1);
    scene.add(group, new T.HemisphereLight(0xfffbf1, 0xb7caf7, 2.15), sun);
    mixer.clipAction(clip).play();
    const bounds = new T.Box3();
    const samples = Array.from({ length: frames }, (_, index) => (index * clip.duration) / frames);
    for (const time of samples) {
      mixer.setTime(time);
      group.updateMatrixWorld(true);
      bounds.union(new T.Box3().setFromObject(group, true));
    }
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const width = Math.hypot(size.x, size.z);
    const radius = Math.max(width, size.y + 0.1 * width) * 0.541;
    const camera = new T.OrthographicCamera(-radius, radius, radius, -radius, 0.1, 90);
    for (let row = 0; row < directions; row++) {
      const angle = (row * Math.PI * 2) / directions;
      const view = new T.Vector3(Math.sin(angle), 0.09, Math.cos(angle));
      camera.position.copy(center).addScaledVector(view, 18);
      camera.lookAt(center);
      sun.position.set(4 * Math.sin(angle - 0.72), 6, 4 * Math.cos(angle - 0.72));
      for (const [index, time] of samples.entries()) {
        mixer.setTime(time);
        renderer.render(scene, camera);
        context.drawImage(renderer.domElement, index * tile, row * tile);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return await new Promise((resolve, reject) =>
      atlas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png'),
    );
  } finally {
    mixer.stopAllAction();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

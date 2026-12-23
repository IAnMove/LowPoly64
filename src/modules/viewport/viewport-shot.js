import { retroRender } from './retro-effects.js';
import { state } from '../shared/state.js';

// This copies just the rendered 3D canvas, never the surrounding page,
// panels, input controls, or any of the user's other windows.
export function renderViewport(camera, clean=true, screen) {
  // The model needs to inspect the actual design, including selected parts.
  // Keep selection, controls and history intact, even when WebGL throws.
  const helper = state.transformControls?.getHelper();
  const visible = helper?.visible;
  const guides = clean ? state.stage.guides.filter(object=>object.visible && !object.isMesh) : [];
  const highlights = new Map();
  try {
    if (helper) helper.visible = false;
    for (const guide of guides) guide.visible=false;
    if (state.originalEmissive.size) {
      state.userObjects.traverse(node => {
        const color = node.material?.emissive;
        const original = state.originalEmissive.get(node.uuid);
        if (!color || !original || highlights.has(color)) return;
        highlights.set(color, color.clone());
        color.copy(original);
      });
    }
    state.stage.shadows.update(state.stage.lighting, true);
    retroRender(camera,screen);
  } finally {
    for (const [color, highlight] of highlights) color.copy(highlight);
    if (helper) helper.visible = visible;
    for (const guide of guides) guide.visible=true;
  }
}

export function captureViewportCanvas(maxWidth, maxHeight, clean=false, camera=state.camera) {
  renderViewport(camera,clean);
  const source = state.renderer.domElement;
  const scale = Math.min(1, maxWidth / source.width, maxHeight / source.height);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  let canvas = source;
  if (width !== source.width || height !== source.height) {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(source, 0, 0, width, height);
  }
  return canvas;
}

export function previewForReview(camera) {
  const canvas=captureViewportCanvas(768,672,true,camera);
  if (canvas.width<2 || canvas.height<2) throw Error('Abre el visor 3D antes de capturar.');
  const image=canvas.toDataURL('image/jpeg',.84);
  if (!image.startsWith('data:image/jpeg;base64,') || image.length>524288)
    throw Error('No se pudo preparar una vista compacta del modelo.');
  return image;
}

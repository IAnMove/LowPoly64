import { useGameMaterial } from '../shared/game-material.js';
import { createMaterial } from '../shared/materials.js';
import { componentStyle } from './object-styles.js';
import * as THREE from 'three';
import { buildGroupFromDefinition } from '../viewport/definition-build.js';
import { buildObject as build, disposeObject } from './object-review.js';
import { configureTexture, rememberTextureTransform, setRetroFilter } from '../shared/textures.js';
import { printPixels } from './print-art.js';
export { disposeObject, inspectObject } from './object-review.js';

function drawPrint(mesh,{image,pattern,finish,surface}) {
  const canvas=document.createElement('canvas');
  canvas.width=image.width;
  canvas.height=image.height;
  canvas.getContext('2d').putImageData(new ImageData(printPixels(image),image.width,image.height),0,0);
  const texture=new THREE.CanvasTexture(canvas);
  configureTexture(texture);
  if(finish || surface) setRetroFilter(texture,image.filter==='linear'?'soft':'crisp');
  texture.userData.psx='print:'+pattern;
  texture.name='Retrovisor '+pattern;
  mesh.userData.texture=texture;
  mesh.userData.textureEnabled=true;
  mesh.userData.colorBeforeTexture=mesh.material.color.getHex();
  mesh.material.color.setHex(0xffffff);
  mesh.material.map=texture;
  mesh.material.needsUpdate=true;
  if(surface) useGameMaterial(mesh,surface,createMaterial);
  rememberTextureTransform(mesh,texture);
}

export function buildObject(recipe) {
  return build(recipe, buildGroupFromDefinition, drawPrint);
}

export function frameFirstObject(group, camera, controls) {
  const sphere = new THREE.Box3().setFromObject(group, true).getBoundingSphere(new THREE.Sphere());
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const limitingAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
  const distance = THREE.MathUtils.clamp(
    (sphere.radius * 1.18) / Math.sin(limitingAngle),
    controls.minDistance,
    controls.maxDistance,
  );
  controls.target.copy(sphere.center);
  camera.position.set(0.7, 0.42, 1).setLength(distance).add(sphere.center);
  controls.update();
}

export function createPreviewRenderer(canvas) {
  return new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
}

export function previewScene(group) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141820);
  scene.add(group, new THREE.HemisphereLight(0xfffaff, 0xd7e3ff, 1.65));
  const key = new THREE.DirectionalLight(0xffedd5, 2.15);
  key.position.set(-4, 7, 5);
  const rim = new THREE.DirectionalLight(0xbde7ff, 1.3);
  rim.position.set(4, 3, -5);
  scene.add(key, rim);
  return scene;
}

import { aimPreview } from './object-camera.js';
export { aimPreview, previewAngles } from './object-camera.js';
// Render an isolated, uncommitted group. No editor camera, selection or history changes.
export function renderObjectViews(
  group,
  width = 448,
  height = width,
  views = ['three-quarter', 'front', 'profile'],
  sharedRenderer,
) {
  const renderer = sharedRenderer || createPreviewRenderer();
  const scene = previewScene(group);
  try {
    renderer.setSize(width, height, false);
    const box = new THREE.Box3().setFromObject(group, true);
    const aspect = width / height;
    return views.map((view) => {
      const camera = new THREE.OrthographicCamera(-aspect, aspect, 1, -1);
      aimPreview(camera, box, view, group);
      renderer.render(scene, camera);
      return {
        view,
        width,
        height,
        filename: view + '.png',
        mimeType: 'image/png',
        data: renderer.domElement.toDataURL('image/png').split(',')[1],
      };
    });
  } finally {
    scene.remove(group);
    if (!sharedRenderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
}

export function renderComponentThumbnails(components) {
  const renderer = createPreviewRenderer();
  const images = new Map();
  try {
    for (const { id, source } of components) {
      const style = componentStyle(id);
      const sample = buildObject(source ?? { name: id, ...(style ? {style} : {}), parts: [{ name: 'sample', use: id }] });
      try {
        const [view] = renderObjectViews(sample, 128, 88, ['three-quarter'], renderer);
        images.set(id, 'data:image/png;base64,' + view.data);
      } finally {
        disposeObject(sample);
      }
    }
    return images;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

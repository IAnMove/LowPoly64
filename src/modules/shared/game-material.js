import * as THREE from 'three';
import { gameSurface, gameDescription } from './game-surface.js';
import { gameRelief } from './game-relief.js';
import { gameNormals } from '../viewport/game-normals.js';

// Shared by all scenes. At most one pair per named surface and one studio
// reflection, independent of how often the user revises or swaps the model.
const pairs = new Map();
let environment;

function reliefTexture(bytes, width, height, name) {
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RGBAFormat);
  texture.name = 'Retrovisor ' + name;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function reliefMaps(kind, material, decorated) {
  const src = material.map?.image;
  if (decorated && src?.width && src.width <= 960 && src.height && src.height <= 640) {
    const canvas = document.createElement('canvas');
    canvas.width = src.width;
    canvas.height = src.height;
    const context = canvas.getContext('2d');
    context.drawImage(src,0,0);
    const pixels = context.getImageData(0,0,src.width,src.height);
    const { width, height, normal, orm } = gameRelief(kind,pixels);
    const result = {
      normal: reliefTexture(normal, width, height, kind + ' detail normal'),
      packed: reliefTexture(orm, width, height, kind + ' detail ORM'),
    };
    material.addEventListener('dispose', () => {
      result.normal.dispose();
      result.packed.dispose();
    });
    return result;
  }
  if (!pairs.has(kind)) {
    const { width, height, normal, orm } = gameRelief(kind);
    pairs.set(kind, {
      normal: reliefTexture(normal, width, height, kind + ' normal'),
      packed: reliefTexture(orm, width, height, kind + ' ORM'),
    });
  }
  return pairs.get(kind);
}

// Small, local HDR studio. Reflected strip lights move as the viewer orbits.
// This belongs to the preview, never to the exported color map.
export function studioReflection() {
  if (environment) return environment;
  const w = 256, h = 128;
  const pixels = new Uint16Array(w * h * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = 2 * Math.PI * ((i + .5) / w - .5), b = Math.PI * ((j + .5) / h - .5);
    const x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b);
    const sky = .033 + .17 * Math.max(0, y) + .051 * Math.max(0, -y);
    const top = 2.8 * Math.max(0, y) ** 14;
    const key = x < 0 && Math.abs(z - .32) < .22 && Math.abs(y - .38) < .48 ? 5.2 : 0;
    const fill = x > 0 && Math.abs(z - .55) < .12 && Math.abs(y - .08) < .53 ? 3.3 : 0;
    const rim = z < 0 && Math.abs(y - .26) < .16 ? 2.35 : 0;
    const k = 4 * (j * w + i);
    pixels[k] = half(sky + key + .73 * fill + .57 * rim + .96 * top);
    pixels[k + 1] = half(1.13 * sky + .91 * key + .91 * fill + .78 * rim + .97 * top);
    pixels[k + 2] = half(1.42 * sky + .76 * key + fill + rim + top);
    pixels[k + 3] = half(1);
  }
  environment = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  environment.name = 'Retrovisor studio';
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.magFilter = environment.minFilter = THREE.LinearFilter;
  environment.needsUpdate = true;
  return environment;
}

function install(material, surface, hasUV) {
  const { kind, look, normalScale, emission } = surface;
  material.userData.gameSurface = gameDescription(surface);
  material.envMap = studioReflection();
  const bright = kind === 'metal' || kind === 'glass' || kind === 'eye';
  material.envMapIntensity = (look === 'ps3' ? 1 : .45) * (bright ? .81 : .36);
  if (normalScale && hasUV) {
    const { normal, packed } = reliefMaps(kind, material, surface.decorated);
    material.normalMap = normal;
    material.normalScale.setScalar(normalScale);
    material.roughnessMap = material.metalnessMap = material.aoMap = packed;
  }
  if (emission) {
    material.emissiveMap = material.map;
    material.emissive.copy(material.color).multiplyScalar(emission);
  }
  material.needsUpdate = true;
}

export function useGameMaterial(mesh, surface, createMaterial) {
  const old = mesh.material;
  const material = createMaterial('Standard', {
    color: old.color.getHex(), map: old.map, flatShading: false,
    roughness: surface.roughness, metalness: surface.metalness,
    vertexColors: old.vertexColors, opacity: old.opacity, wireframe: old.wireframe,
  });
  material.side = old.side;
  material.alphaTest = old.alphaTest;
  material.transparent = old.transparent;
  material.depthWrite = old.depthWrite;
  install(material, surface, !!mesh.geometry.attributes.uv);
  mesh.material = material;
  old.dispose();
}

// Only symbolic keys are read from a project. No external resources or
// user-supplied map resolutions. Keep any material sliders the user edited.
export function restoreGameMaterial(mesh, spec) {
  if (!spec || !mesh.material.isMeshStandardMaterial) return;
  const surface = gameSurface(spec.look, spec.kind, spec.shade, spec.decorated === true);
  if (!surface) return;
  gameNormals(mesh.geometry, surface.shade);
  install(mesh.material, surface, !!mesh.geometry.attributes.uv);
}

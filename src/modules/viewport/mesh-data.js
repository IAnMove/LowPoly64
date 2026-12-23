// Geometry parameters, material kind and texture of one mesh, as plain data.
import * as THREE from 'three';
import { configureTexture, applyTextureTransform, getTextureTransform, rememberTextureTransform } from '../shared/textures.js';
import { cloneGeometryParams } from './custom-geometries.js';
import { applyFaceDecalTexture, cloneFaceDecalSpec } from '../texture/texture-generator.js';

export function cloneStructuredValue(value) {
  if (Array.isArray(value)) return value.map((entry) => cloneStructuredValue(entry));
  if (value && typeof value === 'object') {
    const clone = {};
    Object.entries(value).forEach(([key, entry]) => {
      clone[key] = cloneStructuredValue(entry);
    });
    return clone;
  }
  return value;
}

export function getGeometryType(mesh) {
  const g = mesh.geometry;
  if (!g) return null;
  if (g.type === 'BoxGeometry') return 'cube';
  if (g.type === 'SphereGeometry') return 'sphere';
  if (g.type === 'CylinderGeometry') return 'cylinder';
  if (g.type === 'ConeGeometry') return 'cone';
  if (g.type === 'PlaneGeometry') return 'plane';
  if (g.type === 'CapsuleGeometry') return 'capsule';
  if (g.type === 'TorusGeometry') return 'torus';
  if (g.type === 'WedgeGeometry') return 'wedge';
  if (g.type === 'PyramidGeometry') return 'pyramid';
  if (g.type === 'TaperedBoxGeometry') return 'taperedBox';
  if (g.type === 'LimbLoftGeometry') return 'limbLoft';
  if (g.type === 'LatheGeometry') return 'lathe';
  if (g.type === 'CustomGeometry') return 'custom';
  return 'unknown';
}

export function getGeometryParams(mesh) {
  if (mesh?.userData?.geometryParams && Object.keys(mesh.userData.geometryParams).length) {
    return cloneGeometryParams(mesh.userData.geometryParams);
  }
  const g = mesh.geometry;
  if (!g) return {};
  if (g.parameters && Object.keys(g.parameters).length) return cloneGeometryParams(g.parameters);
  const position = g.attributes?.position;
  if (!position) return {};
  const vertices = Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i)]);
  const count = g.index?.count || position.count;
  const faces = Array.from({ length: count / 3 }, (_, i) => [0, 1, 2].map((n) => g.index ? g.index.getX(i * 3 + n) : i * 3 + n));
  const uv = g.attributes.uv;
  return { vertices, faces, ...(uv ? { uvs: Array.from({ length: uv.count }, (_, i) => [uv.getX(i), uv.getY(i)]) } : {}) };
}

export function getMaterialType(mesh) {
  const m = mesh.material;
  if (!m) return 'Lambert';
  if (m.isMeshBasicMaterial) return 'Basic';
  if (m.isMeshLambertMaterial) return 'Lambert';
  if (m.isMeshPhongMaterial) return 'Phong';
  if (m.isMeshStandardMaterial) return 'Standard';
  return 'Lambert';
}

function extractTextureDataURL(mesh) {
  const tex = mesh.userData.texture || mesh.material.map;
  if (!tex || !tex.image) return null;
  try {
    const img = tex.image;
    // If the image is already a canvas, use toDataURL directly
    if (img instanceof HTMLCanvasElement) {
      return img.toDataURL('image/png');
    }
    const canvas = document.createElement('canvas');
    canvas.width = img.width || img.naturalWidth || 256;
    canvas.height = img.height || img.naturalHeight || 256;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch (_) {
    return null;
  }
}

export function serializeTextureData(mesh) {
  if (!mesh.userData.textureEnabled) return null;
  const dataURL = extractTextureDataURL(mesh);
  if (!dataURL) return null;
  const data = {
    dataURL,
    ...(mesh.material.map?.userData.psx ? { psx: mesh.material.map.userData.psx } : {}),
    colorBeforeTexture: mesh.userData.colorBeforeTexture !== undefined
      ? '#' + new THREE.Color(mesh.userData.colorBeforeTexture).getHexString()
      : null,
    transform: mesh.userData.textureTransform || getTextureTransform(mesh.userData.texture || mesh.material.map),
  };
  if (mesh.userData.faceUVs) {
    data.faceUVs = mesh.userData.faceUVs.map((d) => ({ ...d }));
  }
  if (mesh.userData.textureProcessing) {
    data.processing = cloneStructuredValue(mesh.userData.textureProcessing);
  }
  if (mesh.userData.decalSpec) {
    data.decal = cloneFaceDecalSpec(mesh.userData.decalSpec);
  }
  return data;
}

export async function restoreTexture(mesh, texData) {
  if (!texData) return false;
  if (texData.decal) {
    applyFaceDecalTexture(mesh, texData.decal);
    await Promise.resolve(mesh.userData?.decalTextureReady).catch(() => null);
    return true;
  }
  if (!texData.dataURL) return false;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const texture = new THREE.Texture(img);
      configureTexture(texture);
      if (typeof texData.psx === 'string') texture.userData.psx = texData.psx.slice(0,164);
      if (texData.transform) {
        applyTextureTransform(texture, texData.transform);
      }
      mesh.userData.texture = texture;
      mesh.userData.textureEnabled = true;
      if (texData.processing) {
        mesh.userData.textureProcessing = cloneStructuredValue(texData.processing);
      }
      rememberTextureTransform(mesh, texture);
      if (texData.colorBeforeTexture) {
        mesh.userData.colorBeforeTexture = new THREE.Color(texData.colorBeforeTexture).getHex();
      }
      mesh.material.map = texture;
      mesh.material.color.set(0xffffff);
      mesh.material.needsUpdate = true;
      if (texData.faceUVs && mesh.userData.geometryType === 'cube') {
        mesh.userData.faceUVs = texData.faceUVs.map((d) => ({ ...d }));
        const uvAttr = mesh.geometry.attributes.uv;
        if (uvAttr) {
          for (let face = 0; face < 6; face++) {
            const d = texData.faceUVs[face];
            if (!d) continue;
            const base = face * 4;
            const rad = THREE.MathUtils.degToRad(d.rot || 0);
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const corners = [[0, 1], [1, 1], [0, 0], [1, 0]];
            corners.forEach((c, i) => {
              const cx = c[0] - 0.5;
              const cy = c[1] - 0.5;
              const rx = cx * cos - cy * sin + 0.5;
              const ry = cx * sin + cy * cos + 0.5;
              uvAttr.setXY(base + i, d.ou + rx * d.su, d.ov + ry * d.sv);
            });
          }
          uvAttr.needsUpdate = true;
        }
      }
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = texData.dataURL;
  });
}

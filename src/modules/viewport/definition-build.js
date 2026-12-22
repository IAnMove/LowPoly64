// Builds a Three.js group from the pieces of a definition: an object, a
// template or a character. It knows nothing about the catalogue.
import * as THREE from 'three';
import { createMaterial } from '../shared/materials.js';
import { state } from '../shared/state.js';
import { configureTexture, applyTextureTransform, rememberTextureTransform } from '../shared/textures.js';
import { compileAnimation } from '../animation/animation.js';
import { applyFaceDecalTexture } from '../texture/texture-generator.js';
import { buildPieceGroups } from './piece-groups.js';
import { applyFaceColors } from './retro-effects.js';

const FACE_DECAL_TEXTURE_TRANSFORM = Object.freeze({
  offset: [0, 1],
  repeat: [1, -1],
  rotation: 0,
  center: [0.5, 0.5],
});

function applyFaceUVs(mesh, faceUVs) {
  if (!mesh?.geometry?.attributes?.uv || !Array.isArray(faceUVs) || mesh.userData.geometryType !== 'cube') return;
  const uvAttr = mesh.geometry.attributes.uv;
  for (let face = 0; face < 6; face++) {
    const d = faceUVs[face];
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

function applySerializedTexture(mesh, textureDef) {
  if (!mesh || !textureDef?.dataURL) return;
  if (textureDef.decal) {
    applyFaceDecalTexture(mesh, textureDef.decal);
    return;
  }
  const img = new Image();
  img.onload = () => {
    const texture = new THREE.Texture(img);
    configureTexture(texture);
    if (textureDef.transform) {
      applyTextureTransform(texture, textureDef.transform);
    }
    mesh.userData.texture = texture;
    mesh.userData.textureEnabled = true;
    if (textureDef.processing) {
      mesh.userData.textureProcessing = JSON.parse(JSON.stringify(textureDef.processing));
    }
    mesh.userData.colorBeforeTexture = mesh.material?.color?.getHex?.() ?? 0xffffff;
    rememberTextureTransform(mesh, texture);
    mesh.material.map = texture;
    mesh.material.color.set(0xffffff);
    mesh.material.needsUpdate = true;
    if (textureDef.faceUVs) {
      mesh.userData.faceUVs = textureDef.faceUVs.map((d) => ({ ...d }));
      applyFaceUVs(mesh, textureDef.faceUVs);
    }
  };
  img.src = textureDef.dataURL;
}

function cloneTextureDefinition(textureDef) {
  return textureDef ? JSON.parse(JSON.stringify(textureDef)) : textureDef;
}

function resolveSerializedTextureDefinition(pieceName, textureDef) {
  if (!textureDef) return textureDef;
  const normalizedName = String(pieceName || '').trim().toUpperCase();
  if (normalizedName !== 'FACE_DECAL' || textureDef.transform) {
    return textureDef;
  }
  return {
    ...textureDef,
    transform: JSON.parse(JSON.stringify(FACE_DECAL_TEXTURE_TRANSFORM)),
  };
}

export function buildGroupFromDefinition(def, { compileAnimations = true } = {}) {
  const group = buildPieceGroups(def, {
    currentMaterialType: state.currentMaterialType,
    createMaterial,
    applyFaceColors,
    decorate(mesh, piece, pieceName) {
      const resolvedTextureDef = resolveSerializedTextureDefinition(pieceName, piece.texture);
      if (resolvedTextureDef) mesh.userData.textureDefinition = cloneTextureDefinition(resolvedTextureDef);
      if (piece.decal) {
        applyFaceDecalTexture(mesh, piece.decal);
      } else if (resolvedTextureDef) {
        applySerializedTexture(mesh, resolvedTextureDef);
      }
    },
  });
  if (compileAnimations && Array.isArray(def.animations) && def.animations.length > 0) {
    group.userData.animations = def.animations.map((anim) => ({ ...anim }));
    group.userData.animationClips = group.userData.animations
      .map((animDef) => compileAnimation(animDef, group))
      .filter(Boolean);
  }

  return group;
}

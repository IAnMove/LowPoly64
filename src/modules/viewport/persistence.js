import { restoreGameMaterial } from '../shared/game-material.js';
import * as THREE from 'three';
import { state } from '../shared/state.js';
import { serializeNativeGltfGroup, deserializeNativeGltfGroup, validateNativeGltfJSON } from './native-gltf.js';
import { deserializeClay, keepsItsClay, serializeClay, shareClay, validateClayData, withOwnClay } from '../ask/clay-saved.js';
import { deserializeCharacter, keepsItsGlb, serializeCharacter, validateCharacterData } from '../characters/saved.js';
import { rebuildRigAnimationsForGroup } from '../animation/rigging-utils.js';
import { createMaterial, surfaceValues } from '../shared/materials.js';
import { paintUVs } from './paint-uv.js';
import { deselect } from './selection.js';
import { showToast } from './ui.js';
import { compileAnimation } from '../animation/animation.js';
import { t } from '../shared/i18n.js';
import {
  cloneGeometryParams,
  createCustomGeometry,
  createLatheGeometry,
  createLimbLoftGeometry,
  createWedgeGeometry,
  createPyramidGeometry,
  createSphereGeometry,
  createTaperedBoxGeometry,
  normalizeGeometryType,
} from './custom-geometries.js';
import { applyVertexColors, serializeVertexColors } from './vertex-colors.js';
import { readSceneSettings, restoreSceneSettings, sceneSettings } from './scene-settings.js';
import { applyFaceColors, serializeFaceColors } from './retro-effects.js';
import { cloneFaceDecalSpec } from '../texture/texture-generator.js';
import { cloneSvgImportSettings, cloneSvgSourceMetadata } from '../svg/svg-metadata.js';
import {
  PNG_MODEL_ALGORITHM_VERSION,
  PNG_MODEL_VERSION,
  clonePngModelRecipe,
  isPngModelGroup,
  normalizePngModelRecipe,
  validatePngModelSource,
} from '../png-model/png-model-metadata.js';
import { createPngModelGroup } from '../png-model/png-model.js';
import {
  createSkinnedCaptureCharacter,
  isSerializedSkinnedCapture,
  isSkinnedCaptureGroup,
  serializeSkinnedCaptureGroup,
} from '../animation/capture-skinned-character.js';
import { isValidAgentId, normalizeAgentIds, setRestoredAgentId } from '../agent/agent-object-ids.js';
import { clearHistory } from '../shared/undo.js';
import {
  MAX_PNG_CHILDREN,
  PNG_MODEL_GENERATED_ROLES,
  validatePngGeneratedChildMetadata,
  serializePngGeneratedChildMetadata,
  applyPngGeneratedChildMetadata,
} from './png-model-children.js';
import {
  cloneStructuredValue,
  getGeometryType,
  getGeometryParams,
  getMaterialType,
  serializeTextureData,
  restoreTexture,
} from './mesh-data.js';
export { validatePngGeneratedChildMetadata, applyPngGeneratedChildMetadata } from './png-model-children.js';
export { serializeGroupAsImportJSON } from './import-format.js';

const MAX_SCENE_OBJECTS = 5000;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isVector3(value, maxAbs = 10000) {
  return Array.isArray(value)
    && value.length === 3
    && value.every((entry) => isFiniteNumber(entry) && Math.abs(entry) <= maxAbs);
}

function isSerializedMaterialColor(value) {
  return typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
}

function isSupportedPngRecipeVersion(value, maximum) {
  return value === undefined
    || (Number.isInteger(value) && value >= 1 && value <= maximum);
}

function validatePngRecipeVersions(data) {
  return isSupportedPngRecipeVersion(data.pngModelVersion, PNG_MODEL_VERSION)
    && isSupportedPngRecipeVersion(data.pngModelSource?.version, PNG_MODEL_VERSION)
    && isSupportedPngRecipeVersion(
      data.pngModelAlgorithmVersion,
      PNG_MODEL_ALGORITHM_VERSION,
    )
    && isSupportedPngRecipeVersion(
      data.pngModelSettings?.algorithmVersion,
      PNG_MODEL_ALGORITHM_VERSION,
    );
}

function validateSerializedObject(data, depth = 0) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || depth > 16) return false;
  if (data.agentId !== undefined && !isValidAgentId(data.agentId)) return false;

  if (data.type === 'gltf-group') return !validateNativeGltfJSON(data.snapshot);
  if (data.type === 'character') return validateCharacterData(data);
  if (data.type === 'clay') return validateClayData(data);

  if (data.type === 'pivot') {
    const mesh = data.mesh;
    const childrenValid = Array.isArray(data.children) && data.children.every((child) => validateSerializedObject(child, depth + 1));
    const meshValid = !mesh || (
      typeof mesh.geometryType === 'string'
      && typeof mesh.materialType === 'string'
      && isVector3(mesh.position)
      && (mesh.agentId === undefined || isValidAgentId(mesh.agentId))
      && (!mesh.color || isSerializedMaterialColor(mesh.color))
      && (!mesh.texture || typeof mesh.texture === 'object')
    );
    return typeof data.name === 'string'
      && isVector3(data.position)
      && isVector3(data.rotation, Math.PI * 100)
      && isVector3(data.scale, 1000)
      && childrenValid
      && meshValid;
  }

  if (data.type === 'group') {
    const pngRecipeValid = !data.pngModelSource || (
      validatePngRecipeVersions(data)
      && validatePngModelSource(data.pngModelSource).ok
      && (!data.pngModelSettings || (typeof data.pngModelSettings === 'object' && !Array.isArray(data.pngModelSettings)))
      && (!data.pngModelDepthMap || (
        typeof data.pngModelDepthMap === 'object'
        && !Array.isArray(data.pngModelDepthMap)
        && Array.isArray(data.pngModelDepthMap.values)
        && data.pngModelDepthMap.values.length <= 96 * 96
      ))
      && validatePngGeneratedChildMetadata(data.pngModelGeneratedChildMetadata)
    );
    return typeof data.name === 'string'
      && isVector3(data.position)
      && isVector3(data.rotation, Math.PI * 100)
      && isVector3(data.scale, 1000)
      && Array.isArray(data.children)
      && data.children.every((child) => validateSerializedObject(child, depth + 1))
      && (!data.animations || Array.isArray(data.animations))
      && pngRecipeValid;
  }

  if (data.type === 'avatar-group') {
    return typeof data.name === 'string'
      && isVector3(data.position)
      && isVector3(data.rotation, Math.PI * 100)
      && isVector3(data.scale, 1000)
      && data.avatarRecipe
      && typeof data.avatarRecipe === 'object'
      && !Array.isArray(data.avatarRecipe);
  }

  if (data.type === 'skinned-capture') {
    return typeof data.name === 'string'
      && isVector3(data.position)
      && isVector3(data.rotation, Math.PI * 100)
      && isVector3(data.scale, 1000)
      && isSerializedSkinnedCapture(data)
      && (!data.animations || Array.isArray(data.animations));
  }

  if (data.type === 'mesh') {
    return typeof data.name === 'string'
      && typeof data.geometryType === 'string'
      && typeof data.materialType === 'string'
      && isVector3(data.position)
      && isVector3(data.rotation, Math.PI * 100)
      && isVector3(data.scale, 1000)
      && (!data.color || isSerializedMaterialColor(data.color))
      && (!data.texture || typeof data.texture === 'object');
  }

  return false;
}

function validateSerializedScene(data) {
  return !!data
    && typeof data === 'object'
    && !Array.isArray(data)
    && Array.isArray(data.objects)
    && data.objects.length <= MAX_SCENE_OBJECTS
    && data.objects.every((objectData) => validateSerializedObject(objectData));
}

function clearUserObjects() {
  while (state.userObjects.children.length > 0) {
    const child = state.userObjects.children[0];
    state.userObjects.remove(child);
    child.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        materials.forEach((material) => material?.dispose?.());
      }
    });
  }
}

function serializeObject(obj) {
  if (keepsItsGlb(obj)) return serializeCharacter(obj);
  if (keepsItsClay(obj)) return serializeClay(obj);
  if (obj.userData?.nativeGltf) return { type: 'gltf-group', snapshot: serializeNativeGltfGroup(obj) };
  if (obj.isGroup && isSkinnedCaptureGroup(obj)) {
    const data = serializeSkinnedCaptureGroup(obj);
    if (obj.userData?.agentId) data.agentId = obj.userData.agentId;
    return data;
  }

  // Actual avatar children are saved below; recipes remain editable metadata.

  if (obj.isGroup && isPngModelGroup(obj)) {
    const recipe = clonePngModelRecipe(obj);
    const generatedChildMetadata = serializePngGeneratedChildMetadata(obj);
    const data = {
      type: 'group',
      agentId: obj.userData?.agentId,
      name: obj.userData.name || obj.name || recipe.settings.name || 'PNG FLAT MODEL',
      position: obj.position.toArray(),
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: obj.scale.toArray(),
      children: serializePngModelExternalChildren(obj),
      pngModelRecipeOnly: true,
      pngModelVersion: PNG_MODEL_VERSION,
      pngModelAlgorithmVersion: PNG_MODEL_ALGORITHM_VERSION,
      pngModelSource: recipe.source,
      pngModelSettings: recipe.settings,
      pngModelDepthMap: recipe.depthMap,
    };
    if (generatedChildMetadata) {
      data.pngModelGeneratedChildMetadata = generatedChildMetadata;
    }
    if (obj.userData.animations && obj.userData.animations.length > 0) {
      data.animations = cloneStructuredValue(obj.userData.animations);
    }
    return data;
  }

  if (obj.isGroup && obj.userData.isPivot) {
    // PivotGroup: serialize pivot position, child mesh, and nested PivotGroup children
    const childMesh = obj.children.find((c) => c.isMesh);
    const data = {
      type: 'pivot',
      agentId: obj.userData?.agentId,
      name: obj.userData.name || 'Pivot',
      position: obj.position.toArray(),
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: obj.scale.toArray(),
      children: obj.children.filter((c) => c !== childMesh).map(serializeObject),
    };
    if (childMesh) {
      data.mesh = {
        agentId: childMesh.userData?.agentId,
        geometryType: childMesh.userData.geometryType || getGeometryType(childMesh),
        ...(childMesh.userData.isTerrain ? { terrain: true } : {}),
        geometryParams: getGeometryParams(childMesh),
        materialType: getMaterialType(childMesh),
        ...surfaceValues(childMesh.material),
        ...(childMesh?.material?.flatShading === false ? { flatShading: false } : {}),
        color: childMesh.userData.textureEnabled && childMesh.userData.colorBeforeTexture !== undefined
          ? '#' + new THREE.Color(childMesh.userData.colorBeforeTexture).getHexString()
          : (childMesh.material && childMesh.material.color ? '#' + childMesh.material.color.getHexString() : '#ffcc00'),
        position: childMesh.position.toArray(),
        rotation: [childMesh.rotation.x, childMesh.rotation.y, childMesh.rotation.z],
        scale: childMesh.scale.toArray(),
      };
      if (childMesh.material && childMesh.material.opacity < 1) {
        data.mesh.opacity = Math.round(childMesh.material.opacity * 1000) / 1000;
      }
      const texData = serializeTextureData(childMesh);
      if (texData) data.mesh.texture = texData;
      if (childMesh.userData.decalSpec) data.mesh.decal = cloneFaceDecalSpec(childMesh.userData.decalSpec);
      const vcData = serializeVertexColors(childMesh);
      if (vcData) data.mesh.vertexColors = vcData;
      const fcData = serializeFaceColors(childMesh);
      if (fcData) data.mesh.faceColors = fcData;
    }
    return data;
  }
  if (obj.isGroup) {
    const data = {
      type: 'group',
      agentId: obj.userData?.agentId,
      name: obj.userData.name || 'Group',
      position: obj.position.toArray(),
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: obj.scale.toArray(),
      children: obj.children.map(serializeObject),
    };
    if (typeof obj.userData.templateId === 'string') {
      data.templateId = obj.userData.templateId;
      if (['studio', 'workshop'].includes(obj.userData.templateEdition)) data.templateEdition = obj.userData.templateEdition;
    }
    if (obj.userData.animations && obj.userData.animations.length > 0) {
      data.animations = obj.userData.animations;
    }
    if (obj.userData.svgSource?.markup) {
      data.svgSource = cloneSvgSourceMetadata(obj.userData.svgSource);
      data.svgImportSettings = cloneSvgImportSettings(obj.userData.svgImportSettings || {});
      if (obj.userData.svgImportAnalysis) {
        data.svgImportAnalysis = cloneStructuredValue(obj.userData.svgImportAnalysis);
      }
    }
    if (obj.userData.slotSvgSources) {
      data.slotSvgSources = cloneStructuredValue(obj.userData.slotSvgSources);
    }
    // CharacterModel metadata
    if (obj.userData.archetype) {
      data.archetype = obj.userData.archetype;
      if (obj.userData.slotMap) data.slotMap = obj.userData.slotMap;
      if (obj.userData.slotColors) data.slotColors = cloneStructuredValue(obj.userData.slotColors);
      if (obj.userData.animationProfile) data.animationProfile = obj.userData.animationProfile;
      if (obj.userData.skeletonId) data.skeletonId = obj.userData.skeletonId;
      if (obj.userData.slotBindings) data.slotBindings = obj.userData.slotBindings;
      if (obj.userData.avatarRecipe) data.avatarRecipe = cloneStructuredValue(obj.userData.avatarRecipe);
      if (obj.userData.retroCharacterRecipe) data.retroCharacterRecipe = cloneStructuredValue(obj.userData.retroCharacterRecipe);
      for (const key of ['castRecipe', 'characterDesignRecipe', 'characterDesignRevision', 'characterDesignHeadJointScale']) if (obj.userData[key] !== undefined) data[key] = cloneStructuredValue(obj.userData[key]);
    }
    return data;
  }
  if (obj.isMesh) {
    const meshData = {
      type: 'mesh',
      agentId: obj.userData?.agentId,
      name: obj.userData.name || 'Mesh',
      geometryType: obj.userData.geometryType || getGeometryType(obj),
      ...(obj.userData.isTerrain ? { terrain: true } : {}),
      geometryParams: getGeometryParams(obj),
      materialType: getMaterialType(obj),
      ...surfaceValues(obj.material),
      ...(obj?.material?.flatShading === false ? { flatShading: false } : {}),
      color: obj.userData.textureEnabled && obj.userData.colorBeforeTexture !== undefined
        ? '#' + new THREE.Color(obj.userData.colorBeforeTexture).getHexString()
        : (obj.material && obj.material.color ? '#' + obj.material.color.getHexString() : '#ffcc00'),
      position: obj.position.toArray(),
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: obj.scale.toArray(),
    };
    if (obj.userData.pngModelRole) meshData.pngModelRole = obj.userData.pngModelRole;
    if (obj.material && obj.material.opacity < 1) {
      meshData.opacity = Math.round(obj.material.opacity * 1000) / 1000;
    }
    const texData = obj.userData.pngModelRole === 'surface' ? null : serializeTextureData(obj);
    if (texData) meshData.texture = texData;
    if (obj.userData.decalSpec) meshData.decal = cloneFaceDecalSpec(obj.userData.decalSpec);
    const vcData = serializeVertexColors(obj);
    if (vcData) meshData.vertexColors = vcData;
    const fcData = serializeFaceColors(obj);
    if (fcData) meshData.faceColors = fcData;
    return meshData;
  }
  return null;
}

export function serializePngModelExternalChildren(group) {
  if (!group?.isGroup) return [];
  return group.children
    .filter((child) => !PNG_MODEL_GENERATED_ROLES.has(child.userData?.pngModelRole))
    .map(serializeObject)
    .filter(Boolean);
}

export function validatePngModelExternalChildren(children) {
  return children === undefined || (
    Array.isArray(children)
    && children.length <= MAX_PNG_CHILDREN
    && children.every((child) => validateSerializedObject(child, 1))
  );
}

export async function restorePngModelExternalChildren(group, children = []) {
  if (!group?.isGroup || !validatePngModelExternalChildren(children)) {
    throw new Error('Invalid PNG model external children.');
  }
  for (const childData of children) {
    const child = await deserializeObject(childData);
    if (child) group.add(child);
  }
  return group;
}

function rebuildGeometry(geoType, params) {
  const geo=restoreBaseGeometry(geoType,params);
  return params.uvLayout==='atlas6' ? paintUVs(geo) : geo;
}

function restoreBaseGeometry(geoType, params) {
  switch (normalizeGeometryType(geoType)) {
    case 'cube': return new THREE.BoxGeometry(params.width ?? 2, params.height ?? 2, params.depth ?? 2);
    case 'sphere': return createSphereGeometry({ ...params, radius: params.radius ?? 1.5 });
    case 'cylinder': return new THREE.CylinderGeometry(params.radiusTop ?? 1, params.radiusBottom ?? 1, params.height ?? 2.5, params.radialSegments ?? 8);
    case 'cone': return new THREE.ConeGeometry(params.radius ?? 1.5, params.height ?? 3, params.radialSegments ?? 8);
    case 'plane': return new THREE.PlaneGeometry(params.width ?? 3, params.height ?? 3);
    case 'capsule': return new THREE.CapsuleGeometry(params.radius ?? 0.8, params.length ?? 2, params.capSegments ?? 4, params.radialSegments ?? 8);
    case 'torus': return new THREE.TorusGeometry(params.radius ?? 1, params.tube ?? 0.08, params.radialSegments ?? 4, params.tubularSegments ?? 8);
    case 'wedge': return createWedgeGeometry(params.width ?? 2, params.height ?? 2, params.depth ?? 2);
    case 'pyramid': return createPyramidGeometry(params.width ?? 2, params.height ?? 2);
    case 'taperedBox': return createTaperedBoxGeometry(params);
    case 'limbLoft': return createLimbLoftGeometry(params);
    case 'lathe': return createLatheGeometry(params);
    case 'custom': return createCustomGeometry(params.vertices || [], params.faces || [], params.uvs || []);
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

async function deserializeObject(data) {
  if (data.type === 'gltf-group') return deserializeNativeGltfGroup(data.snapshot);
  if (data.type === 'character') return deserializeCharacter(data);
  if (data.type === 'clay') return deserializeClay(data);
  if (data.type === 'skinned-capture') {
    const group = createSkinnedCaptureCharacter(data.sourceSkeleton, {
      name: data.name,
      templateId: data.templateId || null,
    });
    group.position.fromArray(data.position);
    group.rotation.set(...data.rotation);
    group.scale.fromArray(data.scale);
    setRestoredAgentId(group, data.agentId);

    if (data.animations && data.animations.length > 0) {
      group.userData.animations = data.animations;
      group.userData.animationClips = data.animations
        .map((animDef) => compileAnimation(animDef, group))
        .filter(Boolean);
    }
    return group;
  }

  if (data.type === 'avatar-group') {
    // Avatars start from a template, and that loads the whole catalogue.
    const { buildAvatarGroup } = await import('../avatar/avatar-builder.js');
    const group = await buildAvatarGroup(cloneStructuredValue(data.avatarRecipe || {}));
    group.userData.name = data.name;
    group.name = data.name;
    group.position.fromArray(data.position);
    group.rotation.set(...data.rotation);
    group.scale.fromArray(data.scale);
    setRestoredAgentId(group, data.agentId);
    return group;
  }

  if (data.type === 'pivot') {
    const pivotGroup = new THREE.Group();
    pivotGroup.userData.name = data.name;
    pivotGroup.userData.isPivot = true;
    pivotGroup.name = data.name;
    pivotGroup.position.fromArray(data.position);
    pivotGroup.rotation.set(...data.rotation);
    pivotGroup.scale.fromArray(data.scale);
    setRestoredAgentId(pivotGroup, data.agentId);
    // Restore child mesh
    if (data.mesh) {
      const geometry = rebuildGeometry(data.mesh.geometryType, data.mesh.geometryParams || {});
      const hasFC = data.mesh.faceColors && applyFaceColors(geometry, data.mesh.faceColors);
      const hasVC = (data.mesh.vertexColors && applyVertexColors(geometry, data.mesh.vertexColors)) || hasFC;
      const material = createMaterial(data.mesh.materialType, {
        roughness: data.mesh.roughness, metalness: data.mesh.metalness,
        flatShading: data.mesh.flatShading === false ? false : undefined,
        color: data.mesh.color,
        vertexColors: hasVC,
        opacity: data.mesh.opacity !== undefined ? data.mesh.opacity : 1,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.geometryType = normalizeGeometryType(data.mesh.geometryType) || data.mesh.geometryType;
      mesh.userData.geometryParams = cloneGeometryParams(data.mesh.geometryParams || geometry.parameters || {});
      setRestoredAgentId(mesh, data.mesh.agentId);
      if (data.mesh.terrain === true && mesh.userData.geometryType === 'custom') mesh.userData.isTerrain = true;
      if (hasVC) mesh.userData.vertexColors = data.mesh.vertexColors;
      if (hasFC) mesh.userData.faceColorArray = data.mesh.faceColors;
      mesh.position.fromArray(data.mesh.position);
      if (data.mesh.rotation) mesh.rotation.set(...data.mesh.rotation);
      if (data.mesh.scale) mesh.scale.fromArray(data.mesh.scale);
      pivotGroup.add(mesh);
      if (data.mesh.decal) {
        await restoreTexture(mesh, { decal: data.mesh.decal });
      } else if (data.mesh.texture) {
        await restoreTexture(mesh, data.mesh.texture);
      }
      restoreGameMaterial(mesh, data.mesh.gameSurface);
    }
    // Recurse for nested PivotGroup children
    if (data.children) {
      for (const childData of data.children) {
        const child = await deserializeObject(childData);
        if (child) pivotGroup.add(child);
      }
    }
    return pivotGroup;
  }
  if (data.type === 'group') {
    if (data.pngModelSource?.dataURL) {
      const recipe = normalizePngModelRecipe({
        version: data.pngModelVersion,
        algorithmVersion: data.pngModelAlgorithmVersion,
        source: data.pngModelSource,
        settings: data.pngModelSettings,
        analysis: data.pngModelAnalysis,
        depthMap: data.pngModelDepthMap,
      });
      const group = await createPngModelGroup(
        recipe.source,
        { ...recipe.settings, name: data.name },
        recipe.depthMap,
      );
      group.userData.name = data.name;
      group.name = data.name;
      group.position.fromArray(data.position);
      group.rotation.set(...data.rotation);
      group.scale.fromArray(data.scale);
      setRestoredAgentId(group, data.agentId);
      if (recipe.migrations.length) {
        group.userData.pngModelMigrations = recipe.migrations;
      }
      applyPngGeneratedChildMetadata(group, data.pngModelGeneratedChildMetadata);
      await restorePngModelExternalChildren(group, data.children);
      if (data.animations && data.animations.length > 0) {
        group.userData.animations = cloneStructuredValue(data.animations);
        group.userData.animationClips = data.animations
          .map((animDef) => compileAnimation(animDef, group))
          .filter(Boolean);
      }
      return group;
    }

    const group = new THREE.Group();
    group.userData.name = data.name;
    group.name = data.name;
    group.position.fromArray(data.position);
    group.rotation.set(...data.rotation);
    group.scale.fromArray(data.scale);
    setRestoredAgentId(group, data.agentId);
    if (typeof data.templateId === 'string') {
      group.userData.templateId = data.templateId;
      if (['studio', 'workshop'].includes(data.templateEdition)) group.userData.templateEdition = data.templateEdition;
    }
    for (const childData of data.children) {
      const child = await deserializeObject(childData);
      if (child) group.add(child);
    }
    // Restore animations
    if (data.animations && data.animations.length > 0) {
      group.userData.animations = data.animations;
      group.userData.animationClips = data.animations
        .map((animDef) => compileAnimation(animDef, group))
        .filter(Boolean);
    }
    if (data.svgSource?.markup) {
      group.userData.svgSource = cloneSvgSourceMetadata(data.svgSource);
      group.userData.svgImportSettings = cloneSvgImportSettings(data.svgImportSettings || {});
      if (data.svgImportAnalysis) {
        group.userData.svgImportAnalysis = cloneStructuredValue(data.svgImportAnalysis);
      }
    }
    if (data.slotSvgSources) {
      group.userData.slotSvgSources = cloneStructuredValue(data.slotSvgSources);
    }
    // Restore CharacterModel metadata
    if (data.archetype) {
      group.userData.archetype = data.archetype;
      if (data.slotMap) group.userData.slotMap = data.slotMap;
      if (data.slotColors) group.userData.slotColors = cloneStructuredValue(data.slotColors);
      if (data.animationProfile) group.userData.animationProfile = data.animationProfile;
      if (data.skeletonId) group.userData.skeletonId = data.skeletonId;
      if (data.slotBindings) group.userData.slotBindings = data.slotBindings;
      if (data.avatarRecipe) group.userData.avatarRecipe = cloneStructuredValue(data.avatarRecipe);
      if (data.retroCharacterRecipe) group.userData.retroCharacterRecipe = cloneStructuredValue(data.retroCharacterRecipe);
      for (const key of ['castRecipe', 'characterDesignRecipe', 'characterDesignRevision', 'characterDesignHeadJointScale']) if (data[key] !== undefined) group.userData[key] = cloneStructuredValue(data[key]);
      if (!group.userData.animationClips?.length && (data.skeletonId || data.animationProfile)) rebuildRigAnimationsForGroup(group, { skeletonId: data.skeletonId, animationProfile: data.animationProfile });
    }
    return group;
  }
  if (data.type === 'mesh') {
    const geometry = rebuildGeometry(data.geometryType, data.geometryParams || {});
    const hasFC = data.faceColors && applyFaceColors(geometry, data.faceColors);
    const hasVC = (data.vertexColors && applyVertexColors(geometry, data.vertexColors)) || hasFC;
    const material = createMaterial(data.materialType, {
      roughness: data.roughness, metalness: data.metalness,
      flatShading: data.flatShading === false ? false : undefined,
      color: data.color,
      vertexColors: hasVC,
      opacity: data.opacity !== undefined ? data.opacity : 1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.name = data.name;
    mesh.name = data.name;
    mesh.userData.geometryType = normalizeGeometryType(data.geometryType) || data.geometryType;
    if (data.terrain === true && mesh.userData.geometryType === 'custom') mesh.userData.isTerrain = true;
    mesh.userData.geometryParams = cloneGeometryParams(data.geometryParams || geometry.parameters || {});
    if (data.pngModelRole) mesh.userData.pngModelRole = data.pngModelRole;
    setRestoredAgentId(mesh, data.agentId);
    if (hasVC) mesh.userData.vertexColors = data.vertexColors;
    if (hasFC) mesh.userData.faceColorArray = data.faceColors;
    mesh.position.fromArray(data.position);
    mesh.rotation.set(...data.rotation);
    mesh.scale.fromArray(data.scale);
    if (data.decal) {
      await restoreTexture(mesh, { decal: data.decal });
    } else if (data.texture) {
      await restoreTexture(mesh, data.texture);
    }
    restoreGameMaterial(mesh, data.gameSurface);
    return mesh;
  }
  return null;
}

function countAvatarHeadMigrations(objects = []) {
  let count = 0;
  objects.forEach((object) => {
    object?.traverse?.((node) => {
      const migrations = Array.isArray(node.userData?.avatarRecipeMigrations)
        ? node.userData.avatarRecipeMigrations
        : [];
      count += migrations.filter((entry) => entry?.type === 'headMold').length;
    });
  });
  return count;
}

export function showSceneLoadedToast(result = {}) {
  if (result.avatarHeadMigrationCount > 0) {
    showToast(t('avatarHeadMigratedToast'));
    return;
  }
  showToast(t('sceneLoaded'));
}

export function serializeScene() {
  normalizeAgentIds(state.userObjects);
  const objects = [];
  state.userObjects.children.forEach((child) => {
    const data = serializeObject(child);
    if (data) objects.push(data);
  });
  return { version: 2, objects: shareClay(objects), ...sceneSettings() };
}

export async function deserializeScene(json) {
  deselect();
  if (!validateSerializedScene(json)) {
    throw new Error(t('sceneInvalidData'));
  }

  const settings = readSceneSettings(json);
  const rebuiltObjects = (await Promise.all(withOwnClay(json.objects).map((data) => deserializeObject(data)))).filter(Boolean);
  const avatarHeadMigrationCount = countAvatarHeadMigrations(rebuiltObjects);
  clearUserObjects();
  rebuiltObjects.forEach((obj) => state.userObjects.add(obj));
  restoreSceneSettings(settings);
  normalizeAgentIds(state.userObjects);
  return { avatarHeadMigrationCount };
}

/** The scene as text, checked: never keep one that could not be opened again. */
export function sceneText() {
  const data = serializeScene();
  if (!validateSerializedScene(data)) throw new Error(t('sceneInvalidData'));
  return JSON.stringify(data);
}

export async function openSceneText(raw) {
  const result = await deserializeScene(JSON.parse(raw));
  clearHistory(); // Older actions point at objects of the replaced scene.
  return result;
}

export function exportSceneJSON() {
  const data = serializeScene();
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lowpoly64-scene.json';
  link.click();
  URL.revokeObjectURL(url);
}

// `mayReplace` runs once the file is known to be good, before touching the scene.
export async function importSceneJSON(file, mayReplace = async () => true) {
  try {
    if (!file) throw new Error(t('jsonFileReadError'));
    const raw = await file.text().catch(() => { throw new Error(t('jsonFileReadError')); });
    if (!validateSerializedScene(JSON.parse(raw))) throw new Error(t('sceneInvalidData'));
    if (!await mayReplace()) return { success: false, cancelled: true };
    showSceneLoadedToast(await openSceneText(raw));
    return { success: true };
  } catch (error) {
    const message = error?.message || t('sceneInvalidData');
    showToast(t('sceneImportError') + message);
    return { success: false, error: message };
  }
}

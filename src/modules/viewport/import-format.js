// Writes an object in the short format of the importer: a name, its pieces and
// its animations. The full scene format is in persistence.js.
import { serializeNativeGltfGroup } from './native-gltf.js';
import { normalizeGeometryType, serializeGeometryDefinition } from './custom-geometries.js';
import { serializeVertexColors } from './vertex-colors.js';
import { serializeFaceColors } from './retro-effects.js';
import { cloneFaceDecalSpec } from '../texture/texture-generator.js';
import { piecesToCharacterModel } from './character-model.js';
import { cloneSvgImportSettings, cloneSvgSourceMetadata, isSvgDerivedGroup } from '../svg/svg-metadata.js';
import { PNG_MODEL_ALGORITHM_VERSION, PNG_MODEL_VERSION, clonePngModelRecipe, isPngModelGroup } from '../png-model/png-model-metadata.js';
import { cloneStructuredValue, getGeometryType, getGeometryParams, getMaterialType, serializeTextureData } from './mesh-data.js';
import { serializePngGeneratedChildMetadata } from './png-model-children.js';
import { serializePngModelExternalChildren } from './persistence.js';

// Serialize a group (or mesh) as the import-compatible JSON format:
// { name, pieces: [...], animations: [...] }
export function serializeGroupAsImportJSON(obj, { format = 'legacy' } = {}) {
  if (!obj) return null;
  if (obj.userData?.nativeGltf) return serializeNativeGltfGroup(obj);

  // CharacterModel format if requested and metadata present
  if (format === 'character-model' && obj.isGroup && obj.userData.archetype) {
    return serializeAsCharacterModel(obj);
  }

  // Single mesh — wrap it
  if (obj.isMesh) {
    return {
      name: obj.userData.name || 'OBJECT',
      pieces: [serializeMeshAsPiece(obj)],
    };
  }

  if (!obj.isGroup) return null;
  if (isPngModelGroup(obj)) {
    const recipe = clonePngModelRecipe(obj);
    const generatedChildMetadata = serializePngGeneratedChildMetadata(obj);
    const data = {
      format: 'retrovisor-png-model',
      version: PNG_MODEL_VERSION,
      algorithmVersion: PNG_MODEL_ALGORITHM_VERSION,
      name: obj.userData.name || 'PNG FLAT MODEL',
      pngModelSource: recipe.source,
      pngModelSettings: {
        ...recipe.settings,
        name: obj.userData.name || recipe.settings.name || 'PNG FLAT MODEL',
      },
      pngModelDepthMap: recipe.depthMap,
      children: serializePngModelExternalChildren(obj),
      transform: {
        position: roundArray(obj.position.toArray()),
        rotation: roundArray([obj.rotation.x, obj.rotation.y, obj.rotation.z]),
        scale: roundArray(obj.scale.toArray()),
      },
    };
    if (Array.isArray(obj.userData.animations) && obj.userData.animations.length > 0) {
      data.animations = cloneStructuredValue(obj.userData.animations);
    }
    if (generatedChildMetadata) {
      data.pngModelGeneratedChildMetadata = generatedChildMetadata;
    }
    return data;
  }
  if (isSvgDerivedGroup(obj)) {
    const data = {
      name: obj.userData.name || 'SVG MODEL',
      svgSource: cloneSvgSourceMetadata(obj.userData.svgSource),
      svgImportSettings: cloneSvgImportSettings({
        ...(obj.userData.svgImportSettings || {}),
        name: obj.userData.name || obj.userData.svgImportSettings?.name || 'SVG MODEL',
      }),
    };

    if (obj.userData.svgImportAnalysis) {
      data.svgImportAnalysis = cloneStructuredValue(obj.userData.svgImportAnalysis);
    }
    if (obj.userData.animations && obj.userData.animations.length > 0) {
      data.animations = cloneStructuredValue(obj.userData.animations);
    }

    return data;
  }

  const data = { name: obj.userData.name || 'GROUP' };
  data.transform = { position: obj.position.toArray(), rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z], scale: obj.scale.toArray() };
  data.pieces = [];

  // Collect pieces from children, handling PivotGroups recursively
  function collectPieces(parent, parentName) {
    for (const child of parent.children) {
      if (child.isGroup && child.userData.isPivot) {
        data.pieces.push(serializePivotAsPiece(child, parentName, obj));
        // Recurse into nested PivotGroups
        collectPieces(child, child.userData.name);
      } else if (child.isGroup) {
        // Manual groups are represented as label pivots so every descendant
        // remains import-compatible and inherits the authored transform.
        const groupName = child.userData?.name || child.name || 'GROUP';
        data.pieces.push(serializeManualGroupAsPiece(child, parentName, obj));
        collectPieces(child, groupName);
      } else if (child.isMesh) {
        // A pivot's primary mesh is already represented by its piece. Keep
        // manually attached secondary meshes as separate, parented pieces.
        if (parent.userData.isPivot && child === parent.children.find((node) => node.isMesh)) continue;
        const piece = serializeMeshAsPiece(child);
        if (parentName) {
          piece.parent = parentName;
          const origin = getAbsPivotPos(parent, obj);
          piece.position = roundArray(child.position.clone().add(origin).toArray());
        }
        data.pieces.push(piece);
      }
    }
  }

  collectPieces(obj, null);

  // Animations (raw definitions, already in import-ready format)
  if (obj.userData.animations && obj.userData.animations.length > 0) {
    data.animations = obj.userData.animations;
  }

  if (obj.userData.archetype) {
    data.archetype = obj.userData.archetype;
    if (obj.userData.slotMap) {
      data.slotMap = cloneStructuredValue(obj.userData.slotMap);
    }
    if (obj.userData.slotColors) {
      data.slotColors = cloneStructuredValue(obj.userData.slotColors);
    }
    if (obj.userData.slotSvgSources) {
      data.slotSvgSources = cloneStructuredValue(obj.userData.slotSvgSources);
    }
    if (obj.userData.animationProfile) {
      data.animationProfile = obj.userData.animationProfile;
    }
    if (obj.userData.skeletonId) {
      data.skeletonId = obj.userData.skeletonId;
    }
    if (obj.userData.slotBindings) {
      data.slotBindings = cloneStructuredValue(obj.userData.slotBindings);
    }
    if (obj.userData.avatarRecipe) {
      data.avatarRecipe = cloneStructuredValue(obj.userData.avatarRecipe);
    }
    if (obj.userData.retroCharacterRecipe) data.retroCharacterRecipe = cloneStructuredValue(obj.userData.retroCharacterRecipe);
    for (const key of ['castRecipe', 'characterDesignRecipe', 'characterDesignRevision', 'characterDesignHeadJointScale']) if (obj.userData[key] !== undefined) data[key] = cloneStructuredValue(obj.userData[key]);
  }

  const attachments = collectSvgAttachments(obj);
  if (attachments.length > 0) {
    data.attachments = attachments;
  }

  return data;
}

function serializeAsCharacterModel(obj) {
  // First get the legacy pieces
  const legacyData = serializeGroupAsImportJSON(obj, { format: 'legacy' });
  if (!legacyData) return null;

  return piecesToCharacterModel(legacyData.pieces, {
    name: legacyData.name,
    archetype: obj.userData.archetype,
    slotMap: obj.userData.slotMap,
    animationProfile: obj.userData.animationProfile,
    skeletonId: obj.userData.skeletonId,
    slotBindings: obj.userData.slotBindings,
    avatarRecipe: obj.userData.avatarRecipe,
    retroCharacterRecipe: obj.userData.retroCharacterRecipe,
    castRecipe: obj.userData.castRecipe,
    characterDesignRecipe: obj.userData.characterDesignRecipe,
    characterDesignRevision: obj.userData.characterDesignRevision,
    characterDesignHeadJointScale: obj.userData.characterDesignHeadJointScale,
    animations: legacyData.animations,
    transform: legacyData.transform,
  });
}

// Accumulate position up through PivotGroup ancestors to get root-group-space position
function getAbsPivotPos(pivotGroup, rootGroup = null) {
  const pos = pivotGroup.position.clone();
  let parent = pivotGroup.parent;
  while (parent && parent !== rootGroup) {
    pos.add(parent.position);
    parent = parent.parent;
  }
  return pos;
}

function serializeManualGroupAsPiece(group, parentName, rootGroup) {
  const absPosition = getAbsPivotPos(group, rootGroup);
  const piece = {
    name: group.userData?.name || group.name || 'GROUP',
    geometry: serializeGeometryDefinition('label', {}),
    materialType: 'Basic',
    color: '#ffcc00',
    position: roundArray(absPosition.toArray()),
    pivot: roundArray(absPosition.toArray()),
  };
  if (parentName) piece.parent = parentName;

  const rotation = group.rotation.toArray().slice(0, 3);
  if (rotation.some((value) => Math.abs(value) > 0.001)) piece.rotation = roundArray(rotation);
  const scale = group.scale.toArray();
  if (scale.some((value) => Math.abs(value - 1) > 0.001)) piece.scale = roundArray(scale);
  return piece;
}

function serializePivotAsPiece(pivotGroup, parentName, rootGroup) {
  const childMesh = pivotGroup.children.find((c) => c.isMesh);
  const geometryType = childMesh
    ? normalizeGeometryType(childMesh.userData.geometryType || getGeometryType(childMesh))
    : 'label';
  // Convert local position to absolute root-group-space
  const absPivot = getAbsPivotPos(pivotGroup, rootGroup);
  const pivotPos = absPivot.toArray();
  const meshOffset = childMesh ? childMesh.position.toArray() : [0, 0, 0];
  const geometryParams = childMesh ? cleanGeometryParams(geometryType, getGeometryParams(childMesh)) : {};

  const piece = {
    name: pivotGroup.userData.name || 'PIECE',
    geometry: serializeGeometryDefinition(geometryType, geometryParams),
    materialType: childMesh ? getMaterialType(childMesh) : 'Basic',
    ...(childMesh?.material?.flatShading === false ? { flatShading: false } : {}),
    color: childMesh && childMesh.material && childMesh.material.color
      ? '#' + childMesh.material.color.getHexString() : '#ffcc00',
    // Visual position = absolute pivot + mesh offset
    position: roundArray([pivotPos[0] + meshOffset[0], pivotPos[1] + meshOffset[1], pivotPos[2] + meshOffset[2]]),
    pivot: roundArray(pivotPos),
  };

  if (parentName) {
    piece.parent = parentName;
  }

  const rot = pivotGroup.rotation.toArray().slice(0, 3);
  if (rot.some((v) => Math.abs(v) > 0.001)) {
    piece.rotation = roundArray(rot);
  }

  const sc = pivotGroup.scale.toArray();
  if (sc.some((v) => Math.abs(v - 1) > 0.001)) {
    piece.scale = roundArray(sc);
  }

  if (childMesh) {
    if (childMesh.material && childMesh.material.opacity < 1) {
      piece.opacity = Math.round(childMesh.material.opacity * 1000) / 1000;
    }
    const texData = serializeTextureData(childMesh);
    if (texData) piece.texture = texData;
    if (childMesh.userData.decalSpec) piece.decal = cloneFaceDecalSpec(childMesh.userData.decalSpec);
    const vcData = serializeVertexColors(childMesh);
    if (vcData) piece.vertexColors = vcData;
    const fcData = serializeFaceColors(childMesh);
    if (fcData) piece.faceColors = fcData;
  }

  return piece;
}

function serializeMeshAsPiece(mesh) {
  const geometryType = normalizeGeometryType(mesh.userData.geometryType || getGeometryType(mesh));
  const geometryParams = cleanGeometryParams(geometryType, getGeometryParams(mesh));
  const piece = {
    name: mesh.userData.name || 'PIECE',
    geometry: serializeGeometryDefinition(geometryType, geometryParams),
    color: mesh.material && mesh.material.color ? '#' + mesh.material.color.getHexString() : '#ffcc00',
    materialType: getMaterialType(mesh),
    ...(mesh?.material?.flatShading === false ? { flatShading: false } : {}),
    position: roundArray(mesh.position.toArray()),
  };

  // Only include rotation/scale if non-default
  const rot = mesh.rotation.toArray().slice(0, 3);
  if (rot.some((v) => Math.abs(v) > 0.001)) {
    piece.rotation = roundArray(rot);
  }

  const sc = mesh.scale.toArray();
  if (sc.some((v) => Math.abs(v - 1) > 0.001)) {
    piece.scale = roundArray(sc);
  }

  if (mesh.material && mesh.material.opacity < 1) {
    piece.opacity = Math.round(mesh.material.opacity * 1000) / 1000;
  }
  const texData = serializeTextureData(mesh);
  if (texData) piece.texture = texData;
  if (mesh.userData.decalSpec) piece.decal = cloneFaceDecalSpec(mesh.userData.decalSpec);
  const vcData = serializeVertexColors(mesh);
  if (vcData) piece.vertexColors = vcData;
  const fcData = serializeFaceColors(mesh);
  if (fcData) piece.faceColors = fcData;

  return piece;
}

function roundArray(arr) {
  return arr.map((v) => Math.round(v * 1000) / 1000);
}

function collectSvgAttachments(rootGroup) {
  const attachments = [];
  if (!rootGroup?.isGroup) return attachments;

  rootGroup.traverse((node) => {
    if (node === rootGroup || !node.isGroup || !isSvgDerivedGroup(node)) return;
    attachments.push({
      type: 'svg',
      attachTo: node.parent ? (node.parent.userData?.name || node.parent.name || '') : '',
      object: serializeGroupAsImportJSON(node),
      transform: {
        position: roundArray(node.position.toArray()),
        rotation: roundArray([node.rotation.x, node.rotation.y, node.rotation.z]),
        scale: roundArray(node.scale.toArray()),
      },
    });
  });

  return attachments.filter((entry) => entry.object?.svgSource?.markup);
}

function cleanGeometryParams(type, params) {
  const allowedKeysByType = {
    cube: ['width', 'height', 'depth'],
    sphere: ['radius', 'radiusY', 'radiusZ', 'widthSegments', 'heightSegments'],
    cylinder: ['radiusTop', 'radiusBottom', 'height', 'radialSegments'],
    cone: ['radius', 'height', 'radialSegments'],
    plane: ['width', 'height'],
    capsule: ['radius', 'length', 'capSegments', 'radialSegments'],
    torus: ['radius', 'tube', 'radialSegments', 'tubularSegments'],
    wedge: ['width', 'height', 'depth'],
    pyramid: ['width', 'height'],
    taperedBox: ['widthBottom', 'depthBottom', 'widthTop', 'depthTop', 'height', 'offsetTopX', 'offsetTopZ'],
    limbLoft: ['sides', 'sections', 'capTop', 'capBottom'],
    lathe: ['points', 'segments', 'capTop', 'capBottom'],
    label: [],
    custom: ['vertices', 'faces'],
  };

  const allowedKeys = allowedKeysByType[type] || [];
  const clean = {};
  for (const key of allowedKeys) {
    const value = params[key];
    if (value !== undefined && value !== null) {
      clean[key] = cloneStructuredValue(value);
    }
  }
  return clean;
}

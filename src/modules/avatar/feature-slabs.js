// Places the eyes, brows, mouth and extras of a recipe on its head.
import { DEFAULT_GENERATED_HEAD_ID } from '../../data/avatar/generated-heads.js';
import { AVATAR_HEAD_MESH_MAP } from '../../data/avatar/catalog/head-meshes.js';
import { getAvatarSpriteShape } from '../../data/avatar/sprite-shapes.js';
import { normalizeHex, isTransparentFullFaceSprite, buildPaletteTokens } from './avatar-palette.js';
import {
  DEFAULT_FEATURE_SLAB_DEPTH_PRESET_ID,
  FEATURE_SLAB_DEPTH_PRESETS,
  resolveFeatureSlabDepthPreset,
  resolveLayerSpanFromSidePadding,
  sampleMeshMaxDepth,
  sampleMeshSurfaceDepth,
  resolveFeatureSlabDepth,
  buildInflatedSpritePlaneGeometry,
  buildInflatedSpriteContourGeometry,
  buildSpriteContourEdgeWallGeometry,
  measureContourSurfaceDepthRange,
  resolveInflatedFeaturePlaneSettings,
  buildFeatureSlabGeometry,
} from './feature-slab-geometry.js';

// Skull-relative feature sizing: facial features scale with the interocular
// distance of the mounted skull so broad generated heads don't inherit the
// default head's smaller eyes and nose.
const FEATURE_SIZE_REFERENCE_HEAD_MESH_ID = DEFAULT_GENERATED_HEAD_ID;

function interocularDistance(landmarks) {
  const eyeL = landmarks?.eyeL;
  const eyeR = landmarks?.eyeR;
  if (!Array.isArray(eyeL) || !Array.isArray(eyeR)) return 0;
  return Math.hypot(
    (eyeR[0] || 0) - (eyeL[0] || 0),
    (eyeR[1] || 0) - (eyeL[1] || 0),
    (eyeR[2] || 0) - (eyeL[2] || 0),
  );
}

export function resolveFeatureRelativeSizeFactor(headGeometryEntry, resolved) {
  const current = interocularDistance(headGeometryEntry?.landmarks);
  const reference = interocularDistance(
    AVATAR_HEAD_MESH_MAP[FEATURE_SIZE_REFERENCE_HEAD_MESH_ID]?.landmarks,
  );
  const relative = (current > 0 && reference > 0) ? current / reference : 1;
  const moldMultiplier = Number.isFinite(resolved?.headMold?.featureSizeMultiplier)
    ? resolved.headMold.featureSizeMultiplier
    : 1;
  return relative * moldMultiplier;
}

export function scaleVector3(vector, factor = 1) {
  if (!vector || typeof vector !== 'object') return vector || null;
  const scale = Number.isFinite(factor) ? factor : 1;
  return {
    x: (Number.isFinite(vector.x) ? vector.x : 1) * scale,
    y: (Number.isFinite(vector.y) ? vector.y : 1) * scale,
    z: (Number.isFinite(vector.z) ? vector.z : 1) * scale,
  };
}

export function buildFeaturePlacements(resolved) {
  const features = resolved?.features;
  if (!features || typeof features !== 'object') return null;
  const placements = {};
  Object.entries(features).forEach(([key, feature]) => {
    if (feature?.placement && typeof feature.placement === 'object') {
      placements[key] = { ...feature.placement };
    }
  });
  return Object.keys(placements).length > 0 ? placements : null;
}

function distance3(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  return Math.hypot(
    (b[0] || 0) - (a[0] || 0),
    (b[1] || 0) - (a[1] || 0),
    (b[2] || 0) - (a[2] || 0),
  );
}

function placementScale(preset, feature) {
  const base = Number.isFinite(preset?.placementDefaults?.size) ? preset.placementDefaults.size : 1;
  const user = Number.isFinite(feature?.placement?.size) ? feature.placement.size : 1;
  return Math.min(Math.max(base * user, 0.35), 1.8);
}

function placementOffset(feature, interocular) {
  const placement = feature?.placement || {};
  return {
    x: (Number.isFinite(placement.offsetX) ? placement.offsetX : 0) / 48 * interocular * 0.5,
    y: -(Number.isFinite(placement.offsetY) ? placement.offsetY : 0) / 48 * interocular * 0.5,
  };
}

function resolveAccessoryCoveredEyeSides(resolved) {
  const accessoryIds = new Set((resolved?.accessories || []).map((entry) => entry?.id).filter(Boolean));
  return accessoryIds.has('psx_eyepatch_01') ? new Set(['L']) : new Set();
}

function resolveFeatureSurfaceZ(vertices, centerX, centerY, width, height, fallbackZ) {
  const sampled = sampleMeshMaxDepth(
    vertices,
    centerX - (width * 0.5),
    centerX + (width * 0.5),
    centerY - (height * 0.5),
    centerY + (height * 0.5),
    Number.NaN,
  );
  return Number.isNaN(sampled) ? fallbackZ : Math.max(sampled, fallbackZ);
}

function makeFeatureSlabPart({
  id,
  kind,
  side = null,
  sprite,
  tint,
  color,
  backgroundColor,
  center,
  width,
  height,
  depth,
  headDepth,
  depthSource,
  surfaceZ,
  resolution,
  slabPreset,
  shape = 'oval',
  protrusionRatio = null,
  surfaceDepthAt = null,
}) {
  const resolvedPreset = slabPreset || FEATURE_SLAB_DEPTH_PRESETS[DEFAULT_FEATURE_SLAB_DEPTH_PRESET_ID];
  const spriteShape = getAvatarSpriteShape(sprite);
  const usesContourGeometry = shape !== 'fullface' && spriteShape?.mode === 'contour';
  const layerSpan = usesContourGeometry
    ? 1
    : resolveLayerSpanFromSidePadding(resolvedPreset.sidePadding);
  const usesTransparentBackground = backgroundColor === 'transparent' || usesContourGeometry;
  const resolvedProtrusionRatio = Number.isFinite(protrusionRatio)
    ? protrusionRatio
    : resolvedPreset.frontProtrusionRatio;
  const resolvedEmbeddedRatio = 1 - resolvedProtrusionRatio;
  const frontZ = surfaceZ + (depth * resolvedProtrusionRatio);
  const fillColor = usesTransparentBackground
    ? 'transparent'
    : normalizeHex(
      (usesContourGeometry ? spriteShape.edgeColor : backgroundColor) || color || resolvedPreset.materialSkinFallback,
      resolvedPreset.materialSkinFallback,
    );
  const meshColor = usesContourGeometry
    ? normalizeHex(spriteShape.edgeColor, resolvedPreset.materialSkinFallback)
    : usesTransparentBackground
      ? normalizeHex(color, resolvedPreset.materialSkinFallback)
    : color;
  const layer = {
    kind,
    sprite,
    tint,
    x: 0.5,
    y: 0.5,
    w: layerSpan,
    h: layerSpan,
  };
  if (side) layer.side = side;
  if (usesContourGeometry && Array.isArray(spriteShape.bounds)) {
    layer.sourceBounds = spriteShape.bounds;
  }

  const featureSlab = {
    kind,
    side,
    presetId: resolvedPreset.id,
    surfaceZ,
    frontZ,
    width,
    height,
    depth,
    headDepth,
    headDepthRatio: resolvedPreset.headDepthRatio,
    depthFactor: resolvedPreset.depthFactor,
    embeddedRatio: resolvedEmbeddedRatio,
    depthSource,
    protrusionRatio: resolvedProtrusionRatio,
    sidePadding: resolvedPreset.sidePadding,
    shape,
    geometryMode: usesContourGeometry ? 'spriteContour' : shape,
    edgeColor: usesContourGeometry ? spriteShape.edgeColor : null,
    sourceBounds: usesContourGeometry ? spriteShape.bounds : null,
    backgroundColor: fillColor,
    transparentBackground: usesTransparentBackground,
  };
  const decal = {
    resolution,
    background: fillColor,
    flipY: false,
    layers: [layer],
  };

  if (usesContourGeometry) {
    const inflatedSettings = resolveInflatedFeaturePlaneSettings(kind, depth);
    const followsHeadSurface = typeof surfaceDepthAt === 'function';
    const centerSurfaceZ = followsHeadSurface ? surfaceDepthAt(center.x, center.y) : surfaceZ;
    const edgeZ = centerSurfaceZ + inflatedSettings.edgeOffset;
    const inflatedFrontZ = edgeZ + inflatedSettings.bumpDepth;
    const embeddedBackZ = (followsHeadSurface ? centerSurfaceZ : surfaceZ)
      - Math.max(depth * 0.16, 0.008);
    const shouldUseContourInflation = Array.isArray(spriteShape.contour);
    const surfaceDepthRange = followsHeadSurface
      ? measureContourSurfaceDepthRange(
        center.x,
        center.y,
        width,
        height,
        spriteShape.contour,
        surfaceDepthAt,
      )
      : 0;
    const embeddedDepth = edgeZ - embeddedBackZ;
    const contourOptions = {
      contour: spriteShape.contour,
      embeddedDepth,
      edgeOffset: inflatedSettings.edgeOffset,
      surfaceDepthAt: followsHeadSurface ? surfaceDepthAt : null,
    };
    const edgeWallId = shouldUseContourInflation ? `${id}_EDGE` : null;
    const edgeWallColor = shouldUseContourInflation
      ? normalizeHex(spriteShape.edgeColor, resolvedPreset.materialSkinFallback)
      : null;
    const slabPart = {
      id,
      role: 'FACE_FEATURE_SLAB',
      color: '#ffffff',
      scaleWithHead: true,
      customGeometry: shouldUseContourInflation
        ? buildInflatedSpriteContourGeometry(center.x, center.y, edgeZ, width, height, inflatedSettings.bumpDepth, {
          ...contourOptions,
          includeEmbeddedWall: false,
        })
        : buildInflatedSpritePlaneGeometry(center.x, center.y, edgeZ, width, height, inflatedSettings.bumpDepth, {
          columns: inflatedSettings.columns,
          rows: inflatedSettings.rows,
        }),
      decal,
      featureSlab: {
        ...featureSlab,
        frontZ: inflatedFrontZ,
        geometryMode: shouldUseContourInflation
          ? (followsHeadSurface ? 'spriteContourInflatedSurface' : 'spriteContourInflatedPlane')
          : 'spriteInflatedPlane',
        followsHeadSurface,
        centerSurfaceZ,
        surfaceDepthRange,
        inflatedEdgeZ: edgeZ,
        inflatedCenterZ: inflatedFrontZ,
        embeddedBackZ: shouldUseContourInflation ? embeddedBackZ : null,
        edgeWallId,
        edgeWallColor,
        volumeId: null,
      },
    };
    if (!shouldUseContourInflation) return slabPart;
    return [
      slabPart,
      {
        id: edgeWallId,
        role: 'FACE_FEATURE_EDGE',
        color: edgeWallColor,
        scaleWithHead: true,
        customGeometry: buildSpriteContourEdgeWallGeometry(
          center.x,
          center.y,
          edgeZ,
          width,
          height,
          contourOptions,
        ),
      },
    ];
  }

  const slabGeometry = buildFeatureSlabGeometry(shape, center, frontZ, width, height, depth);
  return {
    id,
    role: 'FACE_FEATURE_SLAB',
    color: meshColor,
    scaleWithHead: true,
    customGeometry: slabGeometry,
    decal,
    featureSlab,
  };
}

function appendFeatureSlabPart(parts, spec) {
  const built = makeFeatureSlabPart(spec);
  if (Array.isArray(built)) {
    parts.push(...built);
    return;
  }
  parts.push(built);
}

function resolveFeatureSlabMaterial(kind, colors, slabPreset, sprite = '') {
  const isImage2Sprite = typeof sprite === 'string' && sprite.includes('_image2_');
  if (kind === 'eye') {
    return {
      color: '#ffffff',
      backgroundColor: '#ffffff',
      tint: { iris: colors.iris },
      protrusionRatio: isImage2Sprite ? Math.min(Math.max(slabPreset.frontProtrusionRatio, 0.22), 0.28) : slabPreset.frontProtrusionRatio,
    };
  }
  if (kind === 'brow') {
    const brow = normalizeHex(colors.hairDark, '#3b2418');
    return {
      color: brow,
      backgroundColor: brow,
      tint: { brow },
      protrusionRatio: isImage2Sprite ? Math.min(Math.max(slabPreset.frontProtrusionRatio, 0.24), 0.3) : slabPreset.frontProtrusionRatio,
    };
  }
  if (kind === 'mouth') {
    const lip = normalizeHex(colors.lip, '#8c3f34');
    return {
      color: lip,
      backgroundColor: lip,
      tint: { lip },
      protrusionRatio: isImage2Sprite ? Math.min(Math.max(slabPreset.frontProtrusionRatio, 0.2), 0.26) : slabPreset.frontProtrusionRatio,
    };
  }
  if (kind === 'fullface') {
    const skin = normalizeHex(colors.skin, slabPreset.materialSkinFallback);
    const transparentFace = isTransparentFullFaceSprite(sprite);
    return {
      color: skin,
      backgroundColor: transparentFace ? 'transparent' : skin,
      tint: { iris: colors.iris },
      protrusionRatio: transparentFace ? 0.018 : 0.035,
      depthMultiplier: transparentFace ? 0.78 : 0.92,
      sizeMultiplier: transparentFace ? 0.82 : 1,
      transparentFace,
    };
  }
  const skin = normalizeHex(colors.skin, slabPreset.materialSkinFallback);
  return {
    color: skin,
    backgroundColor: skin,
    tint: {},
    protrusionRatio: slabPreset.frontProtrusionRatio,
  };
}

export function buildFeatureSlabParts(resolved, headGeometryEntry) {
  const landmarks = headGeometryEntry?.landmarks;
  if (!landmarks?.eyeL || !landmarks?.eyeR || !landmarks?.mouth) return [];

  const colors = buildPaletteTokens(resolved.palette);
  const eyeL = landmarks.eyeL;
  const eyeR = landmarks.eyeR;
  const mouth = landmarks.mouth;
  const interocular = Math.max(distance3(eyeL, eyeR), 0.12);
  const slabPreset = resolveFeatureSlabDepthPreset(resolved, headGeometryEntry);
  const meshVertices = headGeometryEntry?.customGeometry?.vertices || null;
  const meshFaces = headGeometryEntry?.customGeometry?.faces || null;
  const depthSpec = resolveFeatureSlabDepth(
    interocular,
    slabPreset,
    meshVertices,
    resolved.recipe?.featureDepthScale,
  );
  const depth = depthSpec.depth;
  const parts = [];

  const fullFaceSprite = resolved.fullFacePreset?.spriteId || null;
  const eyeSprite = resolved.eyePreset?.spriteId || null;
  const browSprite = resolved.browPreset?.spriteId || null;
  const mouthSprite = resolved.mouthPreset?.spriteId || null;
  const fullFaceScale = placementScale(resolved.fullFacePreset, resolved.features?.fullFace);
  const eyeScale = placementScale(resolved.eyePreset, resolved.features?.eyes);
  const browScale = placementScale(resolved.browPreset, resolved.features?.brows);
  const mouthScale = placementScale(resolved.mouthPreset, resolved.features?.mouth);
  const fullFaceOffset = placementOffset(resolved.features?.fullFace, interocular);
  const eyeOffset = placementOffset(resolved.features?.eyes, interocular);
  const browOffset = placementOffset(resolved.features?.brows, interocular);
  const mouthOffset = placementOffset(resolved.features?.mouth, interocular);
  const coveredEyeSides = resolveAccessoryCoveredEyeSides(resolved);
  const spacing = Number.isFinite(resolved.features?.eyes?.placement?.spacing)
    ? (resolved.features.eyes.placement.spacing / 32) * interocular * 0.25
    : 0;

  if (fullFaceSprite) {
    const material = resolveFeatureSlabMaterial('fullface', colors, slabPreset, fullFaceSprite);
    const eyeMid = [
      (eyeL[0] + eyeR[0]) * 0.5,
      (eyeL[1] + eyeR[1]) * 0.5,
      (eyeL[2] + eyeR[2]) * 0.5,
    ];
    const fullFaceSize = interocular * 1.55 * (material.sizeMultiplier || 1) * fullFaceScale;
    const center = {
      x: eyeMid[0] + fullFaceOffset.x,
      y: (eyeMid[1] - (interocular * 0.25)) + fullFaceOffset.y,
    };
    const surfaceZ = resolveFeatureSurfaceZ(meshVertices, center.x, center.y, fullFaceSize, fullFaceSize, Math.max(eyeMid[2] || 0, mouth[2] || 0));
    appendFeatureSlabPart(parts, {
      id: 'FULL_FACE_SLAB',
      kind: 'fullface',
      sprite: fullFaceSprite,
      tint: material.tint,
      color: material.color,
      backgroundColor: material.backgroundColor,
      center,
      width: fullFaceSize,
      height: fullFaceSize,
      depth: depth * (material.depthMultiplier || 0.92),
      headDepth: depthSpec.headDepth,
      depthSource: depthSpec.depthSource,
      surfaceZ,
      resolution: [96, 96],
      slabPreset,
      shape: 'fullface',
      protrusionRatio: material.protrusionRatio,
    });
    return parts;
  }

  if (eyeSprite) {
    const material = resolveFeatureSlabMaterial('eye', colors, slabPreset, eyeSprite);
    const eyeWidth = interocular * 0.42 * eyeScale;
    const eyeHeight = eyeWidth * 0.7;
    [
      { id: 'EYE_SLAB_L', side: 'L', point: eyeL, spacingSign: -1 },
      { id: 'EYE_SLAB_R', side: 'R', point: eyeR, spacingSign: 1 },
    ].forEach(({ id, side, point, spacingSign }) => {
      if (coveredEyeSides.has(side)) return;
      const center = {
        x: point[0] + eyeOffset.x + (spacingSign * spacing),
        y: point[1] + eyeOffset.y,
      };
      const surfaceZ = resolveFeatureSurfaceZ(meshVertices, center.x, center.y, eyeWidth, eyeHeight, point[2] || 0);
      const surfaceDepthAt = (x, y) => sampleMeshSurfaceDepth(meshVertices, meshFaces, x, y, surfaceZ);
      appendFeatureSlabPart(parts, {
        id,
        kind: 'eye',
        side,
        sprite: eyeSprite,
        tint: material.tint,
        color: material.color,
        backgroundColor: material.backgroundColor,
        center,
        width: eyeWidth,
        height: eyeHeight,
        depth,
        headDepth: depthSpec.headDepth,
        depthSource: depthSpec.depthSource,
        surfaceZ,
        resolution: [32, 32],
        slabPreset,
        shape: 'eye',
        protrusionRatio: material.protrusionRatio,
        surfaceDepthAt,
      });
    });
  }

  if (browSprite) {
    const material = resolveFeatureSlabMaterial('brow', colors, slabPreset, browSprite);
    const browWidth = interocular * 0.46 * browScale;
    const browHeight = browWidth * 0.24;
    [
      { id: 'BROW_SLAB_L', side: 'L', point: [eyeL[0], eyeL[1] + (interocular * 0.34), eyeL[2]], spacingSign: -1 },
      { id: 'BROW_SLAB_R', side: 'R', point: [eyeR[0], eyeR[1] + (interocular * 0.34), eyeR[2]], spacingSign: 1 },
    ].forEach(({ id, side, point, spacingSign }) => {
      const center = {
        x: point[0] + browOffset.x + (spacingSign * spacing),
        y: point[1] + browOffset.y,
      };
      const surfaceZ = resolveFeatureSurfaceZ(meshVertices, center.x, center.y, browWidth, browHeight, point[2] || 0);
      const surfaceDepthAt = (x, y) => sampleMeshSurfaceDepth(meshVertices, meshFaces, x, y, surfaceZ);
      appendFeatureSlabPart(parts, {
        id,
        kind: 'brow',
        side,
        sprite: browSprite,
        tint: material.tint,
        color: material.color,
        backgroundColor: material.backgroundColor,
        center,
        width: browWidth,
        height: browHeight,
        depth,
        headDepth: depthSpec.headDepth,
        depthSource: depthSpec.depthSource,
        surfaceZ,
        resolution: [48, 16],
        slabPreset,
        shape: 'brow',
        protrusionRatio: material.protrusionRatio,
        surfaceDepthAt,
      });
    });
  }

  if (mouthSprite) {
    const material = resolveFeatureSlabMaterial('mouth', colors, slabPreset, mouthSprite);
    const mouthWidth = interocular * 0.5 * mouthScale;
    const mouthHeight = mouthWidth * 0.34;
    const center = {
      x: mouth[0] + mouthOffset.x,
      y: mouth[1] + mouthOffset.y,
    };
    const surfaceZ = resolveFeatureSurfaceZ(meshVertices, center.x, center.y, mouthWidth, mouthHeight, mouth[2] || 0);
    const surfaceDepthAt = (x, y) => sampleMeshSurfaceDepth(meshVertices, meshFaces, x, y, surfaceZ);
    appendFeatureSlabPart(parts, {
      id: 'MOUTH_SLAB',
      kind: 'mouth',
      sprite: mouthSprite,
      tint: material.tint,
      color: material.color,
      backgroundColor: material.backgroundColor,
      center,
      width: mouthWidth,
      height: mouthHeight,
      depth,
      headDepth: depthSpec.headDepth,
      depthSource: depthSpec.depthSource,
      surfaceZ,
      resolution: [48, 24],
      slabPreset,
      shape: 'mouth',
      protrusionRatio: material.protrusionRatio,
      surfaceDepthAt,
    });
  }

  return parts;
}

import * as THREE from 'three';
import { cloneSvgImportSettings } from './svg-metadata.js';
import {
  applyNormalizationTransform,
  bufferGeometryToCustomData,
  buildNormalizationTransformFromBounds,
  computeCombinedGeometryBounds,
  mergeLayerShapeGeometries,
} from './svg-geometry-utils.js';
import { EAR_ROLES, isInflatedHeadProjectedLayer, applyInflatedHeadDeformation } from './inflated-head.js';
import {
  yieldToMain,
  buildProgress,
  normalizeDirectiveToken,
  normalizeAnchorName,
  resolveRenderMode,
  countShapes,
  describeRisk,
  prepareSvgForExtrusion,
} from './svg-layers.js';
export { parseSvgLayers, prepareSvgForExtrusion } from './svg-layers.js';

function computeExtrudeSettings(allShapes, settings) {
  const shapeGeometry = new THREE.ShapeGeometry(allShapes);
  shapeGeometry.computeBoundingBox();
  const flatSize = new THREE.Vector3();
  shapeGeometry.boundingBox.getSize(flatSize);
  shapeGeometry.dispose();

  const complexity = allShapes.length;
  const qualityScale = complexity > 200 ? 0.3 : complexity > 50 ? 0.6 : 1;
  const maxFlatDimension = Math.max(flatSize.x, flatSize.y, 1);
  const bevelScale = Math.min(maxFlatDimension * 0.02, 1);

  return {
    maxFlatDimension,
    qualityScale,
    extrudeSettings: {
      depth: ((settings.depth || 1) / 10) * maxFlatDimension,
      bevelEnabled: settings.bevelEnabled !== false,
      bevelThickness: bevelScale * (0.15 + settings.smoothness * 0.2),
      bevelSize: bevelScale * (0.15 + settings.smoothness * 0.2),
      bevelSegments: Math.max(1, Math.round((3 + settings.smoothness * 20) * qualityScale)),
      curveSegments: Math.max(4, Math.round((24 + settings.smoothness * 176) * qualityScale)),
    },
  };
}

function buildShapeGeometrySegments(settings, qualityScale = 1) {
  return Math.max(4, Math.round((12 + settings.smoothness * 52) * qualityScale));
}

function buildLayerReliefOffset(layer, layerIndex, settings) {
  if (Number.isFinite(layer?.z)) {
    return (settings.targetSize || 4) * layer.z;
  }
  const relief = Math.max(0, settings.layerRelief || 0);
  if (relief === 0 || layerIndex <= 0) return 0;
  return (settings.targetSize || 4) * relief * layerIndex;
}

function buildLayerExtrudeSettings(layer, settings, baseExtrudeSettings, maxFlatDimension) {
  if (!Number.isFinite(layer?.depth)) return { ...baseExtrudeSettings };
  return {
    ...baseExtrudeSettings,
    depth: Math.max(0.0001, maxFlatDimension * layer.depth),
  };
}

function isLowPolyEarLayer(layer) {
  const role = normalizeDirectiveToken(layer?.role);
  const id = normalizeAnchorName(layer?.id);
  return EAR_ROLES.has(role) || id === 'EAR' || id.startsWith('EAR_');
}

function buildLowPolyEarExtrudeSettings(layer, settings, geometrySettings) {
  const base = buildLayerExtrudeSettings(
    layer,
    settings,
    geometrySettings.extrudeSettings,
    geometrySettings.maxFlatDimension,
  );
  const smoothness = Number.isFinite(settings?.smoothness) ? settings.smoothness : 0.2;
  return {
    ...base,
    // Ear silhouettes are small, authored shapes. A dense beveled extrusion
    // followed by inflated-head subdivision turns a simple path into thousands
    // of vertices without improving its visible outline.
    bevelEnabled: false,
    bevelSegments: 1,
    curveSegments: Math.max(6, Math.min(10, Math.round(6 + (smoothness * 8)))),
    steps: 1,
  };
}

function buildPlanarLayerExtrudeSettings(layer, settings, geometrySettings) {
  const scaleBasis = Math.max(
    geometrySettings?.maxFlatDimension || 0,
    settings?.targetSize || 0,
    1
  );
  const minimumDepth = Math.max(0.001, scaleBasis * 0.01);
  const configuredDepth = Number.isFinite(layer?.depth)
    ? Math.max(0.0001, (geometrySettings?.maxFlatDimension || scaleBasis) * layer.depth)
    : 0;

  return {
    depth: Math.max(minimumDepth, configuredDepth),
    bevelEnabled: false,
    curveSegments: buildShapeGeometrySegments(settings, geometrySettings?.qualityScale || 1),
    steps: 1,
  };
}

function buildLayerGeometry(layer, renderMode, settings, geometrySettings) {
  if (isLowPolyEarLayer(layer)) {
    return new THREE.ExtrudeGeometry(
      layer.shapes,
      buildLowPolyEarExtrudeSettings(layer, settings, geometrySettings),
    );
  }
  if (renderMode === 'plane' || (renderMode === 'inflated-head' && isInflatedHeadProjectedLayer(layer))) {
    return new THREE.ExtrudeGeometry(
      layer.shapes,
      buildPlanarLayerExtrudeSettings(layer, settings, geometrySettings)
    );
  }
  return new THREE.ExtrudeGeometry(
    layer.shapes,
    buildLayerExtrudeSettings(layer, settings, geometrySettings.extrudeSettings, geometrySettings.maxFlatDimension)
  );
}

export async function extrudeSvgToCustomGeometry(svgMarkup, settings = {}, options = {}) {
  const resolvedSettings = cloneSvgImportSettings(settings);
  const prepared = await prepareSvgForExtrusion(svgMarkup, resolvedSettings);
  const renderMode = resolveRenderMode(resolvedSettings, prepared.directives);
  const allShapes = prepared.layers.flatMap((layer) => layer.shapes);
  const geometrySettings = computeExtrudeSettings(allShapes, resolvedSettings);
  const batchSize = options.batchSize || 20;
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
  const signal = options.signal;
  const totalShapeCount = countShapes(prepared.layers);
  const layerParts = [];
  let completedShapes = 0;

  if (onProgress) {
    onProgress(buildProgress('preflight', 0, totalShapeCount, 2, prepared.analysis.riskLevel));
  }

  for (let layerIndex = 0; layerIndex < prepared.layers.length; layerIndex++) {
    const layer = prepared.layers[layerIndex];
    const layerGeometries = [];

    for (let shapeIndex = 0; shapeIndex < layer.shapes.length; shapeIndex++) {
      if (signal?.aborted) throw new Error('SVG extrusion cancelled');
      const singleShapeLayer = { ...layer, shapes: [layer.shapes[shapeIndex]] };
      layerGeometries.push(buildLayerGeometry(singleShapeLayer, renderMode, resolvedSettings, geometrySettings));
      completedShapes++;

      if (completedShapes % batchSize === 0 || completedShapes === totalShapeCount) {
        if (onProgress) {
          onProgress(buildProgress('extrude', completedShapes, totalShapeCount, Math.round((completedShapes / totalShapeCount) * 82)));
        }
        await yieldToMain();
      }
    }

    const geometry = mergeLayerShapeGeometries(layerGeometries);
    if (!geometry) continue;

    layerParts.push({
      bump: layer.bump,
      color: layer.color,
      depth: layer.depth,
      featureKey: layer.featureKey,
      mountRole: layer.mountRole,
      geometry,
      id: layer.id,
      kind: layer.kind,
      mountTarget: layer.mountTarget,
      opacity: layer.opacity,
      order: layer.order,
      offset: layer.offset,
      project: layer.project,
      renderMode,
      role: layer.role,
      shell: layer.shell,
      thickness: layer.thickness,
      volume: layer.volume,
      z: layer.z,
      backBias: layer.backBias,
      backBoxiness: layer.backBoxiness,
      backEnvelopeExponent: layer.backEnvelopeExponent,
      backBoxPower: layer.backBoxPower,
    });
  }

  if (signal?.aborted) throw new Error('SVG extrusion cancelled');
  if (layerParts.length === 0) throw new Error('Unable to build SVG layer geometries');

  if (onProgress) onProgress(buildProgress('merge', totalShapeCount, totalShapeCount, 90));
  await yieldToMain();

  const combinedBounds = computeCombinedGeometryBounds(layerParts.map((part) => part.geometry));
  if (!combinedBounds) throw new Error('Unable to compute SVG layer bounds');
  const normalization = buildNormalizationTransformFromBounds(combinedBounds, resolvedSettings.targetSize || 4);

  let totalVertexCount = 0;
  let totalFaceCount = 0;

  layerParts.forEach((part, layerIndex) => {
    applyNormalizationTransform(part.geometry, normalization);
    const zOffset = renderMode === 'inflated-head' ? 0 : buildLayerReliefOffset(part, layerIndex, resolvedSettings);
    if (zOffset !== 0) {
      part.geometry.translate(0, 0, zOffset);
      part.geometry.computeBoundingBox();
      part.geometry.computeVertexNormals();
    }
  });

  if (renderMode === 'inflated-head') {
    applyInflatedHeadDeformation(layerParts, prepared.directives, resolvedSettings);
  }

  layerParts.forEach((part) => {
    part.customGeometry = bufferGeometryToCustomData(part.geometry);
    totalVertexCount += part.customGeometry.vertices.length;
    totalFaceCount += part.customGeometry.faces.length;
  });

  if (onProgress) onProgress(buildProgress('finalize', totalShapeCount, totalShapeCount, 100));

  return {
    parts: layerParts.map((part) => ({
      color: part.color,
      customGeometry: part.customGeometry,
      featureKey: part.featureKey,
      mountRole: part.mountRole,
      geometry: part.geometry,
      id: part.id,
      kind: part.kind,
      mountTarget: part.mountTarget,
      opacity: part.opacity,
      order: part.order,
      renderMode: part.renderMode,
      role: part.role,
      z: part.z,
    })),
    normalizedSvg: prepared.normalizedSvg,
    resolvedSvg: prepared.resolvedSvg,
    rasterized: prepared.rasterized,
    directives: prepared.directives,
    analysis: {
      ...prepared.analysis,
      faceCount: totalFaceCount,
      importMode: prepared.directives?.importMode || prepared.analysis.importMode || '',
      mountTarget: prepared.directives?.mountTarget || prepared.analysis.mountTarget || '',
      partCount: layerParts.length,
      renderMode,
      triangleCount: totalFaceCount,
      vertexCount: totalVertexCount,
      riskLevel: describeRisk(prepared.analysis.pointCount, prepared.analysis.shapeCount),
    },
  };
}

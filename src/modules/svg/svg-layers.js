// Reads an SVG: its shapes, colours and the directives that say which part of a
// face each one is. No geometry is built here.
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { rasterizeSvgToFilledSvg, normalizeSvgMarkup } from './svg-rasterize.js';
import { cloneSvgImportSettings } from './svg-metadata.js';

const DEFAULT_COMPLEXITY_LIMITS = Object.freeze({
  warningShapeCount: 150,
  warningPointCount: 8000,
  dangerShapeCount: 400,
  dangerPointCount: 20000,
});

export function yieldToMain() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function buildProgress(stage, completed, total, percent, note = '') {
  return { stage, completed, total, percent, note };
}

function parseDirectiveNumber(value, { min = 0, max = 1 } = {}) {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(Math.max(parsed, min), max);
}

export function normalizeDirectiveToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeAnchorName(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function resolveRenderMode(settings = {}, directives = null) {
  const explicit = normalizeDirectiveToken(settings.renderMode || '');
  if (explicit === 'plane' || explicit === 'solid' || explicit === 'inflated-head') return explicit;
  return directives?.renderModeHint || 'solid';
}

function readDirectiveFromNode(node, attributeName) {
  let current = node;
  while (current && current.nodeType === 1) {
    const value = current.getAttribute?.(attributeName);
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim();
    }
    current = current.parentNode;
  }
  return '';
}

function parseSvgDirectives(svgMarkup) {
  const normalized = normalizeSvgMarkup(svgMarkup);
  const defaults = {
    headId: '',
    importMode: '',
    renderModeHint: null,
    mountTarget: '',
    profile: '',
  };

  if (!normalized) return defaults;

  const svgTagMatch = normalized.match(/<svg\b[^>]*>/i);
  if (!svgTagMatch) return defaults;
  const svgTag = svgTagMatch[0];

  const readAttribute = (tag, name) => {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const attrRegex = new RegExp(`\\b${escapedName}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i');
    const match = tag.match(attrRegex);
    return match ? (match[2] ?? match[3] ?? '') : '';
  };

  const importMode = normalizeDirectiveToken(readAttribute(svgTag, 'data-rv-import'));
  const headId = normalizeAnchorName(readAttribute(svgTag, 'data-rv-head'));
  const mountTarget = normalizeAnchorName(readAttribute(svgTag, 'data-rv-parent'));
  const profile = normalizeDirectiveToken(readAttribute(svgTag, 'data-rv-profile'));
  const renderModeHint = ['layered-plane', 'face-card', 'decal'].includes(importMode)
    ? 'plane'
    : (['layered-solid', 'flat-fused'].includes(importMode)
      ? 'solid'
      : (importMode === 'inflated-head' ? 'inflated-head' : null));

  return {
    headId,
    importMode,
    renderModeHint,
    mountTarget,
    profile,
  };
}

function isViewBoxRect(shape, width, height) {
  const points = shape.getPoints(4);
  if (points.length !== 4 && points.length !== 5) return false;
  const bounds = new THREE.Box2();
  points.forEach((point) => bounds.expandByPoint(point));
  const size = new THREE.Vector2();
  bounds.getSize(size);
  const tolerance = 0.01;
  return Math.abs(size.x - width) / width < tolerance && Math.abs(size.y - height) / height < tolerance;
}

function parseViewBox(svgMarkup) {
  const match = svgMarkup.match(/viewBox\s*=\s*["']\s*([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)/i);
  if (!match) return { width: null, height: null };
  return {
    width: parseFloat(match[3]),
    height: parseFloat(match[4]),
  };
}

function resolveSvgColor(rawColor, fallbackColor) {
  if (typeof rawColor === 'string') {
    const trimmed = rawColor.trim();
    if (trimmed && trimmed !== 'none' && trimmed !== 'transparent') {
      try {
        return `#${new THREE.Color(trimmed).getHexString()}`;
      } catch {
        // Fall back below.
      }
    }
  }
  return fallbackColor;
}

function parseSvgOpacity(style = {}, channel = 'fill') {
  const values = [style.opacity, channel === 'stroke' ? style.strokeOpacity : style.fillOpacity];
  let opacity = 1;
  values.forEach((value) => {
    const parsed = parseFloat(value);
    if (Number.isFinite(parsed)) {
      opacity *= Math.max(0, Math.min(1, parsed));
    }
  });
  return Math.max(0, Math.min(1, opacity));
}

function createStrokeShape(subPath, strokeWidth) {
  const points = subPath.getPoints(12);
  if (points.length < 2) return null;

  const halfWidth = strokeWidth / 2;
  const leftSide = [];
  const rightSide = [];

  for (let index = 0; index < points.length; index++) {
    const current = points[index];
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const deltaX = next.x - previous.x;
    const deltaY = next.y - previous.y;
    const length = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
    const normalX = -deltaY / length;
    const normalY = deltaX / length;

    leftSide.push(new THREE.Vector2(current.x + normalX * halfWidth, current.y + normalY * halfWidth));
    rightSide.push(new THREE.Vector2(current.x - normalX * halfWidth, current.y - normalY * halfWidth));
  }

  const shape = new THREE.Shape();
  shape.moveTo(leftSide[0].x, leftSide[0].y);
  for (let index = 1; index < leftSide.length; index++) {
    shape.lineTo(leftSide[index].x, leftSide[index].y);
  }
  for (let index = rightSide.length - 1; index >= 0; index--) {
    shape.lineTo(rightSide[index].x, rightSide[index].y);
  }
  shape.closePath();
  return shape;
}

function buildSvgLayer(
  path,
  shapes,
  {
    color,
    opacity,
    kind,
    order,
    id,
    role,
    featureKey,
    mountRole,
    z,
    depth,
    mountTarget,
    volume,
    thickness,
    project,
    offset,
    shell,
    bump,
    backBias,
    backBoxiness,
    backEnvelopeExponent,
    backBoxPower,
  }
) {
  return {
    color,
    opacity,
    kind,
    order,
    id,
    role,
    featureKey,
    mountRole,
    z,
    depth,
    mountTarget,
    volume,
    thickness,
    project,
    offset,
    shell,
    bump,
    backBias,
    backBoxiness,
    backEnvelopeExponent,
    backBoxPower,
    shapes,
  };
}

export function parseSvgLayers(svgMarkup, options = {}) {
  const normalized = normalizeSvgMarkup(svgMarkup);
  if (!normalized) return [];

  const fallbackColor = options.fallbackColor || '#ffcc00';
  const forcedColor = options.forceColor || (options.preserveColors === false ? fallbackColor : null);
  const loader = new SVGLoader();
  const svgData = loader.parse(normalized);
  const viewBox = parseViewBox(normalized);
  const layers = [];

  svgData.paths.forEach((path, pathIndex) => {
    const style = path.userData?.style || {};
    const node = path.userData?.node || null;
    const layerId = (node?.getAttribute?.('id') || `layer_${pathIndex + 1}`).trim();
    const layerRole = normalizeDirectiveToken(readDirectiveFromNode(node, 'data-rv-role'));
    const layerFeatureKey = normalizeDirectiveToken(readDirectiveFromNode(node, 'data-rv-feature-key'));
    const layerMountRole = normalizeDirectiveToken(readDirectiveFromNode(node, 'data-rv-mount-role'));
    const layerZ = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-z'), { min: -2, max: 2 });
    const layerDepth = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-depth'), { min: 0, max: 2 });
    const layerMountTarget = normalizeAnchorName(readDirectiveFromNode(node, 'data-rv-parent'));
    const layerVolume = normalizeDirectiveToken(readDirectiveFromNode(node, 'data-rv-volume'));
    const layerThickness = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-thickness'), { min: 0, max: 2 });
    const layerProject = normalizeAnchorName(readDirectiveFromNode(node, 'data-rv-project'));
    const layerOffset = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-offset'), { min: -2, max: 2 });
    const layerShell = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-shell'), { min: -2, max: 2 });
    const layerBump = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-bump'), { min: -2, max: 2 });
    const layerBackBias = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-back-bias'), { min: 0, max: 1 });
    const layerBackBoxiness = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-back-boxiness'), { min: 0, max: 1 });
    const layerBackEnvelopeExponent = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-back-exp'), { min: 0.25, max: 4 });
    const layerBackBoxPower = parseDirectiveNumber(readDirectiveFromNode(node, 'data-rv-back-box-power'), { min: 0.25, max: 4 });
    if (style.display === 'none' || style.visibility === 'hidden') return;

    const hasFill = style.fill && style.fill !== 'none' && style.fill !== 'transparent';
    const hasStroke = style.stroke && style.stroke !== 'none' && style.stroke !== 'transparent';

    if (hasFill) {
      const fillShapes = SVGLoader.createShapes(path).filter((shape) => {
        if (!viewBox.width || !viewBox.height) return true;
        return !isViewBoxRect(shape, viewBox.width, viewBox.height);
      });

      if (fillShapes.length > 0) {
        layers.push(buildSvgLayer(path, fillShapes, {
          color: forcedColor || resolveSvgColor(style.fill, fallbackColor),
          opacity: parseSvgOpacity(style, 'fill'),
          kind: 'fill',
          order: pathIndex,
          id: layerId,
          role: layerRole,
          featureKey: layerFeatureKey,
          mountRole: layerMountRole,
          z: layerZ,
          depth: layerDepth,
          mountTarget: layerMountTarget,
          volume: layerVolume,
          thickness: layerThickness,
          project: layerProject,
          offset: layerOffset,
          shell: layerShell,
          bump: layerBump,
          backBias: layerBackBias,
          backBoxiness: layerBackBoxiness,
          backEnvelopeExponent: layerBackEnvelopeExponent,
          backBoxPower: layerBackBoxPower,
        }));
      }
    }

    if (hasStroke) {
      const strokeWidth = parseFloat(style.strokeWidth || '2') || 2;
      const strokeShapes = path.subPaths
        .map((subPath) => createStrokeShape(subPath, strokeWidth))
        .filter(Boolean);

      if (strokeShapes.length > 0) {
        layers.push(buildSvgLayer(path, strokeShapes, {
          color: forcedColor || resolveSvgColor(style.stroke, fallbackColor),
          opacity: parseSvgOpacity(style, 'stroke'),
          kind: 'stroke',
          order: pathIndex,
          id: layerId,
          role: layerRole,
          featureKey: layerFeatureKey,
          mountRole: layerMountRole,
          z: layerZ,
          depth: layerDepth,
          mountTarget: layerMountTarget,
          volume: layerVolume,
          thickness: layerThickness,
          project: layerProject,
          offset: layerOffset,
          shell: layerShell,
          bump: layerBump,
          backBias: layerBackBias,
          backBoxiness: layerBackBoxiness,
          backEnvelopeExponent: layerBackEnvelopeExponent,
          backBoxPower: layerBackBoxPower,
        }));
      }
    }

    if (!hasFill && !hasStroke) {
      const shapes = SVGLoader.createShapes(path).filter((shape) => {
        if (!viewBox.width || !viewBox.height) return true;
        return !isViewBoxRect(shape, viewBox.width, viewBox.height);
      });
      if (shapes.length > 0) {
        layers.push(buildSvgLayer(path, shapes, {
          color: forcedColor || fallbackColor,
          opacity: 1,
          kind: 'fill',
          order: pathIndex,
          id: layerId,
          role: layerRole,
          featureKey: layerFeatureKey,
          mountRole: layerMountRole,
          z: layerZ,
          depth: layerDepth,
          mountTarget: layerMountTarget,
          volume: layerVolume,
          thickness: layerThickness,
          project: layerProject,
          offset: layerOffset,
          shell: layerShell,
          bump: layerBump,
          backBias: layerBackBias,
          backBoxiness: layerBackBoxiness,
          backEnvelopeExponent: layerBackEnvelopeExponent,
          backBoxPower: layerBackBoxPower,
        }));
      }
    }
  });

  return layers;
}

function estimatePointCount(layers) {
  return layers.reduce((sum, layer) => (
    sum + layer.shapes.reduce((shapeSum, shape) => shapeSum + shape.getPoints(12).length, 0)
  ), 0);
}

export function countShapes(layers) {
  return layers.reduce((sum, layer) => sum + layer.shapes.length, 0);
}

export function describeRisk(pointCount, shapeCount, limits = DEFAULT_COMPLEXITY_LIMITS) {
  if (shapeCount >= limits.dangerShapeCount || pointCount >= limits.dangerPointCount) return 'danger';
  if (shapeCount >= limits.warningShapeCount || pointCount >= limits.warningPointCount) return 'warning';
  return 'ok';
}

export async function prepareSvgForExtrusion(svgMarkup, settings = {}) {
  const resolvedSettings = cloneSvgImportSettings(settings);
  const normalized = normalizeSvgMarkup(svgMarkup);
  if (!normalized) throw new Error('Invalid SVG markup');

  const directives = parseSvgDirectives(normalized);
  let resolvedSvg = normalized;
  let rasterized = false;
  let layers = parseSvgLayers(resolvedSvg, {
    fallbackColor: resolvedSettings.color,
    preserveColors: resolvedSettings.preserveColors !== false,
  });

  const prefersRasterize = resolvedSettings.forceRasterize || (!layers.length && normalized.includes('stroke'));
  if (prefersRasterize || !layers.length) {
    const rasterizedSvg = await rasterizeSvgToFilledSvg(normalized, { gridSize: resolvedSettings.rasterizeGridSize });
    if (rasterizedSvg) {
      resolvedSvg = rasterizedSvg;
      rasterized = true;
      layers = parseSvgLayers(resolvedSvg, {
        fallbackColor: resolvedSettings.color,
        forceColor: resolvedSettings.color,
      });
    }
  }

  if (!layers.length) {
    throw new Error('SVG did not produce any extrudable shapes');
  }

  const pointCount = estimatePointCount(layers);
  const shapeCount = countShapes(layers);
  return {
    normalizedSvg: normalized,
    resolvedSvg,
    rasterized,
    directives,
    layers,
    analysis: {
      importMode: directives.importMode || '',
      layerCount: layers.length,
      mountTarget: directives.mountTarget || '',
      renderMode: resolveRenderMode(resolvedSettings, directives),
      shapeCount,
      pointCount,
      riskLevel: describeRisk(pointCount, shapeCount),
    },
  };
}

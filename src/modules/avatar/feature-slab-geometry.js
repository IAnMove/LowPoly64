// Geometry of the thin pieces (eyes, brows, mouth) that sit on a head, and the
// depth of the head under them.
export const DEFAULT_FEATURE_SLAB_DEPTH_PRESET_ID = 'default_embedded';

export const FEATURE_SLAB_DEPTH_PRESETS = Object.freeze({
  flat_safe: Object.freeze({
    id: 'flat_safe',
    labels: Object.freeze({ en: 'Shallow', es: 'Suave' }),
    descriptions: Object.freeze({ en: 'Low relief for tight silhouettes.', es: 'Relieve bajo para siluetas ajustadas.' }),
    depthFactor: 0.1,
    headDepthRatio: 0.12,
    embeddedRatio: 0.78,
    frontProtrusionRatio: 0.22,
    sidePadding: 0.04,
    materialSkinFallback: '#efc2aa',
    description: 'Shallow relief for conservative faces and tight silhouettes.',
  }),
  default_embedded: Object.freeze({
    id: 'default_embedded',
    labels: Object.freeze({ en: 'Integrated', es: 'Integrado' }),
    descriptions: Object.freeze({ en: 'Balanced volume, mostly embedded in the head.', es: 'Volumen equilibrado, mayormente dentro de la cabeza.' }),
    depthFactor: 0.18,
    headDepthRatio: 0.18,
    embeddedRatio: 0.65,
    frontProtrusionRatio: 0.35,
    sidePadding: 0.02,
    materialSkinFallback: '#efc2aa',
    description: 'Default embedded relief: roughly 18% of head depth, with most volume inside the skull.',
  }),
  toy_extruded: Object.freeze({
    id: 'toy_extruded',
    labels: Object.freeze({ en: 'Toy relief', es: 'Relieve juguete' }),
    descriptions: Object.freeze({ en: 'Thicker relief with a stronger visible bulge.', es: 'Relieve grueso con un abombado mas visible.' }),
    depthFactor: 0.26,
    headDepthRatio: 0.24,
    embeddedRatio: 0.5,
    frontProtrusionRatio: 0.5,
    sidePadding: 0.01,
    materialSkinFallback: '#efc2aa',
    description: 'Thicker toy-like relief with half the slab visible outside the skull surface.',
  }),
  mask_plate: Object.freeze({
    id: 'mask_plate',
    labels: Object.freeze({ en: 'Inset mask', es: 'Mascara encajada' }),
    descriptions: Object.freeze({ en: 'Compact inset plate for full-face artwork.', es: 'Placa compacta para ilustraciones de cara completa.' }),
    depthFactor: 0.14,
    headDepthRatio: 0.15,
    embeddedRatio: 0.72,
    frontProtrusionRatio: 0.28,
    sidePadding: 0.08,
    materialSkinFallback: '#efc2aa',
    description: 'Inset mask-like plate with a smaller decal area and subdued protrusion.',
  }),
});

function resolveFeatureSlabPresetId(value) {
  return typeof value === 'string' && FEATURE_SLAB_DEPTH_PRESETS[value]
    ? value
    : DEFAULT_FEATURE_SLAB_DEPTH_PRESET_ID;
}

export function resolveFeatureSlabDepthPreset(resolved, headGeometryEntry = null) {
  const candidates = [
    resolved?.recipe?.featureSlabPresetId,
    resolved?.headMold?.featureSlabPresetId,
    resolved?.headMold?.sourceHead?.featureSlabPresetId,
    headGeometryEntry?.featureSlabPresetId,
  ];
  const presetId = candidates.find((id) => typeof id === 'string' && FEATURE_SLAB_DEPTH_PRESETS[id]);
  return FEATURE_SLAB_DEPTH_PRESETS[resolveFeatureSlabPresetId(presetId)];
}

export function resolveLayerSpanFromSidePadding(sidePadding) {
  const inset = Number.isFinite(sidePadding) ? Math.max(0, Math.min(sidePadding, 0.45)) : 0;
  return Math.max(0.1, 1 - (inset * 2));
}

// Max mesh depth (z) inside a horizontal band of the face, so the decal can
// follow the real skull surface instead of assuming a flat plane.
export function sampleMeshMaxDepth(vertices, minX, maxX, minY, maxY, fallback = 0) {
  let max = -Infinity;
  if (Array.isArray(vertices)) {
    for (const vertex of vertices) {
      if (!Array.isArray(vertex) || vertex.length < 3) continue;
      if (vertex[0] < minX || vertex[0] > maxX) continue;
      if (vertex[1] < minY || vertex[1] > maxY) continue;
      if (vertex[2] > max) max = vertex[2];
    }
  }
  return max === -Infinity ? fallback : max;
}

export function sampleMeshSurfaceDepth(vertices, faces, x, y, fallback = 0) {
  if (!Array.isArray(vertices) || !Array.isArray(faces)) return fallback;
  let maxZ = -Infinity;
  const epsilon = 1e-7;

  for (const face of faces) {
    if (!Array.isArray(face) || face.length < 3) continue;
    const a = vertices[face[0]];
    const b = vertices[face[1]];
    const c = vertices[face[2]];
    if (!Array.isArray(a) || !Array.isArray(b) || !Array.isArray(c)) continue;

    const denominator = ((b[1] - c[1]) * (a[0] - c[0]))
      + ((c[0] - b[0]) * (a[1] - c[1]));
    if (Math.abs(denominator) <= epsilon) continue;
    const weightA = (((b[1] - c[1]) * (x - c[0])) + ((c[0] - b[0]) * (y - c[1]))) / denominator;
    const weightB = (((c[1] - a[1]) * (x - c[0])) + ((a[0] - c[0]) * (y - c[1]))) / denominator;
    const weightC = 1 - weightA - weightB;
    if (weightA < -epsilon || weightB < -epsilon || weightC < -epsilon) continue;
    maxZ = Math.max(maxZ, (weightA * a[2]) + (weightB * b[2]) + (weightC * c[2]));
  }

  return maxZ === -Infinity ? fallback : maxZ;
}

function measureMeshHeadDepth(vertices) {
  let minZ = Infinity;
  let maxZ = -Infinity;
  if (Array.isArray(vertices)) {
    for (const vertex of vertices) {
      if (!Array.isArray(vertex) || vertex.length < 3) continue;
      minZ = Math.min(minZ, vertex[2]);
      maxZ = Math.max(maxZ, vertex[2]);
    }
  }
  const depth = maxZ - minZ;
  return Number.isFinite(depth) && depth > 0 ? depth : 0;
}

export function resolveFeatureSlabDepth(interocular, slabPreset, meshVertices, depthScale = 1) {
  const headDepth = measureMeshHeadDepth(meshVertices);
  const scale = Number.isFinite(depthScale) ? Math.max(0.6, Math.min(depthScale, 1.4)) : 1;
  const headDepthRatio = Number(slabPreset?.headDepthRatio);
  if (headDepth > 0 && Number.isFinite(headDepthRatio) && headDepthRatio > 0) {
    return {
      depth: headDepth * headDepthRatio * scale,
      headDepth,
      depthSource: 'headDepthRatio',
    };
  }
  return {
    depth: interocular * slabPreset.depthFactor * scale,
    headDepth,
    depthSource: 'interocularFallback',
  };
}

function buildExtrudedOvalGeometry(centerX, centerY, frontZ, width, height, depth, options = {}) {
  const segments = Math.max(8, Math.min(32, Math.round(options.segments || 20)));
  const backScale = Number.isFinite(options.backScale) ? Math.max(0.65, Math.min(options.backScale, 1)) : 0.92;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const z0 = frontZ - depth;
  const z1 = frontZ;
  const vertices = [[centerX, centerY, z1]];

  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    vertices.push([
      centerX + Math.cos(angle) * halfW,
      centerY + Math.sin(angle) * halfH,
      z1,
    ]);
  }

  const backCenterIndex = vertices.length;
  vertices.push([centerX, centerY, z0]);
  const backStart = vertices.length;
  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    vertices.push([
      centerX + Math.cos(angle) * halfW * backScale,
      centerY + Math.sin(angle) * halfH * backScale,
      z0,
    ]);
  }

  const faces = [];
  for (let i = 0; i < segments; i += 1) {
    const next = ((i + 1) % segments);
    const frontA = 1 + i;
    const frontB = 1 + next;
    const backA = backStart + i;
    const backB = backStart + next;
    faces.push([0, frontA, frontB]);
    faces.push([backCenterIndex, backB, backA]);
    faces.push([frontA, backA, backB]);
    faces.push([frontA, backB, frontB]);
  }

  return { vertices, faces };
}

function buildExtrudedRectGeometry(centerX, centerY, frontZ, width, height, depth, options = {}) {
  const backScale = Number.isFinite(options.backScale) ? Math.max(0.65, Math.min(options.backScale, 1)) : 0.96;
  const frontScale = Number.isFinite(options.frontScale) ? Math.max(0.65, Math.min(options.frontScale, 1)) : 1;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const frontHalfW = halfW * frontScale;
  const frontHalfH = halfH * frontScale;
  const backHalfW = halfW * backScale;
  const backHalfH = halfH * backScale;
  const z0 = frontZ - depth;
  const z1 = frontZ;
  const vertices = [
    [centerX - frontHalfW, centerY - frontHalfH, z1],
    [centerX + frontHalfW, centerY - frontHalfH, z1],
    [centerX + frontHalfW, centerY + frontHalfH, z1],
    [centerX - frontHalfW, centerY + frontHalfH, z1],
    [centerX - backHalfW, centerY - backHalfH, z0],
    [centerX + backHalfW, centerY - backHalfH, z0],
    [centerX + backHalfW, centerY + backHalfH, z0],
    [centerX - backHalfW, centerY + backHalfH, z0],
  ];
  const faces = [
    [0, 1, 2],
    [0, 2, 3],
    [4, 6, 5],
    [4, 7, 6],
    [0, 4, 5],
    [0, 5, 1],
    [1, 5, 6],
    [1, 6, 2],
    [2, 6, 7],
    [2, 7, 3],
    [3, 7, 4],
    [3, 4, 0],
  ];

  return { vertices, faces };
}

export function buildInflatedSpritePlaneGeometry(centerX, centerY, edgeZ, width, height, bumpDepth, options = {}) {
  const columns = Math.max(4, Math.min(18, Math.round(options.columns || 12)));
  const rows = Math.max(3, Math.min(14, Math.round(options.rows || 8)));
  const vertices = [];
  const uvs = [];
  for (let row = 0; row <= rows; row += 1) {
    const v = row / rows;
    for (let column = 0; column <= columns; column += 1) {
      const u = column / columns;
      const nx = (u - 0.5) * 2;
      const ny = (v - 0.5) * 2;
      const radialFalloff = Math.max(0, 1 - ((nx * nx) + (ny * ny)));
      const z = edgeZ + (bumpDepth * Math.pow(radialFalloff, 0.72));
      vertices.push([
        centerX + ((u - 0.5) * width),
        centerY + ((0.5 - v) * height),
        z,
      ]);
      uvs.push([u, v]);
    }
  }

  const faces = [];
  const stride = columns + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = (row * stride) + column;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      faces.push([a, c, b]);
      faces.push([b, c, d]);
    }
  }

  return { vertices, faces, uvs };
}

function clampNormalized(value, fallback = 0.5) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

function contourPointToUv(point, scale = 1) {
  return [
    0.5 + ((clampNormalized(point?.[0]) - 0.5) * scale),
    0.5 + ((clampNormalized(point?.[1]) - 0.5) * scale),
  ];
}

function contourPointToVertex(centerX, centerY, edgeZ, width, height, point, scale, zLift, options = {}) {
  const [u, v] = contourPointToUv(point, scale);
  const x = centerX + ((u - 0.5) * width);
  const y = centerY + ((0.5 - v) * height);
  const sampledSurfaceZ = typeof options.surfaceDepthAt === 'function'
    ? options.surfaceDepthAt(x, y)
    : Number.NaN;
  const resolvedEdgeZ = Number.isFinite(sampledSurfaceZ)
    ? sampledSurfaceZ + (options.edgeOffset || 0)
    : edgeZ;
  return [
    x,
    y,
    resolvedEdgeZ + zLift,
  ];
}

export function buildInflatedSpriteContourGeometry(centerX, centerY, edgeZ, width, height, bumpDepth, options = {}) {
  const contour = Array.isArray(options.contour)
    ? options.contour.filter((point) => Array.isArray(point) && point.length >= 2)
    : [];

  if (contour.length < 3) {
    return buildInflatedSpritePlaneGeometry(centerX, centerY, edgeZ, width, height, bumpDepth, options);
  }

  const vertices = [];
  const uvs = [];
  const centerIndex = vertices.length;
  const sampledCenterZ = typeof options.surfaceDepthAt === 'function'
    ? options.surfaceDepthAt(centerX, centerY)
    : Number.NaN;
  const centerEdgeZ = Number.isFinite(sampledCenterZ)
    ? sampledCenterZ + (options.edgeOffset || 0)
    : edgeZ;
  vertices.push([centerX, centerY, centerEdgeZ + bumpDepth]);
  uvs.push([0.5, 0.5]);

  const rings = [
    { scale: 0.34, z: bumpDepth * 0.82, start: 0 },
    { scale: 0.64, z: bumpDepth * 0.48, start: 0 },
    { scale: 0.84, z: bumpDepth * 0.2, start: 0 },
    { scale: 1, z: 0, start: 0 },
  ];

  rings.forEach((ring) => {
    ring.start = vertices.length;
    contour.forEach((point) => {
      vertices.push(contourPointToVertex(centerX, centerY, edgeZ, width, height, point, ring.scale, ring.z, options));
      uvs.push(contourPointToUv(point, ring.scale));
    });
  });

  const faces = [];
  const count = contour.length;
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    faces.push([centerIndex, rings[0].start + index, rings[0].start + next]);
  }

  for (let ringIndex = 0; ringIndex < rings.length - 1; ringIndex += 1) {
    const inner = rings[ringIndex];
    const outer = rings[ringIndex + 1];
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count;
      const a = inner.start + index;
      const b = inner.start + next;
      const c = outer.start + index;
      const d = outer.start + next;
      faces.push([a, c, b]);
      faces.push([b, c, d]);
    }
  }

  const embeddedDepth = Number.isFinite(options.embeddedDepth)
    ? Math.max(options.embeddedDepth, 0)
    : 0;
  if (embeddedDepth > 0 && options.includeEmbeddedWall !== false) {
    const outer = rings[rings.length - 1];
    const backStart = vertices.length;
    contour.forEach((point) => {
      vertices.push(contourPointToVertex(
        centerX,
        centerY,
        edgeZ,
        width,
        height,
        point,
        0.98,
        -(embeddedDepth + (options.edgeOffset || 0)),
        options,
      ));
      uvs.push(contourPointToUv(point, 0.98));
    });
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count;
      const a = outer.start + index;
      const b = outer.start + next;
      const c = backStart + index;
      const d = backStart + next;
      faces.push([a, c, b]);
      faces.push([b, c, d]);
    }
  }

  return { vertices, faces, uvs };
}

export function buildSpriteContourEdgeWallGeometry(centerX, centerY, edgeZ, width, height, options = {}) {
  const contour = Array.isArray(options.contour)
    ? options.contour.filter((point) => Array.isArray(point) && point.length >= 2)
    : [];
  const embeddedDepth = Number.isFinite(options.embeddedDepth)
    ? Math.max(options.embeddedDepth, 0)
    : 0;
  if (contour.length < 3 || embeddedDepth <= 0) return { vertices: [], faces: [] };

  const vertices = [];
  const frontStart = 0;
  contour.forEach((point) => {
    vertices.push(contourPointToVertex(
      centerX,
      centerY,
      edgeZ,
      width,
      height,
      point,
      1,
      0,
      options,
    ));
  });
  const backStart = vertices.length;
  contour.forEach((point) => {
    vertices.push(contourPointToVertex(
      centerX,
      centerY,
      edgeZ,
      width,
      height,
      point,
      0.98,
      -(embeddedDepth + (options.edgeOffset || 0)),
      options,
    ));
  });

  const faces = [];
  for (let index = 0; index < contour.length; index += 1) {
    const next = (index + 1) % contour.length;
    const a = frontStart + index;
    const b = frontStart + next;
    const c = backStart + index;
    const d = backStart + next;
    faces.push([a, c, b]);
    faces.push([b, c, d]);
  }
  return { vertices, faces };
}

export function measureContourSurfaceDepthRange(centerX, centerY, width, height, contour, surfaceDepthAt) {
  if (!Array.isArray(contour) || typeof surfaceDepthAt !== 'function') return 0;
  const depths = [surfaceDepthAt(centerX, centerY)];
  contour.forEach((point) => {
    const u = clampNormalized(point?.[0]);
    const v = clampNormalized(point?.[1]);
    depths.push(surfaceDepthAt(
      centerX + ((u - 0.5) * width),
      centerY + ((0.5 - v) * height),
    ));
  });
  const finiteDepths = depths.filter(Number.isFinite);
  return finiteDepths.length > 1 ? Math.max(...finiteDepths) - Math.min(...finiteDepths) : 0;
}

export function resolveInflatedFeaturePlaneSettings(kind, depth) {
  const safeDepth = Number.isFinite(depth) ? Math.max(depth, 0.001) : 0.05;
  if (kind === 'brow') {
    return {
      edgeOffset: Math.max(safeDepth * 0.035, 0.003),
      bumpDepth: Math.max(safeDepth * 0.12, 0.012),
      columns: 14,
      rows: 5,
    };
  }
  if (kind === 'mouth') {
    return {
      edgeOffset: Math.max(safeDepth * 0.035, 0.003),
      bumpDepth: Math.max(safeDepth * 0.13, 0.012),
      columns: 12,
      rows: 5,
    };
  }
  return {
    edgeOffset: Math.max(safeDepth * 0.04, 0.004),
    bumpDepth: Math.max(safeDepth * 0.22, 0.022),
    columns: 12,
    rows: 8,
  };
}

export function buildFeatureSlabGeometry(shape, center, frontZ, width, height, depth) {
  if (shape === 'fullface') {
    return buildExtrudedRectGeometry(center.x, center.y, frontZ, width, height, depth, {
      frontScale: 0.96,
      backScale: 0.99,
    });
  }
  return buildExtrudedOvalGeometry(center.x, center.y, frontZ, width, height, depth, {
    segments: 20,
    backScale: 0.92,
  });
}

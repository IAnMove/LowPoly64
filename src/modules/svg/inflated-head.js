// Turns a flat extruded face into a head with volume.
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalizeDirectiveToken, normalizeAnchorName } from './svg-layers.js';

const INFLATED_HEAD_PROFILE_PRESETS = Object.freeze({
  default: Object.freeze({
    envelopeExponent: 1.15,
    frontEnvelopeExponent: 1.15,
    frontEnvelopeFloor: 0,
    chinScale: 1,
    chinEnd: 0.3,
    crownScale: 1,
    crownStart: 0.72,
    frontBoxiness: 0,
    frontBoxPower: 1.7,
    backEnvelopeExponent: 1.05,
    backEnvelopeFloor: 0,
    backBoxiness: 0.2,
    backBoxPower: 1.7,
    shellExponent: 1,
    headThickness: 0.28,
    frontBias: 0.58,
    backBias: 0.42,
    featureOffset: 0.006,
    featureDepth: 0.008,
    noseBump: 0.05,
    noseDepth: 0.018,
    shellFront: 0.022,
    shellBack: 0.012,
    hairDepth: 0.065,
    hatDepth: 0.075,
    earDepth: 0.045,
    zBiasScale: 0.35,
  }),
  round: Object.freeze({
    envelopeExponent: 0.95,
    frontEnvelopeExponent: 0.95,
    frontBoxiness: 0,
    frontBoxPower: 1.6,
    backEnvelopeExponent: 0.88,
    backBoxiness: 0.3,
    backBoxPower: 1.6,
    shellExponent: 0.92,
    headThickness: 0.32,
    frontBias: 0.6,
    backBias: 0.4,
    featureOffset: 0.008,
    featureDepth: 0.009,
    noseBump: 0.052,
    noseDepth: 0.02,
    shellFront: 0.024,
    shellBack: 0.014,
    hairDepth: 0.07,
    hatDepth: 0.08,
    earDepth: 0.05,
    zBiasScale: 0.34,
  }),
  'hero-round': Object.freeze({
    envelopeExponent: 1.08,
    frontEnvelopeExponent: 1.08,
    frontBoxiness: 0.08,
    frontBoxPower: 1.3,
    backEnvelopeExponent: 0.84,
    backBoxiness: 0.52,
    backBoxPower: 1.45,
    shellExponent: 1,
    headThickness: 0.3,
    frontBias: 0.6,
    backBias: 0.4,
    featureOffset: 0.007,
    featureDepth: 0.008,
    noseBump: 0.055,
    noseDepth: 0.02,
    shellFront: 0.024,
    shellBack: 0.012,
    hairDepth: 0.07,
    hatDepth: 0.082,
    earDepth: 0.048,
    zBiasScale: 0.35,
  }),
  chibi: Object.freeze({
    envelopeExponent: 0.8,
    frontEnvelopeExponent: 0.8,
    frontBoxiness: 0.05,
    frontBoxPower: 1.2,
    backEnvelopeExponent: 0.75,
    backBoxiness: 0.34,
    backBoxPower: 1.55,
    shellExponent: 0.88,
    headThickness: 0.35,
    frontBias: 0.62,
    backBias: 0.38,
    featureOffset: 0.008,
    featureDepth: 0.01,
    noseBump: 0.04,
    noseDepth: 0.014,
    shellFront: 0.026,
    shellBack: 0.014,
    hairDepth: 0.075,
    hatDepth: 0.085,
    earDepth: 0.05,
    zBiasScale: 0.32,
  }),
  angular: Object.freeze({
    envelopeExponent: 1.6,
    frontEnvelopeExponent: 1.6,
    frontBoxiness: 0.18,
    frontBoxPower: 1.05,
    backEnvelopeExponent: 1.25,
    backBoxiness: 0.42,
    backBoxPower: 1.25,
    shellExponent: 1.2,
    headThickness: 0.26,
    frontBias: 0.56,
    backBias: 0.44,
    featureOffset: 0.005,
    featureDepth: 0.007,
    noseBump: 0.06,
    noseDepth: 0.02,
    shellFront: 0.02,
    shellBack: 0.01,
    hairDepth: 0.06,
    hatDepth: 0.075,
    earDepth: 0.04,
    zBiasScale: 0.36,
  }),
  'psx-buque': Object.freeze({
    envelopeExponent: 0.5,
    frontEnvelopeExponent: 0.54,
    frontBoxiness: 1,
    frontBoxPower: 0.42,
    backEnvelopeExponent: 0.48,
    backBoxiness: 1,
    backBoxPower: 0.4,
    shellExponent: 0.96,
    headThickness: 0.72,
    frontBias: 0.48,
    backBias: 0.52,
    featureOffset: 0.006,
    featureDepth: 0.008,
    noseBump: 0.05,
    noseDepth: 0.02,
    shellFront: 0.022,
    shellBack: 0.015,
    hairDepth: 0.072,
    hatDepth: 0.08,
    earDepth: 0.048,
    zBiasScale: 0.34,
  }),
  'n64-zeppelin': Object.freeze({
    envelopeExponent: 0.38,
    frontEnvelopeExponent: 0.4,
    frontBoxiness: 0.18,
    frontBoxPower: 0.7,
    backEnvelopeExponent: 0.36,
    backBoxiness: 0.24,
    backBoxPower: 0.66,
    shellExponent: 0.9,
    headThickness: 0.76,
    frontBias: 0.5,
    backBias: 0.5,
    featureOffset: 0.007,
    featureDepth: 0.008,
    noseBump: 0.05,
    noseDepth: 0.02,
    shellFront: 0.024,
    shellBack: 0.015,
    hairDepth: 0.074,
    hatDepth: 0.082,
    earDepth: 0.05,
    zBiasScale: 0.33,
  }),
  'psx-skull': Object.freeze({
    envelopeExponent: 0.64,
    frontEnvelopeExponent: 0.68,
    frontBoxiness: 0.7,
    frontBoxPower: 0.58,
    backEnvelopeExponent: 0.62,
    backBoxiness: 0.8,
    backBoxPower: 0.54,
    shellExponent: 1,
    headThickness: 0.54,
    frontBias: 0.46,
    backBias: 0.54,
    featureOffset: 0.006,
    featureDepth: 0.008,
    noseBump: 0.052,
    noseDepth: 0.018,
    shellFront: 0.022,
    shellBack: 0.014,
    hairDepth: 0.068,
    hatDepth: 0.078,
    earDepth: 0.046,
    zBiasScale: 0.34,
  }),
  'n64-skull': Object.freeze({
    envelopeExponent: 0.64,
    frontEnvelopeExponent: 0.66,
    frontBoxiness: 0.14,
    frontBoxPower: 0.92,
    backEnvelopeExponent: 0.62,
    backBoxiness: 0.32,
    backBoxPower: 0.84,
    shellExponent: 0.94,
    headThickness: 0.5,
    frontBias: 0.49,
    backBias: 0.51,
    featureOffset: 0.007,
    featureDepth: 0.008,
    noseBump: 0.05,
    noseDepth: 0.018,
    shellFront: 0.022,
    shellBack: 0.014,
    hairDepth: 0.07,
    hatDepth: 0.08,
    earDepth: 0.048,
    zBiasScale: 0.33,
  }),
  'psx-portrait': Object.freeze({
    envelopeExponent: 0.92,
    frontEnvelopeExponent: 1.08,
    frontEnvelopeFloor: 0.06,
    chinScale: 0.52,
    chinEnd: 0.28,
    crownScale: 0.86,
    crownStart: 0.76,
    frontBoxiness: 1,
    frontBoxPower: 0.9,
    backEnvelopeExponent: 0.78,
    backEnvelopeFloor: 0.32,
    backBoxiness: 0.96,
    backBoxPower: 0.82,
    shellExponent: 0.98,
    headThickness: 0.16,
    frontBias: 0.18,
    backBias: 0.82,
    featureOffset: 0.006,
    featureDepth: 0.007,
    noseBump: 0.05,
    noseDepth: 0.016,
    shellFront: 0.018,
    shellBack: 0.012,
    hairDepth: 0.06,
    hatDepth: 0.076,
    earDepth: 0.042,
    zBiasScale: 0.34,
  }),
});

const PROJECTED_FEATURE_ROLES = new Set([
  'eye_white',
  'iris',
  'pupil',
  'eyebrow',
  'mouth',
  'cheek',
  'detail',
]);

const SHELL_FRONT_ROLES = new Set(['hair', 'hair_front', 'hat', 'hat_front']);

const SHELL_BACK_ROLES = new Set(['hair_back', 'hat_back']);

export const EAR_ROLES = new Set(['ear']);

function clamp01(value) {
  return Math.min(Math.max(value, 0), 1);
}

function resolveInflatedHeadProfile(value) {
  const token = normalizeDirectiveToken(value);
  return INFLATED_HEAD_PROFILE_PRESETS[token] || INFLATED_HEAD_PROFILE_PRESETS.default;
}

function resolveScaledLayerValue(value, fallback, scale, options = {}) {
  const scaled = (Number.isFinite(value) ? value : fallback) * scale;
  if (Number.isFinite(options.min)) return Math.max(options.min, scaled);
  if (Number.isFinite(options.max)) return Math.min(options.max, scaled);
  return scaled;
}

function resolveInflatedHeadZBias(layer, scale, profile) {
  if (!Number.isFinite(layer?.z)) return 0;
  return scale * profile.zBiasScale * layer.z;
}

function subdivideTriangleGeometry(geometry, iterations = 1) {
  if (!geometry || iterations <= 0) return geometry;

  let working = geometry.index ? geometry.toNonIndexed() : geometry.clone();

  for (let iteration = 0; iteration < iterations; iteration++) {
    const position = working.getAttribute('position');
    if (!position || position.count < 3) break;

    const subdividedPositions = [];
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const bc = new THREE.Vector3();
    const ca = new THREE.Vector3();

    const pushTriangle = (p1, p2, p3) => {
      subdividedPositions.push(
        p1.x, p1.y, p1.z,
        p2.x, p2.y, p2.z,
        p3.x, p3.y, p3.z
      );
    };

    for (let index = 0; index < position.count; index += 3) {
      a.fromBufferAttribute(position, index);
      b.fromBufferAttribute(position, index + 1);
      c.fromBufferAttribute(position, index + 2);

      ab.copy(a).add(b).multiplyScalar(0.5);
      bc.copy(b).add(c).multiplyScalar(0.5);
      ca.copy(c).add(a).multiplyScalar(0.5);

      pushTriangle(a, ab, ca);
      pushTriangle(ab, b, bc);
      pushTriangle(ca, bc, c);
      pushTriangle(ab, bc, ca);
    }

    const next = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.Float32BufferAttribute(subdividedPositions, 3));
    working.dispose();
    working = next;
  }

  const merged = BufferGeometryUtils.mergeVertices(working, 1e-5);
  working.dispose();
  merged.computeBoundingBox();
  merged.computeVertexNormals();
  return merged;
}

function getInflatedHeadSubdivisionIterations(mode) {
  if (mode === 'head') return 2;
  if (mode === 'shell-front' || mode === 'shell-back' || mode === 'nose') return 1;
  // Ears are deliberately built as low-poly extrusions; subdividing them here
  // would undo that budget without changing the projected silhouette.
  if (mode === 'ear') return 0;
  return 0;
}

function isAvatarAccessoryLayer(layer) {
  return normalizeDirectiveToken(layer?.featureKey) === 'accessories';
}

export function isInflatedHeadProjectedLayer(layer) {
  if (isAvatarAccessoryLayer(layer)) return true;
  const role = normalizeDirectiveToken(layer?.role);
  if (role === 'head' || normalizeDirectiveToken(layer?.volume) === 'head') return false;
  if (role === 'nose') return true;
  if (SHELL_FRONT_ROLES.has(role) || SHELL_BACK_ROLES.has(role) || EAR_ROLES.has(role)) return false;
  if (normalizeAnchorName(layer?.project)) return true;
  return PROJECTED_FEATURE_ROLES.has(role);
}

function getGeometryBoundsMetrics(geometry) {
  geometry.computeBoundingBox();
  if (!geometry.boundingBox) return null;

  const bounds = geometry.boundingBox.clone();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  bounds.getCenter(center);
  bounds.getSize(size);

  return {
    bounds,
    center,
    size,
    halfWidth: Math.max(size.x / 2, 0.0001),
    halfHeight: Math.max(size.y / 2, 0.0001),
  };
}

function getPositionZMetrics(position) {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (let index = 0; index < position.count; index++) {
    const z = position.getZ(index);
    if (z < min) min = z;
    if (z > max) max = z;
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 0;
  }

  return {
    min,
    max,
    size: Math.max(max - min, 0),
  };
}

function sampleEnvelope(x, y, metrics, exponent = 1) {
  if (!metrics) return 0;
  const nx = (x - metrics.center.x) / metrics.halfWidth;
  const ny = (y - metrics.center.y) / metrics.halfHeight;
  const radial = Math.max(0, 1 - ((nx * nx) + (ny * ny)));
  return Math.pow(radial, exponent);
}

function sampleBoxEnvelope(x, y, metrics, exponent = 1) {
  if (!metrics) return 0;
  const nx = Math.abs((x - metrics.center.x) / metrics.halfWidth);
  const ny = Math.abs((y - metrics.center.y) / metrics.halfHeight);
  const distance = Math.max(nx, ny);
  const box = Math.max(0, 1 - distance);
  return Math.pow(box, exponent);
}

function sampleVerticalHeadBand(y, metrics, profile) {
  if (!metrics) return 1;
  const minY = metrics.center.y - metrics.halfHeight;
  const maxY = metrics.center.y + metrics.halfHeight;
  const t = THREE.MathUtils.clamp((y - minY) / Math.max(maxY - minY, 0.0001), 0, 1);
  const chinEnd = THREE.MathUtils.clamp(
    Number.isFinite(profile?.chinEnd) ? profile.chinEnd : 0.3,
    0.05,
    0.5
  );
  const crownStart = THREE.MathUtils.clamp(
    Number.isFinite(profile?.crownStart) ? profile.crownStart : 0.72,
    0.5,
    0.95
  );
  const chinScale = THREE.MathUtils.clamp(
    Number.isFinite(profile?.chinScale) ? profile.chinScale : 1,
    0.1,
    1.5
  );
  const crownScale = THREE.MathUtils.clamp(
    Number.isFinite(profile?.crownScale) ? profile.crownScale : 1,
    0.1,
    1.5
  );

  if (t < chinEnd) {
    const chinT = THREE.MathUtils.smoothstep(t, 0, chinEnd);
    return THREE.MathUtils.lerp(chinScale, 1, chinT);
  }
  if (t > crownStart) {
    const crownT = THREE.MathUtils.smoothstep(t, crownStart, 1);
    return THREE.MathUtils.lerp(1, crownScale, crownT);
  }
  return 1;
}

function sampleHeadEnvelope(x, y, context, side = 'front') {
  const verticalBand = sampleVerticalHeadBand(y, context.headMetrics, context.profile);
  const frontRadial = sampleEnvelope(
    x,
    y,
    context.headMetrics,
    Number.isFinite(context.profile.frontEnvelopeExponent)
      ? context.profile.frontEnvelopeExponent
      : context.profile.envelopeExponent
  );
  const frontBox = sampleBoxEnvelope(
    x,
    y,
    context.headMetrics,
    Number.isFinite(context.profile.frontBoxPower) ? context.profile.frontBoxPower : 1.6
  );
  const frontBoxiness = THREE.MathUtils.clamp(
    Number.isFinite(context.profile.frontBoxiness) ? context.profile.frontBoxiness : 0,
    0,
    1
  );
  const frontFloor = THREE.MathUtils.clamp(
    Number.isFinite(context.profile.frontEnvelopeFloor) ? context.profile.frontEnvelopeFloor : 0,
    0,
    0.98
  );
  const frontEnvelope = frontFloor + ((1 - frontFloor) * THREE.MathUtils.lerp(frontRadial, frontBox, frontBoxiness) * verticalBand);
  if (side !== 'back') return frontEnvelope;
  const backRadial = sampleEnvelope(
    x,
    y,
    context.headMetrics,
    Number.isFinite(context.profile.backEnvelopeExponent)
      ? context.profile.backEnvelopeExponent
      : context.profile.envelopeExponent
  );
  const box = sampleBoxEnvelope(
    x,
    y,
    context.headMetrics,
    Number.isFinite(context.profile.backBoxPower) ? context.profile.backBoxPower : 1.6
  );
  const boxiness = THREE.MathUtils.clamp(
    Number.isFinite(context.profile.backBoxiness) ? context.profile.backBoxiness : 0,
    0,
    1
  );
  const backFloor = THREE.MathUtils.clamp(
    Number.isFinite(context.profile.backEnvelopeFloor) ? context.profile.backEnvelopeFloor : 0,
    0,
    0.98
  );
  return backFloor + ((1 - backFloor) * THREE.MathUtils.lerp(backRadial, box, boxiness) * verticalBand);
}

function identifyInflatedHeadMode(layer, headId) {
  const role = normalizeDirectiveToken(layer?.role);
  const id = normalizeAnchorName(layer?.id);
  const volume = normalizeDirectiveToken(layer?.volume);
  const project = normalizeAnchorName(layer?.project);

  if (volume === 'head' || role === 'head' || id === headId || id === 'HEAD_BASE') return 'head';
  if (role === 'nose' || Number.isFinite(layer?.bump)) return 'nose';
  if (isAvatarAccessoryLayer(layer)) return 'project';
  if (SHELL_BACK_ROLES.has(role)) return 'shell-back';
  if (SHELL_FRONT_ROLES.has(role) || Number.isFinite(layer?.shell)) return 'shell-front';
  if (EAR_ROLES.has(role)) return 'ear';
  if (project && (!headId || project === headId)) return 'project';
  if (PROJECTED_FEATURE_ROLES.has(role)) return 'project';
  return 'solid';
}

function resolveInflatedHeadDepth(layer, mode, scale, profile, zMetrics) {
  if (zMetrics?.size > 0.0001) return zMetrics.size;
  if (Number.isFinite(layer?.depth)) return Math.max(0.0001, layer.depth * scale);

  const role = normalizeDirectiveToken(layer?.role);
  if (mode === 'head') return Math.max(0.0001, profile.headThickness * scale);
  if (mode === 'nose') return Math.max(0.0001, profile.noseDepth * scale);
  if (mode === 'project') return Math.max(0.0001, profile.featureDepth * scale);
  if (mode === 'ear') return Math.max(0.0001, profile.earDepth * scale);
  if (role === 'hair_back') return Math.max(0.0001, profile.hairDepth * scale * 1.18);
  if (role === 'hat_back') return Math.max(0.0001, profile.hatDepth * scale);
  if (SHELL_FRONT_ROLES.has(role) || SHELL_BACK_ROLES.has(role)) {
    return Math.max(0.0001, (role.startsWith('hat') ? profile.hatDepth : profile.hairDepth) * scale);
  }
  if (mode === 'shell-front' || mode === 'shell-back') return Math.max(0.0001, profile.hairDepth * scale);
  return Math.max(0.0001, profile.featureDepth * scale);
}

function getHeadSurfaceZ(x, y, context, side = 'front') {
  const envelope = sampleHeadEnvelope(x, y, context, side);
  if (side === 'back') {
    return context.headBaseZ - (context.headBackDepth * envelope);
  }
  return context.headBaseZ + (context.headFrontDepth * envelope);
}

export function applyInflatedHeadDeformation(layerParts, directives, settings) {
  const headId = normalizeAnchorName(directives?.headId) || 'HEAD_BASE';
  const baseProfile = resolveInflatedHeadProfile(directives?.profile);
  const partModes = layerParts.map((part) => identifyInflatedHeadMode(part, headId));

  layerParts.forEach((part, index) => {
    const iterations = getInflatedHeadSubdivisionIterations(partModes[index]);
    if (iterations <= 0) return;
    const subdividedGeometry = subdivideTriangleGeometry(part.geometry, iterations);
    if (!subdividedGeometry || subdividedGeometry === part.geometry) return;
    part.geometry.dispose();
    part.geometry = subdividedGeometry;
  });

  const partMetrics = layerParts.map((part) => getGeometryBoundsMetrics(part.geometry));
  const headIndex = partModes.findIndex((mode) => mode === 'head');
  if (headIndex < 0 || !partMetrics[headIndex]) return false;

  const headPart = layerParts[headIndex];
  const headMetrics = partMetrics[headIndex];
  const scale = Math.max(headMetrics.size.x, headMetrics.size.y, settings.targetSize || 4, 0.0001);
  const resolvedBackBias = Number.isFinite(headPart.backBias) ? headPart.backBias : baseProfile.backBias;
  const clampedBackBias = THREE.MathUtils.clamp(resolvedBackBias, 0, 1);
  const profile = {
    ...baseProfile,
    backBias: clampedBackBias,
    frontBias: 1 - clampedBackBias,
    backBoxiness: Number.isFinite(headPart.backBoxiness) ? headPart.backBoxiness : baseProfile.backBoxiness,
    backEnvelopeExponent: Number.isFinite(headPart.backEnvelopeExponent)
      ? headPart.backEnvelopeExponent
      : baseProfile.backEnvelopeExponent,
    backBoxPower: Number.isFinite(headPart.backBoxPower) ? headPart.backBoxPower : baseProfile.backBoxPower,
  };
  const headThickness = resolveScaledLayerValue(headPart.thickness, profile.headThickness, scale, { min: 0.0001 });
  const context = {
    headBaseZ: resolveInflatedHeadZBias(headPart, scale, profile),
    headBackDepth: headThickness * profile.backBias,
    headFrontDepth: headThickness * profile.frontBias,
    headMetrics,
    profile,
    scale,
  };

  layerParts.forEach((part, index) => {
    const geometry = part.geometry;
    const metrics = partMetrics[index];
    const mode = partModes[index];
    const role = normalizeDirectiveToken(part?.role);
    const position = geometry.getAttribute('position');
    if (!position || !metrics) return;

    const zMetrics = getPositionZMetrics(position);
    const depth = resolveInflatedHeadDepth(part, mode, scale, profile, zMetrics);
    const zBias = resolveInflatedHeadZBias(part, scale, profile);
    const offset = resolveScaledLayerValue(part.offset, 0, scale) + zBias;
    const shellFallback = mode === 'shell-back' && role === 'hair_back'
      ? profile.shellBack + (profile.hairDepth * 0.14)
      : (mode === 'shell-back' ? profile.shellBack : profile.shellFront);
    const shellLift = resolveScaledLayerValue(
      part.shell,
      shellFallback,
      scale
    ) + zBias;
    const bump = resolveScaledLayerValue(part.bump, mode === 'nose' ? profile.noseBump : 0, scale);

    for (let vertexIndex = 0; vertexIndex < position.count; vertexIndex++) {
      const x = position.getX(vertexIndex);
      const y = position.getY(vertexIndex);
      const z = position.getZ(vertexIndex);
      const t = zMetrics.size > 0.0001 ? (z - zMetrics.min) / zMetrics.size : 1;
      const localEnvelope = sampleEnvelope(x, y, metrics, mode === 'head' ? profile.envelopeExponent : profile.shellExponent);
      let nextZ = z;

      if (mode === 'head') {
        const backEnvelope = sampleHeadEnvelope(x, y, context, 'back');
        const back = context.headBaseZ - (context.headBackDepth * backEnvelope);
        const front = context.headBaseZ + (context.headFrontDepth * localEnvelope);
        nextZ = THREE.MathUtils.lerp(back, front, zMetrics.size > 0.0001 ? t : 0.5);
      } else if (mode === 'nose') {
        const surface = getHeadSurfaceZ(x, y, context, 'front');
        // Give nose meshes extra internal length. Landmark mounting reanchors
        // the tip afterward, so the visible tip stays put while the base sinks
        // into the skull instead of sitting as a surface decal.
        const front = surface + offset + (bump * localEnvelope) + (depth * 1.85);
        const back = surface + offset - (depth * 0.65 * localEnvelope);
        nextZ = zMetrics.size > 0.0001 ? THREE.MathUtils.lerp(back, front, t) : front;
      } else if (mode === 'project') {
        const surface = getHeadSurfaceZ(x, y, context, 'front');
        const front = surface + offset + depth;
        const back = surface + offset;
        nextZ = zMetrics.size > 0.0001 ? THREE.MathUtils.lerp(back, front, t) : front;
      } else if (mode === 'shell-back') {
        const surface = getHeadSurfaceZ(x, y, context, 'back');
        const backDepthScale = role === 'hair_back' ? 0.92 : 0.75;
        const frontDepthScale = role === 'hair_back' ? 0.16 : 0.1;
        const back = surface - shellLift - (depth * backDepthScale * localEnvelope);
        const front = surface - shellLift + (depth * frontDepthScale * localEnvelope);
        nextZ = zMetrics.size > 0.0001 ? THREE.MathUtils.lerp(back, front, t) : front;
      } else if (mode === 'shell-front' || mode === 'ear') {
        const surface = getHeadSurfaceZ(x, y, context, 'front');
        const back = surface + shellLift - (depth * 0.12 * localEnvelope);
        const front = surface + shellLift + (depth * 0.88 * localEnvelope);
        nextZ = zMetrics.size > 0.0001 ? THREE.MathUtils.lerp(back, front, t) : front;
      } else {
        const back = offset - (depth * 0.5 * localEnvelope);
        const front = offset + (depth * 0.5 * localEnvelope);
        nextZ = zMetrics.size > 0.0001 ? THREE.MathUtils.lerp(back, front, t) : front;
      }

      position.setZ(vertexIndex, nextZ);
    }

    position.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeVertexNormals();
  });

  return true;
}

// Gives older humanoid templates the bones and names of the standard rig.
import * as THREE from 'three';

const HUMANOID_FACING_TOKENS = [
  'hero',
  'knight',
  'archer',
  'mage',
  'guard',
  'merchant',
  'villager',
  'bomber',
  'sage',
  'princess',
  'ranger',
  'dragoon',
  'revenant',
  'swordsman',
  'psx_humanoid',
  'humanoid_mold',
  'skeleton',
];

const EXCLUDED_HUMANOID_NORMALIZATION_IDS = new Set([
  'knight_horse',
]);

const LEGACY_HUMANOID_IDS = new Set([
  'hero',
  'knight',
  'archer',
  'mage',
  'guard',
  'merchant',
  'villager',
  'skeleton',
  'star_ranger',
]);

const HUMANOID_NODE_ALIASES = Object.freeze({
  torso: Object.freeze(['TORSO', 'BODY', 'UPPER_BODY', 'TORSO_VISUAL']),
  head: Object.freeze(['HEAD']),
  leftArmUpper: Object.freeze(['LEFT_ARM_UPPER', 'ARM_L_UPPER', 'LEFT_ARM', 'ARM_L']),
  rightArmUpper: Object.freeze(['RIGHT_ARM_UPPER', 'ARM_R_UPPER', 'RIGHT_ARM', 'ARM_R']),
  leftArmLower: Object.freeze(['LEFT_ARM_LOWER', 'ARM_L_LOWER', 'LEFT_FOREARM', 'FOREARM_L']),
  rightArmLower: Object.freeze(['RIGHT_ARM_LOWER', 'ARM_R_LOWER', 'RIGHT_FOREARM', 'FOREARM_R']),
  leftHand: Object.freeze(['LEFT_HAND', 'HAND_L', 'HAND_LEFT']),
  rightHand: Object.freeze(['RIGHT_HAND', 'HAND_R', 'HAND_RIGHT']),
  leftLegUpper: Object.freeze(['LEFT_LEG_THIGH', 'LEG_L_UPPER', 'LEFT_LEG', 'LEG_L', 'LEFT_THIGH']),
  rightLegUpper: Object.freeze(['RIGHT_LEG_THIGH', 'LEG_R_UPPER', 'RIGHT_LEG', 'LEG_R', 'RIGHT_THIGH']),
  leftLegLower: Object.freeze(['LEFT_LEG_SHIN', 'LEG_L_LOWER', 'LEFT_SHIN', 'SHIN_L']),
  rightLegLower: Object.freeze(['RIGHT_LEG_SHIN', 'LEG_R_LOWER', 'RIGHT_SHIN', 'SHIN_R']),
  leftFoot: Object.freeze(['LEFT_FOOT', 'FOOT_L', 'LEFT_BOOT', 'LEFT_SHOE']),
  rightFoot: Object.freeze(['RIGHT_FOOT', 'FOOT_R', 'RIGHT_BOOT', 'RIGHT_SHOE']),
  pelvis: Object.freeze(['PELVIS', 'HIPS', 'HIP', 'WAIST']),
  chest: Object.freeze(['CHEST']),
  neck: Object.freeze(['NECK']),
  clavicleL: Object.freeze(['CLAVICLE_L', 'LEFT_CLAVICLE', 'SHOULDER_L', 'LEFT_SHOULDER', 'PAULDRON_L']),
  clavicleR: Object.freeze(['CLAVICLE_R', 'RIGHT_CLAVICLE', 'SHOULDER_R', 'RIGHT_SHOULDER', 'PAULDRON_R']),
});

const HUMANOID_STANDARD_BONE_PARENTS = Object.freeze({
  Hips: null,
  Spine: 'Hips',
  Neck: 'Spine',
  Head: 'Neck',
  Left_Shoulder: 'Spine',
  Left_Upper_Arm: 'Left_Shoulder',
  Left_Lower_Arm: 'Left_Upper_Arm',
  Left_Hand: 'Left_Lower_Arm',
  Right_Shoulder: 'Spine',
  Right_Upper_Arm: 'Right_Shoulder',
  Right_Lower_Arm: 'Right_Upper_Arm',
  Right_Hand: 'Right_Lower_Arm',
  Left_Upper_Leg: 'Hips',
  Left_Lower_Leg: 'Left_Upper_Leg',
  Left_Foot: 'Left_Lower_Leg',
  Right_Upper_Leg: 'Hips',
  Right_Lower_Leg: 'Right_Upper_Leg',
  Right_Foot: 'Right_Lower_Leg',
});

function normalizeNodeName(name) {
  return String(name || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function buildNamedNodeLookup(group) {
  const lookup = new Map();
  group?.traverse((node) => {
    const nodeName = String(node?.userData?.name || node?.name || '').trim();
    if (!nodeName) return;
    const normalized = normalizeNodeName(nodeName);
    if (normalized && !lookup.has(normalized)) {
      lookup.set(normalized, node);
    }
  });
  return lookup;
}

function findNodeByAliases(lookup, aliases = []) {
  for (const alias of aliases) {
    const node = lookup.get(normalizeNodeName(alias));
    if (node) return node;
  }
  return null;
}

function getNodeWorldBox(node) {
  if (!node) return null;
  node.updateWorldMatrix(true, false);
  const meshNodes = node.isMesh ? [node] : node.children.filter((child) => child?.isMesh);
  if (!meshNodes.length) return null;

  const box = new THREE.Box3();
  const nextBox = new THREE.Box3();
  let hasBounds = false;

  meshNodes.forEach((meshNode) => {
    nextBox.setFromObject(meshNode);
    if (nextBox.isEmpty()) return;
    if (!hasBounds) {
      box.copy(nextBox);
      hasBounds = true;
      return;
    }
    box.union(nextBox);
  });

  return hasBounds ? box : null;
}

function getNodeWorldPosition(node, fallback = null) {
  if (!node) return fallback ? fallback.clone() : null;
  const position = new THREE.Vector3();
  node.getWorldPosition(position);
  return position;
}

function computeAverageVector(vectors = [], fallback = new THREE.Vector3()) {
  const valid = vectors.filter(Boolean);
  if (valid.length === 0) return fallback.clone();
  const sum = valid.reduce((acc, value) => acc.add(value), new THREE.Vector3());
  return sum.multiplyScalar(1 / valid.length);
}

function reparentNodePreserveWorld(node, newParent) {
  if (!node || !newParent || node === newParent || node.parent === newParent) return;
  node.updateWorldMatrix(true, true);
  newParent.updateWorldMatrix(true, true);

  const worldMatrix = node.matrixWorld.clone();
  node.parent?.remove(node);
  newParent.add(node);

  const localMatrix = new THREE.Matrix4()
    .copy(newParent.matrixWorld)
    .invert()
    .multiply(worldMatrix);
  localMatrix.decompose(node.position, node.quaternion, node.scale);
}

function createLabelPivot(parent, name, worldPosition) {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.userData.name = name;
  pivot.userData.isPivot = true;
  pivot.userData.geometryType = 'label';
  pivot.userData.geometryParams = {};
  parent.add(pivot);
  parent.updateWorldMatrix(true, true);
  pivot.position.copy(parent.worldToLocal(worldPosition.clone()));
  return pivot;
}

function ensurePivotNode(group, lookup, name, parent, worldPosition) {
  const normalizedName = normalizeNodeName(name);
  let node = lookup.get(normalizedName) || null;
  if (!node) {
    node = createLabelPivot(parent, name, worldPosition);
    lookup.set(normalizedName, node);
    return node;
  }
  if (parent && node.parent !== parent) {
    reparentNodePreserveWorld(node, parent);
  }
  return node;
}

function mergeUniqueNames(...lists) {
  const merged = [];
  const seen = new Set();
  lists.flat().forEach((name) => {
    const normalized = normalizeNodeName(name);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    merged.push(name);
  });
  return merged;
}

function convertNodeWorldPositionToGroupSpace(group, node) {
  if (!group || !node) return null;
  const worldPosition = getNodeWorldPosition(node, new THREE.Vector3());
  return worldPosition ? group.worldToLocal(worldPosition) : null;
}

function normalizeLegacyHumanoidPositionTrack(track, group, lookup) {
  if (track?.property !== 'position' || !Array.isArray(track.keyframes) || track.keyframes.length === 0) {
    return track;
  }

  const targetNode = lookup.get(normalizeNodeName(track.target)) || null;
  const parentNode = targetNode?.parent || null;
  if (!targetNode || !parentNode || parentNode === group || !parentNode.userData?.isPivot) {
    return track;
  }

  const firstValue = track.keyframes[0]?.value;
  if (!Array.isArray(firstValue) || firstValue.length < 3) {
    return track;
  }

  const firstVector = new THREE.Vector3(firstValue[0] ?? 0, firstValue[1] ?? 0, firstValue[2] ?? 0);
  const localRest = targetNode.position.clone();
  const rootSpaceRest = convertNodeWorldPositionToGroupSpace(group, targetNode);
  const parentRootSpace = convertNodeWorldPositionToGroupSpace(group, parentNode);
  if (!rootSpaceRest || !parentRootSpace) {
    return track;
  }

  const distanceToLocalRest = firstVector.distanceTo(localRest);
  const distanceToRootSpaceRest = firstVector.distanceTo(rootSpaceRest);
  if (!(distanceToRootSpaceRest + 1e-4 < distanceToLocalRest)) {
    return track;
  }

  return {
    ...track,
    keyframes: track.keyframes.map((keyframe) => ({
      ...keyframe,
      value: [
        (keyframe.value?.[0] ?? 0) - parentRootSpace.x,
        (keyframe.value?.[1] ?? 0) - parentRootSpace.y,
        (keyframe.value?.[2] ?? 0) - parentRootSpace.z,
      ],
    })),
  };
}

export function normalizeLegacyHumanoidAnimations(group) {
  if (group.userData?.archetype !== 'HUMANOID' || group.userData?.humanoidRigMode !== 'explicit') {
    return;
  }
  if (!Array.isArray(group.userData.animations) || group.userData.animations.length === 0) {
    return;
  }

  group.updateWorldMatrix(true, true);
  const lookup = buildNamedNodeLookup(group);
  group.userData.animations = group.userData.animations.map((animationDef) => {
    if (!animationDef || !Array.isArray(animationDef.tracks) || animationDef.tracks.length === 0) {
      return animationDef;
    }

    let changed = false;
    const tracks = animationDef.tracks.map((track) => {
      const normalizedTrack = normalizeLegacyHumanoidPositionTrack(track, group, lookup);
      if (normalizedTrack !== track) {
        changed = true;
      }
      return normalizedTrack;
    });

    return changed ? { ...animationDef, tracks } : animationDef;
  });
}

function inferHumanoidAnimationProfile(templateId) {
  const id = String(templateId || '').toLowerCase();
  if (id.includes('archer')) return 'HUMANOID_ARCHER';
  if (id.includes('villager') || id.includes('merchant') || id.includes('mage') || id.includes('sage')) {
    return 'HUMANOID_AVATAR_BASE';
  }
  return 'HUMANOID_SWORDSMAN';
}

function shouldNormalizeHumanoidRig(def, userData = {}) {
  const id = String(def?.id || '').toLowerCase();
  if (!id || EXCLUDED_HUMANOID_NORMALIZATION_IDS.has(id)) {
    return false;
  }

  const archetype = String(userData?.archetype || def?._archetypeMeta?.archetype || '').toUpperCase();
  const skeletonId = String(userData?.skeletonId || def?._archetypeMeta?.skeletonId || '').toUpperCase();

  if (skeletonId === 'HUMANOID_CAPTURE') {
    return false;
  }
  if (skeletonId === 'HUMANOID_STANDARD') {
    return true;
  }
  if (LEGACY_HUMANOID_IDS.has(id)) {
    return true;
  }
  if (archetype === 'HUMANOID') {
    return true;
  }
  return skeletonId === 'HUMANOID_DEFAULT';
}

function collectHumanoidAnchors(lookup) {
  return {
    torso: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.torso),
    head: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.head),
    leftArmUpper: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.leftArmUpper),
    rightArmUpper: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.rightArmUpper),
    leftArmLower: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.leftArmLower),
    rightArmLower: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.rightArmLower),
    leftHand: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.leftHand),
    rightHand: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.rightHand),
    leftLegUpper: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.leftLegUpper),
    rightLegUpper: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.rightLegUpper),
    leftLegLower: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.leftLegLower),
    rightLegLower: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.rightLegLower),
    leftFoot: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.leftFoot),
    rightFoot: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.rightFoot),
    pelvis: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.pelvis),
    chest: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.chest),
    neck: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.neck),
    clavicleL: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.clavicleL),
    clavicleR: findNodeByAliases(lookup, HUMANOID_NODE_ALIASES.clavicleR),
  };
}

function getNamedAncestorWithinGroup(group, node) {
  let parent = node?.parent || null;
  while (parent && parent !== group) {
    const parentName = String(parent?.userData?.name || parent?.name || '').trim();
    if (parentName) {
      return normalizeNodeName(parentName);
    }
    parent = parent.parent;
  }
  return null;
}

function findExactNamedNode(group, name) {
  let match = null;
  group?.traverse((node) => {
    if (match) return;
    const nodeName = String(node?.userData?.name || node?.name || '').trim();
    if (nodeName === name) match = node;
  });
  return match;
}

function getExactNamedParentWithinGroup(group, node) {
  const parent = node?.parent || null;
  if (!parent || parent === group) return null;
  return String(parent?.userData?.name || parent?.name || '').trim() || null;
}

function hasExplicitStandardHumanoidRig(group) {
  return Object.entries(HUMANOID_STANDARD_BONE_PARENTS).every(([boneName, parentName]) => {
    const node = findExactNamedNode(group, boneName);
    if (!node) return false;
    return getExactNamedParentWithinGroup(group, node) === parentName;
  });
}

function isHumanoidAnchorParent(group, node, expectedParentName) {
  if (!node || !expectedParentName) return false;
  return getNamedAncestorWithinGroup(group, node) === normalizeNodeName(expectedParentName);
}

function hasExplicitHumanoidRig(group, anchors) {
  const requiredAnchors = [
    anchors.pelvis,
    anchors.torso,
    anchors.chest,
    anchors.neck,
    anchors.head,
    anchors.clavicleL,
    anchors.clavicleR,
    anchors.leftArmUpper,
    anchors.rightArmUpper,
    anchors.leftLegUpper,
    anchors.rightLegUpper,
  ];

  if (requiredAnchors.some((node) => !node)) {
    return false;
  }

  return isHumanoidAnchorParent(group, anchors.torso, 'PELVIS')
    && ['PELVIS', 'TORSO'].includes(getNamedAncestorWithinGroup(group, anchors.chest))
    && isHumanoidAnchorParent(group, anchors.neck, 'CHEST')
    && isHumanoidAnchorParent(group, anchors.head, 'NECK')
    && isHumanoidAnchorParent(group, anchors.clavicleL, 'CHEST')
    && isHumanoidAnchorParent(group, anchors.clavicleR, 'CHEST')
    && isHumanoidAnchorParent(group, anchors.leftArmUpper, 'CLAVICLE_L')
    && isHumanoidAnchorParent(group, anchors.rightArmUpper, 'CLAVICLE_R')
    && isHumanoidAnchorParent(group, anchors.leftLegUpper, 'PELVIS')
    && isHumanoidAnchorParent(group, anchors.rightLegUpper, 'PELVIS');
}

function updateHumanoidSlotMap(group, anchors) {
  const slotMap = group.userData.slotMap || {};
  const existing = slotMap;

  const torsoNodeName = anchors.torso?.userData?.name || anchors.torso?.name || 'TORSO';
  slotMap.HEAD = mergeUniqueNames(
    ['HEAD'],
    existing.HEAD || []
  );
  slotMap.TORSO = mergeUniqueNames(
    [torsoNodeName, 'PELVIS', 'CHEST', 'NECK'],
    existing.TORSO || []
  );
  slotMap.ARM_L = mergeUniqueNames(
    [
      anchors.leftArmUpper?.userData?.name || anchors.leftArmUpper?.name,
      anchors.leftArmLower?.userData?.name || anchors.leftArmLower?.name,
      anchors.leftHand?.userData?.name || anchors.leftHand?.name,
      'CLAVICLE_L',
    ],
    existing.ARM_L || []
  );
  slotMap.ARM_R = mergeUniqueNames(
    [
      anchors.rightArmUpper?.userData?.name || anchors.rightArmUpper?.name,
      anchors.rightArmLower?.userData?.name || anchors.rightArmLower?.name,
      anchors.rightHand?.userData?.name || anchors.rightHand?.name,
      'CLAVICLE_R',
    ],
    existing.ARM_R || []
  );
  slotMap.LEG_L = mergeUniqueNames(
    [
      anchors.leftLegUpper?.userData?.name || anchors.leftLegUpper?.name,
      anchors.leftLegLower?.userData?.name || anchors.leftLegLower?.name,
      anchors.leftFoot?.userData?.name || anchors.leftFoot?.name,
    ],
    existing.LEG_L || []
  );
  slotMap.LEG_R = mergeUniqueNames(
    [
      anchors.rightLegUpper?.userData?.name || anchors.rightLegUpper?.name,
      anchors.rightLegLower?.userData?.name || anchors.rightLegLower?.name,
      anchors.rightFoot?.userData?.name || anchors.rightFoot?.name,
    ],
    existing.LEG_R || []
  );
  group.userData.slotMap = slotMap;
}

export function normalizeHumanoidTemplateGroup(group, def) {
  if (!shouldNormalizeHumanoidRig(def, group.userData)) return;

  group.userData.archetype = 'HUMANOID';
  if (!group.userData.skeletonId) {
    group.userData.skeletonId = 'HUMANOID_DEFAULT';
  }
  if (!group.userData.animationProfile) {
    group.userData.animationProfile = inferHumanoidAnimationProfile(def?.id);
  }
  if (!group.userData.slotMap) {
    group.userData.slotMap = {};
  }

  if (String(group.userData.skeletonId || '').toUpperCase() === 'HUMANOID_STANDARD' && hasExplicitStandardHumanoidRig(group)) {
    group.userData.syntheticHumanoidPivots = [];
    group.userData.humanoidRigMode = 'standard';
    return;
  }

  group.updateWorldMatrix(true, true);
  const lookup = buildNamedNodeLookup(group);
  const anchors = collectHumanoidAnchors(lookup);
  updateHumanoidSlotMap(group, anchors);

  if (hasExplicitHumanoidRig(group, anchors)) {
    group.userData.syntheticHumanoidPivots = [];
    group.userData.humanoidRigMode = 'explicit';
    return;
  }

  if (!anchors.torso || !anchors.head || !anchors.leftArmUpper || !anchors.rightArmUpper || !anchors.leftLegUpper || !anchors.rightLegUpper) {
    return;
  }

  const torsoBox = getNodeWorldBox(anchors.torso);
  const headBox = getNodeWorldBox(anchors.head);
  const leftArmBox = getNodeWorldBox(anchors.leftArmUpper);
  const rightArmBox = getNodeWorldBox(anchors.rightArmUpper);
  const leftLegBox = getNodeWorldBox(anchors.leftLegUpper);
  const rightLegBox = getNodeWorldBox(anchors.rightLegUpper);

  const torsoWorldPos = getNodeWorldPosition(anchors.torso, new THREE.Vector3());
  const headWorldPos = getNodeWorldPosition(anchors.head, torsoWorldPos);
  const leftShoulderWorldPos = getNodeWorldPosition(anchors.leftArmUpper, torsoWorldPos);
  const rightShoulderWorldPos = getNodeWorldPosition(anchors.rightArmUpper, torsoWorldPos);
  const leftHipWorldPos = getNodeWorldPosition(anchors.leftLegUpper, torsoWorldPos);
  const rightHipWorldPos = getNodeWorldPosition(anchors.rightLegUpper, torsoWorldPos);
  const torsoCenterWorldPos = torsoBox
    ? new THREE.Vector3(
        (torsoBox.min.x + torsoBox.max.x) * 0.5,
        (torsoBox.min.y + torsoBox.max.y) * 0.5,
        (torsoBox.min.z + torsoBox.max.z) * 0.5
      )
    : torsoWorldPos.clone();
  const shoulderCenterWorldPos = computeAverageVector(
    [leftShoulderWorldPos, rightShoulderWorldPos],
    torsoCenterWorldPos
  );
  const torsoTopY = torsoBox ? torsoBox.max.y : torsoWorldPos.y;
  const headBaseY = headBox ? headBox.min.y : headWorldPos.y;
  const pelvisWorldPos = anchors.pelvis
    ? getNodeWorldPosition(anchors.pelvis, torsoWorldPos)
    : computeAverageVector(
        [
          leftHipWorldPos,
          rightHipWorldPos,
          leftLegBox ? new THREE.Vector3((leftLegBox.min.x + leftLegBox.max.x) * 0.5, leftLegBox.max.y, (leftLegBox.min.z + leftLegBox.max.z) * 0.5) : null,
          rightLegBox ? new THREE.Vector3((rightLegBox.min.x + rightLegBox.max.x) * 0.5, rightLegBox.max.y, (rightLegBox.min.z + rightLegBox.max.z) * 0.5) : null,
        ],
        torsoBox
          ? new THREE.Vector3((torsoBox.min.x + torsoBox.max.x) * 0.5, torsoBox.min.y + ((torsoBox.max.y - torsoBox.min.y) * 0.2), (torsoBox.min.z + torsoBox.max.z) * 0.5)
          : torsoWorldPos
      );

  const chestWorldPos = anchors.chest
    ? getNodeWorldPosition(anchors.chest, torsoWorldPos)
    : (() => {
        let chestY = headBaseY > torsoTopY
          ? THREE.MathUtils.lerp(torsoTopY, headBaseY, 0.35)
          : torsoTopY + 0.12;
        if (shoulderCenterWorldPos && shoulderCenterWorldPos.y > chestY) {
          chestY = Math.min(chestY, shoulderCenterWorldPos.y - 0.08);
        }
        return new THREE.Vector3(
          torsoCenterWorldPos.x,
          chestY,
          torsoCenterWorldPos.z
        );
      })();

  const neckWorldPos = anchors.neck
    ? getNodeWorldPosition(anchors.neck, chestWorldPos)
    : (() => {
        const inferredNeck = chestWorldPos.clone().lerp(headWorldPos, 0.72);
        if (inferredNeck.y <= chestWorldPos.y + 0.08) {
          inferredNeck.y = chestWorldPos.y + 0.18;
        }
        return inferredNeck;
      })();

  const leftClavicleWorldPos = anchors.clavicleL
    ? getNodeWorldPosition(anchors.clavicleL, chestWorldPos)
    : leftShoulderWorldPos
      ? chestWorldPos.clone().lerp(leftShoulderWorldPos, 0.72)
      : new THREE.Vector3(
          chestWorldPos.x - 0.9,
          chestWorldPos.y,
          chestWorldPos.z
        );
  const rightClavicleWorldPos = anchors.clavicleR
    ? getNodeWorldPosition(anchors.clavicleR, chestWorldPos)
    : rightShoulderWorldPos
      ? chestWorldPos.clone().lerp(rightShoulderWorldPos, 0.72)
      : new THREE.Vector3(
          chestWorldPos.x + 0.9,
          chestWorldPos.y,
          chestWorldPos.z
        );

  const pelvis = ensurePivotNode(group, lookup, 'PELVIS', group, pelvisWorldPos);
  const syntheticPivotNames = new Set(group.userData.syntheticHumanoidPivots || []);
  if (!anchors.pelvis) syntheticPivotNames.add('PELVIS');
  reparentNodePreserveWorld(anchors.torso, pelvis);
  reparentNodePreserveWorld(anchors.leftLegUpper, pelvis);
  reparentNodePreserveWorld(anchors.rightLegUpper, pelvis);

  const chestParent = anchors.chest?.parent || pelvis;
  const chest = ensurePivotNode(group, lookup, 'CHEST', chestParent, chestWorldPos);
  if (!anchors.chest && anchors.torso && anchors.torso !== chest) {
    reparentNodePreserveWorld(anchors.torso, chest);
  }

  const neckParent = anchors.neck?.parent || chest;
  const clavicleLParent = anchors.clavicleL?.parent || chest;
  const clavicleRParent = anchors.clavicleR?.parent || chest;
  const neck = ensurePivotNode(group, lookup, 'NECK', neckParent, neckWorldPos);
  const clavicleL = ensurePivotNode(group, lookup, 'CLAVICLE_L', clavicleLParent, leftClavicleWorldPos);
  const clavicleR = ensurePivotNode(group, lookup, 'CLAVICLE_R', clavicleRParent, rightClavicleWorldPos);
  if (!anchors.chest) syntheticPivotNames.add('CHEST');
  if (!anchors.neck) syntheticPivotNames.add('NECK');
  if (!anchors.clavicleL) syntheticPivotNames.add('CLAVICLE_L');
  if (!anchors.clavicleR) syntheticPivotNames.add('CLAVICLE_R');

  reparentNodePreserveWorld(anchors.head, neck);
  reparentNodePreserveWorld(anchors.leftArmUpper, clavicleL);
  reparentNodePreserveWorld(anchors.rightArmUpper, clavicleR);

  const refreshedAnchors = collectHumanoidAnchors(lookup);
  updateHumanoidSlotMap(group, refreshedAnchors);
  group.userData.syntheticHumanoidPivots = Array.from(syntheticPivotNames);
  group.userData.humanoidRigMode = 'normalized';
}

export function shouldApplyHumanoidFacing(def, userData = {}) {
  const id = String(def?.id || '').toLowerCase();
  if (EXCLUDED_HUMANOID_NORMALIZATION_IDS.has(id)) {
    return false;
  }
  const archetype = String(userData?.archetype || def?._archetypeMeta?.archetype || '').toUpperCase();
  const skeletonId = String(userData?.skeletonId || def?._archetypeMeta?.skeletonId || '').toUpperCase();
  // Whole-object props never face like a humanoid; without this, the 'guard'
  // token turns architecture's guard_tower around by 180 degrees.
  if (archetype === 'PROP' || archetype === 'CAR') {
    return false;
  }
  const hasFacingToken = HUMANOID_FACING_TOKENS.some((token) => id.includes(token));

  if (hasFacingToken) {
    return true;
  }

  if (archetype === 'HUMANOID') {
    return true;
  }

  if (skeletonId !== 'HUMANOID_DEFAULT' && skeletonId !== 'HUMANOID_STANDARD') {
    return false;
  }

  return false;
}

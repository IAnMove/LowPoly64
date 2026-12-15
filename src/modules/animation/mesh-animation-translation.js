const BONE_TARGET_ALIASES = Object.freeze({
  PELVIS: Object.freeze([
    'HIPS',
    'HIP',
    'WAIST',
    'PELVIS_CENTER',
    'BODY_LOWER',
  ]),
  SPINE: Object.freeze([
    'TORSO',
    'BODY',
    'UPPER_BODY',
    'UPPER_TORSO',
    'CHEST',
    'CHEST_CORE',
  ]),
  CHEST: Object.freeze([
    'SPINE',
    'TORSO',
    'BODY',
    'UPPER_BODY',
    'UPPER_TORSO',
    'CHEST_CORE',
  ]),
  NECK: Object.freeze([
    'COLLAR',
    'NECK_BASE',
    'THROAT',
  ]),
  CLAVICLE_L: Object.freeze([
    'LEFT_SHOULDER',
    'LEFT_CLAVICLE',
    'LEFT_CLAVICLE',
    'CLAVICLE_LEFT',
    'ARM_L_SHOULDER',
    'LEFT_SHOULDER',
    'SHOULDER_L',
    'PAULDRON_L',
  ]),
  ARM_L_UPPER: Object.freeze([
    'LEFT_UPPER_ARM',
    'LEFT_ARM_UPPER',
    'ARM_L',
    'LEFT_ARM',
    'UPPER_ARM_L',
    'L_UPPER_ARM',
  ]),
  ARM_L_LOWER: Object.freeze([
    'LEFT_LOWER_ARM',
    'LEFT_ARM_LOWER',
    'ARM_L_LOWER',
    'ARM_L_FOREARM',
    'LEFT_FOREARM',
    'FOREARM_L',
    'LOWER_ARM_L',
  ]),
  HAND_L: Object.freeze([
    'LEFT_HAND',
    'HAND_LEFT',
    'GLOVE_L',
  ]),
  CLAVICLE_R: Object.freeze([
    'RIGHT_SHOULDER',
    'RIGHT_CLAVICLE',
    'RIGHT_CLAVICLE',
    'CLAVICLE_RIGHT',
    'ARM_R_SHOULDER',
    'RIGHT_SHOULDER',
    'SHOULDER_R',
    'PAULDRON_R',
  ]),
  ARM_R_UPPER: Object.freeze([
    'RIGHT_UPPER_ARM',
    'RIGHT_ARM_UPPER',
    'ARM_R',
    'RIGHT_ARM',
    'UPPER_ARM_R',
    'R_UPPER_ARM',
  ]),
  ARM_R_LOWER: Object.freeze([
    'RIGHT_LOWER_ARM',
    'RIGHT_ARM_LOWER',
    'ARM_R_LOWER',
    'ARM_R_FOREARM',
    'RIGHT_FOREARM',
    'FOREARM_R',
    'LOWER_ARM_R',
  ]),
  HAND_R: Object.freeze([
    'RIGHT_HAND',
    'HAND_RIGHT',
    'GLOVE_R',
  ]),
  LEG_L_UPPER: Object.freeze([
    'LEFT_UPPER_LEG',
    'LEFT_LEG_THIGH',
    'LEG_L',
    'LEFT_LEG',
    'THIGH_L',
    'LEFT_THIGH',
    'UPPER_LEG_L',
  ]),
  LEG_L_LOWER: Object.freeze([
    'LEFT_LOWER_LEG',
    'LEFT_LEG_SHIN',
    'LEG_L_SHIN',
    'LEFT_SHIN',
    'SHIN_L',
    'LOWER_LEG_L',
  ]),
  FOOT_L: Object.freeze([
    'LEFT_FOOT',
    'LEFT_BOOT',
    'LEFT_SHOE',
    'BOOT_L',
    'SHOE_L',
  ]),
  LEG_R_UPPER: Object.freeze([
    'RIGHT_UPPER_LEG',
    'RIGHT_LEG_THIGH',
    'LEG_R',
    'RIGHT_LEG',
    'THIGH_R',
    'RIGHT_THIGH',
    'UPPER_LEG_R',
  ]),
  LEG_R_LOWER: Object.freeze([
    'RIGHT_LOWER_LEG',
    'RIGHT_LEG_SHIN',
    'LEG_R_SHIN',
    'RIGHT_SHIN',
    'SHIN_R',
    'LOWER_LEG_R',
  ]),
  FOOT_R: Object.freeze([
    'RIGHT_FOOT',
    'RIGHT_BOOT',
    'RIGHT_SHOE',
    'BOOT_R',
    'SHOE_R',
  ]),
  Hips: Object.freeze([
    'PELVIS',
    'HIP',
    'WAIST',
    'PELVIS_CENTER',
    'BODY_LOWER',
  ]),
  Spine: Object.freeze([
    'SPINE',
    'CHEST',
    'TORSO',
    'BODY',
    'UPPER_BODY',
    'UPPER_TORSO',
    'CHEST_CORE',
  ]),
  Neck: Object.freeze([
    'NECK',
    'COLLAR',
    'NECK_BASE',
    'THROAT',
  ]),
  Head: Object.freeze([
    'HEAD',
  ]),
  Left_Shoulder: Object.freeze([
    'CLAVICLE_L',
    'LEFT_CLAVICLE',
    'CLAVICLE_LEFT',
    'ARM_L_SHOULDER',
    'LEFT_SHOULDER',
    'SHOULDER_L',
    'PAULDRON_L',
  ]),
  Left_Clavicle: Object.freeze([
    'CLAVICLE_L',
    'LEFT_SHOULDER',
    'SHOULDER_L',
    'PAULDRON_L',
  ]),
  Left_Upper_Arm: Object.freeze([
    'ARM_L_UPPER',
    'LEFT_ARM_UPPER',
    'ARM_L',
    'LEFT_ARM',
    'UPPER_ARM_L',
    'L_UPPER_ARM',
  ]),
  Left_Lower_Arm: Object.freeze([
    'ARM_L_LOWER',
    'LEFT_ARM_LOWER',
    'ARM_L_FOREARM',
    'LEFT_FOREARM',
    'FOREARM_L',
    'LOWER_ARM_L',
  ]),
  Left_Hand: Object.freeze([
    'HAND_L',
    'LEFT_HAND',
    'HAND_LEFT',
    'GLOVE_L',
  ]),
  Right_Shoulder: Object.freeze([
    'CLAVICLE_R',
    'RIGHT_CLAVICLE',
    'CLAVICLE_RIGHT',
    'ARM_R_SHOULDER',
    'RIGHT_SHOULDER',
    'SHOULDER_R',
    'PAULDRON_R',
  ]),
  Right_Clavicle: Object.freeze([
    'CLAVICLE_R',
    'RIGHT_SHOULDER',
    'SHOULDER_R',
    'PAULDRON_R',
  ]),
  Right_Upper_Arm: Object.freeze([
    'ARM_R_UPPER',
    'RIGHT_ARM_UPPER',
    'ARM_R',
    'RIGHT_ARM',
    'UPPER_ARM_R',
    'R_UPPER_ARM',
  ]),
  Right_Lower_Arm: Object.freeze([
    'ARM_R_LOWER',
    'RIGHT_ARM_LOWER',
    'ARM_R_FOREARM',
    'RIGHT_FOREARM',
    'FOREARM_R',
    'LOWER_ARM_R',
  ]),
  Right_Hand: Object.freeze([
    'HAND_R',
    'RIGHT_HAND',
    'HAND_RIGHT',
    'GLOVE_R',
  ]),
  Left_Upper_Leg: Object.freeze([
    'LEG_L_UPPER',
    'LEFT_LEG_THIGH',
    'LEG_L',
    'LEFT_LEG',
    'THIGH_L',
    'LEFT_THIGH',
    'UPPER_LEG_L',
  ]),
  Left_Lower_Leg: Object.freeze([
    'LEG_L_LOWER',
    'LEFT_LEG_SHIN',
    'LEG_L_SHIN',
    'LEFT_SHIN',
    'SHIN_L',
    'LOWER_LEG_L',
  ]),
  Left_Foot: Object.freeze([
    'FOOT_L',
    'LEFT_FOOT',
    'LEFT_BOOT',
    'LEFT_SHOE',
    'BOOT_L',
    'SHOE_L',
  ]),
  Right_Upper_Leg: Object.freeze([
    'LEG_R_UPPER',
    'RIGHT_LEG_THIGH',
    'LEG_R',
    'RIGHT_LEG',
    'THIGH_R',
    'RIGHT_THIGH',
    'UPPER_LEG_R',
  ]),
  Right_Lower_Leg: Object.freeze([
    'LEG_R_LOWER',
    'RIGHT_LEG_SHIN',
    'LEG_R_SHIN',
    'RIGHT_SHIN',
    'SHIN_R',
    'LOWER_LEG_R',
  ]),
  Right_Foot: Object.freeze([
    'FOOT_R',
    'RIGHT_FOOT',
    'RIGHT_BOOT',
    'RIGHT_SHOE',
    'BOOT_R',
    'SHOE_R',
  ]),
});

const BONES_WITHOUT_SLOT_FALLBACK = new Set([
  'CLAVICLE_L',
  'CLAVICLE_R',
]);

export function mergeSlotBindings(...bindingSets) {
  const slotIds = new Set();
  bindingSets.forEach((bindings) => {
    Object.keys(bindings || {}).forEach((slotId) => slotIds.add(slotId));
  });

  return Object.fromEntries([...slotIds].map((slotId) => {
    const merged = [];
    const seen = new Set();
    bindingSets.forEach((bindings) => {
      (bindings?.[slotId] || []).forEach((name) => {
        if (typeof name !== 'string' || !name.trim() || seen.has(name)) return;
        seen.add(name);
        merged.push(name);
      });
    });
    return [slotId, merged];
  }));
}

function findTargetNode(group, targetName) {
  let targetNode = null;
  group.traverse((child) => {
    if (!targetNode && (child.userData?.name === targetName || child.name === targetName)) {
      targetNode = child;
    }
  });
  return targetNode;
}

function normalizeTargetName(name) {
  return String(name || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function buildPieceNameLookup(pieces = []) {
  const exact = new Set();
  const normalized = new Map();

  (pieces || []).forEach((pieceName) => {
    if (!pieceName) return;
    exact.add(pieceName);
    const normalizedName = normalizeTargetName(pieceName);
    if (normalizedName && !normalized.has(normalizedName)) {
      normalized.set(normalizedName, pieceName);
    }
  });

  return { exact, normalized };
}

function resolveBoneTarget(boneName, pieceLookup, defaultTargetName = null) {
  if (pieceLookup.exact.has(boneName)) {
    return { targetName: boneName, quality: 3 };
  }

  const normalizedBoneName = normalizeTargetName(boneName);
  if (normalizedBoneName && pieceLookup.normalized.has(normalizedBoneName)) {
    return { targetName: pieceLookup.normalized.get(normalizedBoneName), quality: 3 };
  }

  const aliases = BONE_TARGET_ALIASES[boneName] || [];
  for (const alias of aliases) {
    const normalizedAlias = normalizeTargetName(alias);
    if (normalizedAlias && pieceLookup.normalized.has(normalizedAlias)) {
      return { targetName: pieceLookup.normalized.get(normalizedAlias), quality: 2 };
    }
  }

  if (BONES_WITHOUT_SLOT_FALLBACK.has(boneName)) {
    return null;
  }

  return defaultTargetName ? { targetName: defaultTargetName, quality: 1 } : null;
}

export function buildBoneToTargetMap(group, slotMap = {}, slotBindings = {}, { wholeGroupSlots = [] } = {}) {
  const map = {};
  const mappingQuality = {};
  const groupTarget = group?.userData?.name || group?.name || 'GROUP';
  const wholeGroupSlotSet = new Set(wholeGroupSlots);
  const archetype = group?.userData?.archetype || null;

  for (const [slotId, boneNames] of Object.entries(slotBindings || {})) {
    const pieces = slotMap?.[slotId] || [];
    const pieceLookup = buildPieceNameLookup(pieces);
    let defaultTargetName = null;
    const wholeObjectSlot = slotId === 'BODY' && (archetype === 'PROP' || archetype === 'CAR');

    if (wholeGroupSlotSet.has(slotId)) {
      defaultTargetName = groupTarget;
    } else if (wholeObjectSlot) {
      // For whole-object props, animating the root group is usually the right default.
      defaultTargetName = groupTarget;
    } else {
      if (pieces.length > 0) defaultTargetName = pieces[0];
    }

    for (const boneName of boneNames || []) {
      // The BODY bone of a whole-object prop is the object itself. A piece that
      // merely happens to be named BODY (a crate's box, a log's trunk) must not
      // capture idle/topple/dance, or that piece moves alone and loses its
      // authored rotation while the rest of the prop stays still.
      const resolved = wholeObjectSlot && boneName === slotId
        ? { targetName: groupTarget, quality: 3 }
        : resolveBoneTarget(boneName, pieceLookup, defaultTargetName);
      if (resolved?.targetName && (mappingQuality[boneName] == null || resolved.quality > mappingQuality[boneName])) {
        map[boneName] = resolved.targetName;
        mappingQuality[boneName] = resolved.quality;
      }
    }
  }

  return map;
}

// Stature adaptation (docs/SKELETON.md): position deltas authored for the
// canonical skeleton are scaled by the ratio between the target rig's hips
// rest height and the skeleton's hips height. Rotations are never adapted.
export function resolveSkeletonPositionScale(skeleton, group, boneToTarget) {
  const bones = skeleton?.bones || [];
  const rootBone = bones.find((bone) => !bone.parent) || bones.find((bone) => bone.name === 'Hips');
  const referenceY = Math.abs(rootBone?.position?.[1] ?? 0);
  if (!referenceY || !group) return 1;
  const targetName = boneToTarget?.[rootBone.name];
  const targetNode = targetName ? findTargetNode(group, targetName) : null;
  if (!targetNode) return 1;
  let heightY = 0;
  let cursor = targetNode;
  while (cursor && cursor !== group) {
    heightY += cursor.position?.y ?? 0;
    cursor = cursor.parent;
  }
  if (cursor !== group) return 1;
  const ratio = Math.abs(heightY) / referenceY;
  if (!Number.isFinite(ratio) || ratio <= 0) return 1;
  return Math.min(4, Math.max(0.2, ratio));
}

export function translateAnimForMesh(animDef, group, boneToTarget, { positionScale = 1 } = {}) {
  const tracks = [];
  // A shared skeleton can bind optional bones that a partial rig never built.
  // Resolve in one traversal so a missing pivot cannot leak into a rotation
  // or scale track, even when its slot still exists in the source model.
  const targets = new Map();
  group.traverse((node) => {
    for (const name of [node.name, node.userData?.name]) {
      if (name && !targets.has(name)) targets.set(name, node);
    }
  });

  for (const track of animDef?.tracks || []) {
    const targetName = boneToTarget?.[track.target];
    if (!targetName) continue;
    const targetNode = targets.get(targetName);
    if (!targetNode) continue;

    if (track.property !== 'position') {
      tracks.push({ ...track, target: targetName });
      continue;
    }

    const rest = track.keyframes?.[0]?.value || [0, 0, 0];
    const base = targetNode.position;
    tracks.push({
      ...track,
      target: targetName,
      keyframes: (track.keyframes || []).map((kf) => ({
        time: kf.time,
        value: [
          base.x + ((kf.value[0] - rest[0]) * positionScale),
          base.y + ((kf.value[1] - rest[1]) * positionScale),
          base.z + ((kf.value[2] - rest[2]) * positionScale),
        ],
      })),
    });
  }

  return tracks.length > 0 ? { ...animDef, tracks } : null;
}

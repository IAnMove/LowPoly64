// Only for the browser tests: a capture without a camera or a video.
import { state } from '../shared/state.js';
import { compileAnimation } from './animation.js';
import { createSkinnedCaptureCharacter, serializeSkinnedCaptureGroup } from './capture-skinned-character.js';
import { cloneRecordedFrame, cloneSerializedPose, reindexRecordedFrames } from './motion-ripper-frame-utils.js';
import { buildSkeletonWorldPositionMap } from './motion-ripper-skeleton-utils.js';
import { buildCapturedSkeletonDefinition } from './motion-ripper-capture-character.js';
import { convertCaptureAnimationToStandardClip } from './motion-ripper-standard-clip.js';
import { vectorToArray } from './motion-ripper-pose-solver.js';
import { getRootTargetName } from './motion-ripper-target-config.js';
import { cloneJsonValue } from './motion-ripper-debug-export.js';
import { session } from './motion-ripper-session.js';
import {
  ui,
  captureAnalysisState,
  ensureUi,
  getMotionGroup,
  buildCaptureAnimationForTargetGroup,
  resetFreezeLowerBodyPreference,
  updateStats,
  resolveCaptureTrackOptions,
  getCanonicalCapturedFrames,
  getSanitizedCaptureFacingMode,
  getCaptureFacingMode,
  getCaptureFacingYaw,
  buildCanonicalAnimationDefinition,
} from './motion-ripper-view.js';

export function __motionRipperHydrateCaptureForTests({
  frames = [],
  freezeLowerBody = null,
  markFreezeAsManual = false,
  captureFacing = null,
  restPose = null,
} = {}) {
  ensureUi();
  session.recordedFrames = reindexRecordedFrames((frames || []).map((frame) => cloneRecordedFrame(frame)));
  session.captureRestPose = restPose
    ? cloneSerializedPose(restPose)
    : (session.recordedFrames[0]?.pose ? cloneSerializedPose(session.recordedFrames[0].pose) : null);
  session.lastSampledAt = session.recordedFrames.length > 0 ? session.recordedFrames[session.recordedFrames.length - 1].time : -Infinity;
  session.latestPosePacket = null;
  session.currentPoseState = null;
  session.rootBaseline = null;
  if (ui.captureFacing) {
    ui.captureFacing.value = typeof captureFacing === 'string' ? getSanitizedCaptureFacingMode(captureFacing) : 'front';
  }
  if (typeof freezeLowerBody === 'boolean' && ui.freezeLowerBody) {
    ui.freezeLowerBody.checked = freezeLowerBody;
    captureAnalysisState.freezeLowerBodyTouched = !!markFreezeAsManual;
  } else {
    resetFreezeLowerBodyPreference();
  }
  updateStats();
}

function findGroupByTemplateId(templateId) {
  const id = String(templateId || '').trim();
  if (!id) return null;
  return state.userObjects?.children?.find((child) => child?.userData?.templateId === id) || null;
}

function getTrackSamples(animDef, predicate) {
  const track = (animDef?.tracks || []).find(predicate);
  return (track?.keyframes || []).map((keyframe) => Array.isArray(keyframe?.value) ? [...keyframe.value] : keyframe?.value);
}

export function __motionRipperInspectCaptureForTests({ targetTemplateId = null, rotationTarget = 'CHEST' } = {}) {
  ensureUi();
  const frames = getCanonicalCapturedFrames();
  const captureTrackOptions = resolveCaptureTrackOptions(frames);
  const canonicalAnimation = frames.length >= 2
    ? buildCanonicalAnimationDefinition(frames, captureTrackOptions)
    : null;
  const standardClip = canonicalAnimation
    ? convertCaptureAnimationToStandardClip(canonicalAnimation, { captureFacingYaw: getCaptureFacingYaw() })
    : null;
  const group = findGroupByTemplateId(targetTemplateId) || session.activeGroup || getMotionGroup();
  const translatedAnimation = canonicalAnimation && group
    ? buildCaptureAnimationForTargetGroup(canonicalAnimation, group)
    : null;
  const rootTargetName = group ? getRootTargetName(group) : null;
  const translatedRootTrack = (translatedAnimation?.tracks || []).find((track) => (
    track.property === 'position'
    && (track.target === rootTargetName || track.target === 'Hips' || track.target === 'PELVIS')
  ));
  return {
    analysis: captureTrackOptions.analysis,
    captureFacing: getCaptureFacingMode(),
    captureFacingYaw: getCaptureFacingYaw(),
    freezeLowerBodyChecked: !!ui.freezeLowerBody?.checked,
    freezeLowerBodyDisabled: !!ui.freezeLowerBody?.disabled,
    badgeVisible: !!ui.bodyModeBadge && !ui.bodyModeBadge.classList.contains('hidden'),
    badgeText: ui.bodyModeBadge?.textContent || '',
    hintText: ui.freezeLowerBodyHint?.textContent || '',
    suppressedCaptureJoints: Array.from(captureTrackOptions.suppressedCaptureJoints),
    canonicalTrackTargets: canonicalAnimation?.tracks?.map((track) => track.target) || [],
    canonicalRootValues: getTrackSamples(canonicalAnimation, (track) => (track.target === 'PELVIS' || track.target === 'ROOT') && track.property === 'position'),
    canonicalRotationValues: getTrackSamples(canonicalAnimation, (track) => track.target === rotationTarget && track.property === 'rotation'),
    standardClipTargets: standardClip?.tracks?.map((track) => track.target) || [],
    standardRootValues: getTrackSamples(standardClip, (track) => track.target === 'Hips' && track.property === 'position'),
    translatedTrackTargets: translatedAnimation?.tracks?.map((track) => track.target) || [],
    translatedRootTarget: translatedRootTrack?.target || null,
    translatedRootValues: (translatedRootTrack?.keyframes || []).map((keyframe) => (
      Array.isArray(keyframe?.value) ? [...keyframe.value] : keyframe?.value
    )),
  };
}

export function __motionRipperBuildSkinnedCaptureCharacterForTests({
  frames = [],
  freezeLowerBody = null,
  markFreezeAsManual = false,
  captureFacing = 'front',
  restPose = null,
} = {}) {
  __motionRipperHydrateCaptureForTests({
    frames,
    freezeLowerBody,
    markFreezeAsManual,
    captureFacing,
    restPose,
  });

  const canonicalFrames = getCanonicalCapturedFrames();
  const captureTrackOptions = resolveCaptureTrackOptions(canonicalFrames);
  const sourceSkeleton = buildCapturedSkeletonDefinition(canonicalFrames, {
    captureFacingMode: getCaptureFacingMode(),
  });
  const canonicalAnimation = canonicalFrames.length >= 2
    ? buildCanonicalAnimationDefinition(canonicalFrames, captureTrackOptions)
    : null;
  const group = createSkinnedCaptureCharacter(sourceSkeleton, {
    name: 'Test Skinned Human',
    templateId: 'motion_ripper_skinned_test',
  });
  const sourceSkeletonWorldPositions = Object.fromEntries(
    Array.from(buildSkeletonWorldPositionMap(sourceSkeleton).entries()).map(([boneName, vector]) => [
      boneName,
      vectorToArray(vector),
    ])
  );
  const translatedAnimation = canonicalAnimation
    ? buildCaptureAnimationForTargetGroup(canonicalAnimation, group)
    : null;

  if (translatedAnimation) {
    group.userData.animations = [translatedAnimation];
    group.userData.animationClips = [compileAnimation(translatedAnimation, group)].filter(Boolean);
  }

  let mesh = null;
  group.traverse((node) => {
    if (!mesh && node?.isSkinnedMesh) {
      mesh = node;
    }
  });

  return {
    skeletonId: group.userData?.skeletonId || null,
    humanoidRigMode: group.userData?.humanoidRigMode || null,
    generatedFrom: group.userData?.motionRipperGenerated?.generatedFrom || null,
    hasSkinnedMesh: !!mesh,
    skinnedMeshName: mesh?.name || null,
    boneNames: mesh?.skeleton?.bones?.map((bone) => bone.name) || [],
    boneWorldPositions: cloneJsonValue(group.userData?.captureSkinned?.boneWorldPositions || {}),
    sourceSkeletonWorldPositions: cloneJsonValue(sourceSkeletonWorldPositions),
    skinIndexItemSize: mesh?.geometry?.getAttribute?.('skinIndex')?.itemSize || null,
    skinWeightItemSize: mesh?.geometry?.getAttribute?.('skinWeight')?.itemSize || null,
    vertexCount: mesh?.geometry?.getAttribute?.('position')?.count || 0,
    trackTargets: translatedAnimation?.tracks?.map((track) => track.target) || [],
    rootValues: getTrackSamples(translatedAnimation, (track) => (track.target === 'PELVIS' || track.target === 'ROOT') && track.property === 'position'),
    canonicalRootValues: getTrackSamples(canonicalAnimation, (track) => (track.target === 'PELVIS' || track.target === 'ROOT') && track.property === 'position'),
    constraints: cloneJsonValue(translatedAnimation?.constraints || canonicalAnimation?.constraints || null),
    legUpperRotationValues: getTrackSamples(translatedAnimation, (track) => track.target === 'LEG_R_UPPER' && track.property === 'rotation'),
    armUpperRotationValues: getTrackSamples(translatedAnimation, (track) => track.target === 'ARM_R_UPPER' && track.property === 'rotation'),
    footRotationValues: getTrackSamples(translatedAnimation, (track) => track.target === 'FOOT_R' && track.property === 'rotation'),
    clipCount: group.userData?.animationClips?.length || 0,
    serializedType: serializeSkinnedCaptureGroup(group)?.type || null,
  };
}

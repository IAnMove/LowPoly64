// The capture window: its controls, its messages and its three previews.
import { state } from '../shared/state.js';
import { t, say } from '../shared/i18n.js';
import { buildSkinnedCaptureAnimationDefinition, isSkinnedCaptureGroup } from './capture-skinned-character.js';
import {
  analyzeCaptureCoverage,
  resolveCaptureTrackOptions as resolveBaseCaptureTrackOptions,
} from './motion-ripper-capture-analysis.js';
import { createMotionRipperOverlayController } from './motion-ripper-overlay-interactions.js';
import {
  clearMotionRipperOverlay,
  drawMotionRipperOverlayView,
  resizeMotionRipperOverlayCanvas,
  setMotionRipperStatus,
} from './motion-ripper-overlay-view.js';
import { createMotionRipperLocalVideoControls } from './motion-ripper-local-video-controls.js';
import { buildCanonicalCaptureAnimationDefinition } from './motion-ripper-canonical-animation.js';
import { convertCaptureAnimationToStandardClip } from './motion-ripper-standard-clip.js';
import { getSkeletonById } from './skeleton-registry.js';
import {
  buildBoneToTargetMap,
  mergeSlotBindings,
  resolveSkeletonPositionScale,
  translateAnimForMesh,
} from './mesh-animation-translation.js';
import { computePoseFromLandmarks, computeRootPositionFromLandmarks, isReliableLandmark } from './motion-ripper-pose-solver.js';
import { resolveCaptureTargetConfig, resolveImportEligibility } from './motion-ripper-target-config.js';
import {
  ensureAnimationName as ensureCaptureAnimationName,
  getRecordingElapsedSeconds as getCaptureRecordingElapsedSeconds,
  resetFreezeLowerBodyPreference as resetCaptureFreezeLowerBodyPreference,
  setGeneratedAnimationName as setGeneratedCaptureAnimationName,
  updateRecordingUi as updateCaptureRecordingUi,
  updateSmoothingLabel as updateCaptureSmoothingLabel,
  updateStatsUi,
  updateTrackingUi as updateCaptureTrackingUi,
} from './motion-ripper-capture-ui.js';
import { getCanonicalCapturedFrames as getCanonicalFramesFromRecordedFrames } from './motion-ripper-recorded-frames.js';
import { createMotionRipperPreviewController } from './motion-ripper-preview-controller.js';
import { CAPTURE_FACING_YAWS } from './motion-ripper-constants.js';
import { session } from './motion-ripper-session.js';

export const ui = {};

export const captureAnalysisState = {
  analysis: null,
  freezeLowerBodyTouched: false,
};

export const previewState = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  model: null,
  mixer: null,
  action: null,
  rigRenderer: null,
  rigScene: null,
  rigCamera: null,
  rigControls: null,
  rigModel: null,
  rigMixer: null,
  rigAction: null,
  rigHelperGroup: null,
  rigJointMeshes: {},
  rigLines: [],
  capturedRenderer: null,
  capturedScene: null,
  capturedCamera: null,
  capturedControls: null,
  capturedHelperGroup: null,
  capturedJointMeshes: {},
  capturedLines: [],
  capturedFrames: [],
  resolvedFrames: [],
  targetMap: null,
  suppressedBones: null,
  rigNodeLookup: null,
  clip: null,
  frameTimes: [],
  currentFrameIndex: 0,
  totalFrameCount: 0,
  frameId: 0,
  lastRenderAt: 0,
  playing: false,
  needsRender: false,
  cameraAdjusted: false,
  suppressControlSync: false,
  syncReferenceTarget: null,
};

export const captureCropState = {
  region: null,
  draftRegion: null,
  selecting: false,
  dragging: false,
  anchor: null,
  overlayBound: false,
  processingCanvas: null,
  processingContext: null,
};

export const frameEditState = {
  active: false,
  frameIndex: -1,
  frameKey: null,
  originalFrame: null,
  workingFrame: null,
  draggingLandmarkIndex: -1,
};

export function ensureUi() {
  ui.modal = document.getElementById('motion-ripper-modal');
  ui.video = document.getElementById('motion-ripper-video');
  ui.overlay = document.getElementById('motion-ripper-overlay');
  ui.shareBtn = document.getElementById('motion-ripper-share-btn');
  ui.stopShareBtn = document.getElementById('motion-ripper-stop-share-btn');
  ui.localVideoInput = document.getElementById('motion-ripper-local-video-input');
  ui.clearLocalVideoBtn = document.getElementById('motion-ripper-clear-local-video-btn');
  ui.localVideoTime = document.getElementById('motion-ripper-local-video-time');
  ui.localVideoFps = document.getElementById('motion-ripper-local-video-fps');
  ui.localVideoSpeedButtons = Array.from(document.querySelectorAll('[data-motion-ripper-local-video-speed]'));
  ui.neutralBtn = document.getElementById('motion-ripper-neutral-btn');
  ui.selectAreaBtn = document.getElementById('motion-ripper-select-area-btn');
  ui.resetAreaBtn = document.getElementById('motion-ripper-reset-area-btn');
  ui.areaLabel = document.getElementById('motion-ripper-area-label');
  ui.editFrameBtn = document.getElementById('motion-ripper-edit-frame-btn');
  ui.editToolbar = document.getElementById('motion-ripper-edit-toolbar');
  ui.editCancelBtn = document.getElementById('motion-ripper-edit-cancel-btn');
  ui.editSaveBtn = document.getElementById('motion-ripper-edit-save-btn');
  ui.editStatus = document.getElementById('motion-ripper-edit-status');
  ui.recordBtn = document.getElementById('motion-ripper-record-btn');
  ui.clearBtn = document.getElementById('motion-ripper-clear-btn');
  ui.importBtn = document.getElementById('motion-ripper-import-btn');
  ui.createCharacterBtn = document.getElementById('motion-ripper-create-character-btn');
  ui.exportDebugBtn = document.getElementById('motion-ripper-export-debug-btn');
  ui.nameInput = document.getElementById('motion-ripper-name');
  ui.sampleRate = document.getElementById('motion-ripper-sample-rate');
  ui.smoothing = document.getElementById('motion-ripper-smoothing');
  ui.smoothingValue = document.getElementById('motion-ripper-smoothing-value');
  ui.rootMotion = document.getElementById('motion-ripper-root-motion');
  ui.captureFacing = document.getElementById('motion-ripper-capture-facing');
  ui.captureFacingHint = document.getElementById('motion-ripper-capture-facing-hint');
  ui.freezeLowerBody = document.getElementById('motion-ripper-freeze-lower-body');
  ui.freezeLowerBodyHint = document.getElementById('motion-ripper-freeze-lower-body-hint');
  ui.bodyModeBadge = document.getElementById('motion-ripper-body-mode-badge');
  ui.recordingBadge = document.getElementById('motion-ripper-recording-badge');
  ui.trackedState = document.getElementById('motion-ripper-tracked-state');
  ui.confidenceValue = document.getElementById('motion-ripper-confidence-value');
  ui.frameCount = document.getElementById('motion-ripper-frame-count');
  ui.durationValue = document.getElementById('motion-ripper-duration-value');
  ui.statusText = document.getElementById('motion-ripper-status-text');
  ui.targetLabel = document.getElementById('motion-ripper-target-label');
  ui.previewStage = document.getElementById('motion-ripper-preview-stage');
  ui.previewModelStage = document.getElementById('motion-ripper-preview-model-stage');
  ui.previewModelCanvas = document.getElementById('motion-ripper-preview-model-canvas');
  ui.previewRigStage = document.getElementById('motion-ripper-preview-rig-stage');
  ui.previewRigCanvas = document.getElementById('motion-ripper-preview-rig-canvas');
  ui.previewCapturedStage = document.getElementById('motion-ripper-preview-captured-stage');
  ui.previewCapturedCanvas = document.getElementById('motion-ripper-preview-captured-canvas');
  ui.previewEmpty = document.getElementById('motion-ripper-preview-empty');
  ui.previewStatus = document.getElementById('motion-ripper-preview-status');
  ui.previewToggleBtn = document.getElementById('motion-ripper-preview-toggle-btn');
  ui.previewFrameCurrent = document.getElementById('motion-ripper-preview-frame-current');
  ui.previewFrameTotal = document.getElementById('motion-ripper-preview-frame-total');
  ui.previewSpeed = document.getElementById('motion-ripper-preview-speed');
  ui.previewImportSpeed = document.getElementById('motion-ripper-preview-import-speed');
  ui.previewPrevFrameBtn = document.getElementById('motion-ripper-prev-frame-btn');
  ui.previewNextFrameBtn = document.getElementById('motion-ripper-next-frame-btn');
  ui.previewDeleteFrameBtn = document.getElementById('motion-ripper-delete-frame-btn');
  ui.previewRepairFrameBtn = document.getElementById('motion-ripper-repair-frame-btn');
  if (ui.freezeLowerBody && !ui.freezeLowerBody.dataset.bound) {
    ui.freezeLowerBody.addEventListener('change', () => {
      captureAnalysisState.freezeLowerBodyTouched = true;
      updateStats();
      refreshCapturePreview({ autoPlay: previewState.playing });
    });
    ui.freezeLowerBody.dataset.bound = 'true';
  }
  if (ui.captureFacing && !ui.captureFacing.dataset.bound) {
    ui.captureFacing.addEventListener('change', () => {
      refreshCapturePreview({ autoPlay: previewState.playing });
    });
    ui.captureFacing.dataset.bound = 'true';
  }
  bindOverlayInteractions();
  ensureLocalVideoBindings();
  updateCaptureAreaUi();
  updateLocalVideoUi();
  updateFrameEditUi();
}

function getOverlayController() {
  if (!session.overlayController) {
    session.overlayController = createMotionRipperOverlayController({
      ui,
      captureCropState,
      frameEditState,
      getCanonicalCapturedFrames,
      getIsRecording: () => session.isRecording,
      getLatestLandmarks: () => session.latestPosePacket?.landmarks || null,
      drawOverlay,
      setStatus,
    });
  }
  return session.overlayController;
}

function bindOverlayInteractions() {
  getOverlayController().bindOverlayInteractions();
}

export function updateCaptureAreaUi() {
  getOverlayController().updateCaptureAreaUi();
}

export function updateFrameEditUi() {
  getOverlayController().updateFrameEditUi();
}

export function getActiveCaptureRegion() {
  return getOverlayController().getActiveCaptureRegion();
}

export function clearCaptureDraft() {
  getOverlayController().clearCaptureDraft();
}

export function setCaptureRegion(region) {
  getOverlayController().setCaptureRegion(region);
}

function getWorkingEditLandmarks() {
  return getOverlayController().getWorkingEditLandmarks();
}

function getOriginalEditLandmarks() {
  return getOverlayController().getOriginalEditLandmarks();
}

function getLocalVideoController() {
  if (!session.localVideoController) {
    session.localVideoController = createMotionRipperLocalVideoControls({
      ui,
      getLocalVideoObjectUrl: () => session.localVideoObjectUrl,
      setLocalVideoObjectUrl: (nextUrl) => {
        session.localVideoObjectUrl = nextUrl;
      },
      getCaptureSourceKind: () => session.captureSourceKind,
      setCaptureSourceKind: (nextKind) => {
        session.captureSourceKind = nextKind;
      },
      getMediaStream: () => session.mediaStream,
      stopRecording,
      setStatus,
    });
  }
  return session.localVideoController;
}

function getLocalVideoSpeed() {
  return getLocalVideoController().getLocalVideoSpeed();
}

export function getLocalVideoFrameStepSeconds() {
  return getLocalVideoController().getLocalVideoFrameStepSeconds();
}

export function updateLocalVideoUi() {
  getLocalVideoController().updateLocalVideoUi();
}

function ensureLocalVideoBindings() {
  getLocalVideoController().ensureLocalVideoBindings();
}

export function clearLocalVideoSource(options) {
  getLocalVideoController().clearLocalVideoSource(options);
}

export function getMotionGroup() {
  const group = state.animationMode ? state.animationModeObject : state.selectedMesh;
  return group?.isGroup ? group : null;
}

export function buildCaptureAnimationForTargetGroup(animDef, group, targetConfig = resolveCaptureTargetConfig(group)) {
  if (isSkinnedCaptureGroup(group)) {
    return buildSkinnedCaptureAnimationDefinition(animDef, group, {
      captureFacingYaw: getCaptureFacingYaw(),
    });
  }

  const skeletonId = String(group?.userData?.skeletonId || '').toUpperCase();
  if (skeletonId !== 'HUMANOID_STANDARD') {
    return null;
  }

  const skeleton = getSkeletonById('HUMANOID_STANDARD');
  const standardClip = convertCaptureAnimationToStandardClip(animDef, {
    captureFacingYaw: getCaptureFacingYaw(),
  });
  if (!skeleton || !standardClip) return null;

  const slotBindings = mergeSlotBindings(
    skeleton.defaultBindings || {},
    group.userData.slotBindings || {}
  );
  const boneToTarget = buildBoneToTargetMap(
    group,
    group.userData.slotMap,
    slotBindings
  );
  const positionScale = resolveSkeletonPositionScale(skeleton, group, boneToTarget);
  return translateAnimForMesh(standardClip, group, boneToTarget, { positionScale });
}

export function updateTrackingUi(confidence) {
  updateCaptureTrackingUi(ui, t, confidence);
}

export function stopRecording() {
  if (!session.isRecording) {
    updateRecordingUi();
    refreshCapturePreview();
    return;
  }

  session.isRecording = false;
  updateRecordingUi();
  updateStats();
  refreshCapturePreview({ autoPlay: session.recordedFrames.length >= 2 });
  setStatus(
    session.recordedFrames.length >= 2
      ? t('motionRipperStopped', { n: session.recordedFrames.length })
      : t('motionRipperNeedFrames'),
    session.recordedFrames.length >= 2 ? 'success' : 'error'
  );
}

export function setGeneratedAnimationName() {
  setGeneratedCaptureAnimationName(ui);
}

export function ensureAnimationName() {
  return ensureCaptureAnimationName(ui);
}

export function updateSmoothingLabel() {
  updateCaptureSmoothingLabel(ui);
}

export function updateRecordingUi() {
  updateCaptureRecordingUi(ui, t, session.isRecording);
  updateImportButtonState();
}

function updateImportButtonState() {
  if (!ui.importBtn) return;
  const group = session.activeGroup || getMotionGroup();
  const eligibility = group ? resolveImportEligibility(group) : { ok: false, error: t('selectGroupForAnim') };
  ui.importBtn.disabled = !eligibility.ok;
  ui.importBtn.classList.toggle('opacity-40', !eligibility.ok);
  ui.importBtn.classList.toggle('cursor-not-allowed', !eligibility.ok);
  ui.importBtn.title = say(eligibility.ok ? '' : (eligibility.error || ''));
}

export function getRecordingElapsedSeconds(nowMs) {
  if (session.captureSourceKind === 'local-video' && ui.video) {
    return Math.max(0, (ui.video.currentTime || 0) - session.recordingVideoStartedAt);
  }
  return getCaptureRecordingElapsedSeconds({
    captureSourceKind: session.captureSourceKind,
    video: ui.video,
    recordingVideoStartedAt: session.recordingVideoStartedAt,
    recordingStartedAt: session.recordingStartedAt,
    nowMs,
  });
}

export function resetFreezeLowerBodyPreference() {
  resetCaptureFreezeLowerBodyPreference(captureAnalysisState, ui);
}

export function updateStats() {
  const hasFrames = session.recordedFrames.length >= 2;
  const analysis = analyzeCaptureCoverage(getCanonicalCapturedFrames());
  captureAnalysisState.analysis = analysis;
  updateStatsUi({
    ui,
    t,
    recordedFrames: session.recordedFrames,
    hasFrames,
    frameEditActive: frameEditState.active,
    analysis,
    captureAnalysisState,
  });
}

export function resolveCaptureTrackOptions(frames = []) {
  return resolveBaseCaptureTrackOptions(frames, {
    freezeLowerBody: !!ui.freezeLowerBody?.checked,
  });
}

function getPreviewController() {
  if (!session.previewController) {
    session.previewController = createMotionRipperPreviewController({
      ui,
      previewState,
      frameEditState,
      ensureUi,
      updateFrameEditUi,
      getMotionGroup,
      getActiveGroup: () => session.activeGroup,
      getIsRecording: () => session.isRecording,
      getCanonicalCapturedFrames,
      resolveCaptureTrackOptions,
      buildCanonicalAnimationDefinition,
      buildCaptureAnimationForTargetGroup,
    });
  }
  return session.previewController;
}

export function ensurePreviewRuntime() {
  getPreviewController().ensureRuntime();
}

export function disposePreviewRuntime() {
  getPreviewController().disposeRuntime();
}

export function updatePreviewUi() {
  getPreviewController().updateUi();
}

export function getPreviewSpeedMultiplier() {
  return getPreviewController().getSpeedMultiplier();
}

export function setPreviewPlaybackState(playing) {
  getPreviewController().setPlaybackState(playing);
}

export function seekPreviewToFrame(frameIndex, options = {}) {
  return getPreviewController().seekToFrame(frameIndex, options);
}

export function getCurrentCanonicalFrameContext() {
  return getPreviewController().getCurrentCanonicalFrameContext();
}

export function refreshCapturePreview(options = {}) {
  getPreviewController().refresh(options);
}

export function setPreviewStatus(message, tone = 'info') {
  getPreviewController().setStatus(message, tone);
}

export function getCanonicalCapturedFrames() {
  return getCanonicalFramesFromRecordedFrames(session.recordedFrames);
}

export function setStatus(message, tone = 'info') {
  setMotionRipperStatus(ui, message, tone);
}

export function resizeOverlayCanvas() {
  resizeMotionRipperOverlayCanvas(ui);
}

export function clearOverlay() {
  clearMotionRipperOverlay(ui);
}

export function drawOverlay(landmarks = null) {
  drawMotionRipperOverlayView({
    ui,
    landmarks,
    frameEditState,
    captureCropState,
    originalLandmarks: getOriginalEditLandmarks(),
    workingLandmarks: getWorkingEditLandmarks(),
    isReliableLandmark,
  });
}

export function computeCurrentPoseFromLandmarks(landmarks) {
  const rootResult = computeRootPositionFromLandmarks(landmarks, {
    rootMotionEnabled: !!ui.rootMotion?.checked,
    rootBaseline: session.rootBaseline,
  });
  session.rootBaseline = rootResult.rootBaseline;
  return computePoseFromLandmarks(landmarks, { rootPosition: rootResult.rootPosition });
}

export function getSanitizedCaptureFacingMode(value) {
  const mode = String(value || '').toLowerCase();
  return mode in CAPTURE_FACING_YAWS ? mode : 'front';
}

export function getCaptureFacingMode() {
  return getSanitizedCaptureFacingMode(ui.captureFacing?.value || 'front');
}

export function getCaptureFacingYaw() {
  return CAPTURE_FACING_YAWS[getCaptureFacingMode()] || 0;
}

export function buildCanonicalAnimationDefinition(frames = getCanonicalCapturedFrames(), captureTrackOptions = resolveCaptureTrackOptions(frames)) {
  return buildCanonicalCaptureAnimationDefinition({
    frames,
    name: ensureAnimationName(),
    captureTrackOptions,
    captureFacingMode: getCaptureFacingMode(),
    captureRestPose: session.captureRestPose,
  });
}

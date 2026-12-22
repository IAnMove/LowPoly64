import * as THREE from 'three';
import { state } from '../shared/state.js';
import { showToast } from '../shared/ui-helpers.js';
import { t, say } from '../shared/i18n.js';
import { importAnimationDataToGroup } from './animation-import.js';
import { createSkinnedCaptureCharacter, isSkinnedCaptureGroup, serializeSkinnedCaptureGroup } from './capture-skinned-character.js';
import { retimeAnimationDefinition } from './motion-ripper-standard-clip.js';
import { distance2D, midpointLandmark, serializePose } from './motion-ripper-pose-solver.js';
import { canCaptureGroup, resolveCaptureTargetConfig, resolveImportEligibility } from './motion-ripper-target-config.js';
import { exportMotionRipperDebugJsons, sanitizeDebugFileStem } from './motion-ripper-debug-export.js';
import {
  cancelMotionRipperFrameEdit,
  saveMotionRipperFrameEdit,
  startMotionRipperFrameEdit,
  stopMotionRipperFrameEdit,
} from './motion-ripper-frame-edit-controller.js';
import { replaceRecordedFrameByKey as replaceRecordedFrameInListByKey } from './motion-ripper-recorded-frames.js';
import {
  deleteCurrentPreviewFrame,
  repairCurrentPreviewFrame,
  seekNextPreviewFrame,
  seekPreviousPreviewFrame,
  togglePreviewPlayback,
} from './motion-ripper-preview-frame-commands.js';
import { convertAnimationDefinitionToFastPoserAsset } from './animateur-animation-import.js';
import { refreshAnimationList, showTimelineForGroup } from './anim-mode-ui.js';
import { serializeGroupAsImportJSON } from '../viewport/persistence.js';
import { selectMesh, deselect } from '../viewport/selection.js';
import { pushAction } from '../shared/undo.js';
import { emit } from '../../event-bus.js';
import { LM, LOCAL_VIDEO_DEFAULT_SPEED, LOCAL_VIDEO_SPEEDS } from './motion-ripper-constants.js';
import { session } from './motion-ripper-session.js';
import {
  ui,
  previewState,
  captureCropState,
  frameEditState,
  ensureUi,
  updateCaptureAreaUi,
  updateFrameEditUi,
  getActiveCaptureRegion,
  clearCaptureDraft,
  setCaptureRegion,
  getLocalVideoFrameStepSeconds,
  updateLocalVideoUi,
  clearLocalVideoSource,
  getMotionGroup,
  buildCaptureAnimationForTargetGroup,
  stopRecording,
  setGeneratedAnimationName,
  ensureAnimationName,
  updateSmoothingLabel,
  updateRecordingUi,
  resetFreezeLowerBodyPreference,
  updateStats,
  resolveCaptureTrackOptions,
  ensurePreviewRuntime,
  disposePreviewRuntime,
  updatePreviewUi,
  getPreviewSpeedMultiplier,
  setPreviewPlaybackState,
  seekPreviewToFrame,
  getCurrentCanonicalFrameContext,
  refreshCapturePreview,
  setPreviewStatus,
  getCanonicalCapturedFrames,
  setStatus,
  resizeOverlayCanvas,
  clearOverlay,
  drawOverlay,
  computeCurrentPoseFromLandmarks,
  getCaptureFacingMode,
  getCaptureFacingYaw,
  buildCanonicalAnimationDefinition,
} from './motion-ripper-view.js';
import { warmupMediaPipe, stopScreenShare, startTrackingLoop, samplePoseIfRecording } from './motion-ripper-tracking.js';

function getCaptureCharacterSpawnPosition(referenceGroup = null) {
  const position = new THREE.Vector3();
  if (referenceGroup?.isObject3D) {
    referenceGroup.getWorldPosition(position);
    state.userObjects?.worldToLocal?.(position);
    position.x += 6;
    return position;
  }

  const existingCount = state.userObjects?.children?.length || 0;
  return new THREE.Vector3(existingCount * 6, 0, 0);
}

export async function openMotionRipperModal() {
  ensureUi();

  const group = getMotionGroup();
  const eligibility = canCaptureGroup(group);
  if (!eligibility.ok) {
    showToast(eligibility.error);
    return;
  }

  session.activeGroup = group;
  session.captureRestPose = null;
  if (ui.targetLabel) {
    ui.targetLabel.textContent = group.userData?.name || group.name || say('GROUP');
  }
  setGeneratedAnimationName();
  updateSmoothingLabel();
  stopFrameEdit({ redraw: false });
  captureCropState.selecting = false;
  clearCaptureDraft();
  updateCaptureAreaUi();
  updateRecordingUi();
  updateStats();
  setStatus(t('motionRipperLoading'));
  ui.modal?.classList.remove('hidden');
  resizeOverlayCanvas();
  ensurePreviewRuntime();
  refreshCapturePreview();

  try {
    await warmupMediaPipe();
  } catch (error) {
    console.error(error);
  }
}

export function closeMotionRipperModal() {
  stopFrameEdit({ redraw: false });
  stopRecording();
  stopScreenShare({ keepStatus: true });
  clearLocalVideoSource({ clearInput: false, clearVideo: true });
  clearOverlay();
  session.activeGroup = null;
  session.latestPosePacket = null;
  session.currentPoseState = null;
  session.rootBaseline = null;
  session.captureRestPose = null;
  captureCropState.selecting = false;
  clearCaptureDraft();
  updateCaptureAreaUi();
  disposePreviewRuntime();
  ui.modal?.classList.add('hidden');
}

export async function motionRipperShareScreen() {
  ensureUi();
  try {
    stopFrameEdit({ redraw: false });
    clearLocalVideoSource({ clearInput: true, clearVideo: true });
    await warmupMediaPipe();
    session.mediaStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: 30,
      },
      audio: false,
    });

    ui.video.srcObject = session.mediaStream;
    await ui.video.play();
    session.captureSourceKind = 'screen';
    resizeOverlayCanvas();
    startTrackingLoop();

    const [videoTrack] = session.mediaStream.getVideoTracks();
    if (videoTrack) {
      videoTrack.addEventListener('ended', () => {
        stopScreenShare();
      }, { once: true });
    }

    setStatus(t('motionRipperShareReady'), 'success');
  } catch (error) {
    console.error(error);
    setStatus(t('motionRipperShareError'), 'error');
  }
}

export function motionRipperStopShare() {
  stopFrameEdit({ redraw: false });
  stopScreenShare();
}

export async function motionRipperLoadLocalVideo(event) {
  ensureUi();
  const file = event?.target?.files?.[0] || ui.localVideoInput?.files?.[0] || null;
  if (!file) {
    setStatus('Choose a local video file first.', 'error');
    return;
  }

  try {
    stopFrameEdit({ redraw: false });
    stopRecording();
    stopScreenShare({ keepStatus: true });
    await warmupMediaPipe();
    clearLocalVideoSource({ clearInput: false, clearVideo: true });

    session.localVideoObjectUrl = URL.createObjectURL(file);
    session.captureSourceKind = 'local-video';
    ui.video.srcObject = null;
    ui.video.src = session.localVideoObjectUrl;
    ui.video.muted = true;
    ui.video.loop = false;
    ui.video.playbackRate = LOCAL_VIDEO_DEFAULT_SPEED;
    ui.video.load();
    await ui.video.play();

    resizeOverlayCanvas();
    startTrackingLoop();
    updateLocalVideoUi();
    setStatus(`Local video loaded at ${LOCAL_VIDEO_DEFAULT_SPEED}x. Recording uses source video time, not slowed playback time.`, 'success');
  } catch (error) {
    console.error(error);
    setStatus('Could not load local video for capture.', 'error');
  }
}

export function motionRipperClearLocalVideo() {
  stopFrameEdit({ redraw: false });
  stopRecording();
  if (session.captureSourceKind === 'local-video') {
    cancelAnimationFrame(session.trackingFrameId);
    session.trackingFrameId = 0;
    session.latestPosePacket = null;
    session.currentPoseState = null;
    clearOverlay();
  }
  clearLocalVideoSource({ clearInput: true, clearVideo: true });
  setStatus('Local video cleared.');
}

export function motionRipperSetLocalVideoSpeed(speed) {
  ensureUi();
  const nextSpeed = LOCAL_VIDEO_SPEEDS.includes(Number.parseFloat(speed))
    ? Number.parseFloat(speed)
    : LOCAL_VIDEO_DEFAULT_SPEED;
  if (ui.video) {
    ui.video.playbackRate = nextSpeed;
  }
  updateLocalVideoUi();
  setStatus(`Local video speed set to ${nextSpeed}x.`, 'success');
}

function stepLocalVideo(direction) {
  ensureUi();
  if (!session.localVideoObjectUrl || !ui.video) {
    setStatus('Load a local video before stepping frame by frame.', 'error');
    return;
  }

  ui.video.pause();
  const duration = Number.isFinite(ui.video.duration) ? ui.video.duration : Number.POSITIVE_INFINITY;
  const nextTime = THREE.MathUtils.clamp(
    (ui.video.currentTime || 0) + (direction * getLocalVideoFrameStepSeconds()),
    0,
    duration
  );
  ui.video.currentTime = nextTime;
  updateLocalVideoUi();
  setStatus(`Stepped local video to ${nextTime.toFixed(2)}s.`, 'info');
}

export function motionRipperLocalVideoPrevFrame() {
  stepLocalVideo(-1);
}

export function motionRipperLocalVideoNextFrame() {
  stepLocalVideo(1);
}

export function motionRipperToggleAreaSelection() {
  ensureUi();
  if (frameEditState.active) {
    setStatus('Finish the current frame edit before changing the capture area.', 'error');
    return;
  }
  if (session.isRecording) {
    setStatus('Stop the recording before changing the capture area.', 'error');
    return;
  }
  captureCropState.selecting = !captureCropState.selecting;
  clearCaptureDraft();
  updateCaptureAreaUi();
  drawOverlay(session.latestPosePacket?.landmarks || null);
  setStatus(
    captureCropState.selecting
      ? 'Drag a rectangle on the video to isolate the performer you want to track.'
      : 'Capture area selection cancelled.',
    captureCropState.selecting ? 'info' : 'success'
  );
}

export function motionRipperResetArea() {
  ensureUi();
  if (frameEditState.active) {
    setStatus('Finish the current frame edit before resetting the capture area.', 'error');
    return;
  }
  if (session.isRecording) {
    setStatus('Stop the recording before resetting the capture area.', 'error');
    return;
  }
  captureCropState.selecting = false;
  clearCaptureDraft();
  setCaptureRegion(null);
  updateCaptureAreaUi();
  drawOverlay(session.latestPosePacket?.landmarks || null);
  setStatus('Capture area reset to the full shared frame.', 'success');
}

export function motionRipperCaptureNeutral() {
  if (!session.latestPosePacket || !session.currentPoseState) {
    setStatus(t('motionRipperNeedTrack'), 'error');
    return;
  }

  const { landmarks } = session.latestPosePacket;
  const hipCenter = midpointLandmark(landmarks[LM.LEFT_HIP], landmarks[LM.RIGHT_HIP]);
  const shoulderSpan = distance2D(landmarks[LM.LEFT_SHOULDER], landmarks[LM.RIGHT_SHOULDER]);
  session.rootBaseline = {
    x: hipCenter.x,
    y: hipCenter.y,
    shoulderSpan: shoulderSpan || 0.2,
  };
  session.captureRestPose = serializePose(session.currentPoseState);
  setStatus(t('motionRipperNeutralReady'), 'success');
}

export function motionRipperToggleRecording() {
  if (frameEditState.active) {
    setStatus('Finish the current frame edit before recording again.', 'error');
    return;
  }
  if (session.isRecording) {
    stopRecording();
    return;
  }

  if (!session.latestPosePacket || !session.currentPoseState) {
    setStatus(t('motionRipperNeedTrack'), 'error');
    return;
  }

  session.recordedFrames = [];
  resetFreezeLowerBodyPreference();
  session.isRecording = true;
  session.recordingStartedAt = performance.now();
  session.recordingVideoStartedAt = session.captureSourceKind === 'local-video' && ui.video ? (ui.video.currentTime || 0) : 0;
  session.lastSampledAt = -Infinity;
  if (ui.rootMotion?.checked) {
    motionRipperCaptureNeutral();
  } else if (!session.captureRestPose && session.currentPoseState) {
    session.captureRestPose = serializePose(session.currentPoseState);
  }
  samplePoseIfRecording(session.recordingStartedAt, session.latestPosePacket?.landmarks || null);
  updateRecordingUi();
  updateStats();
  refreshCapturePreview();
  setStatus(t('motionRipperRecording'), 'success');
}

export function motionRipperClearCapture() {
  stopFrameEdit({ redraw: false });
  stopRecording();
  session.recordedFrames = [];
  resetFreezeLowerBodyPreference();
  session.lastSampledAt = -Infinity;
  session.currentPoseState = null;
  session.rootBaseline = null;
  updateStats();
  refreshCapturePreview();
  setStatus(t('motionRipperCleared'));
}

export function motionRipperImportCapture() {
  if (frameEditState.active) {
    setStatus('Save or cancel the current frame edit before importing.', 'error');
    return;
  }
  const group = session.activeGroup || getMotionGroup();
  if (!group) {
    showToast(t('selectGroupForAnim'));
    return;
  }

  const importEligibility = resolveImportEligibility(group);
  if (!importEligibility.ok) {
    setStatus(importEligibility.error, 'error');
    showToast(importEligibility.error);
    return;
  }

  if (session.recordedFrames.length < 2) {
    setStatus(t('motionRipperNeedFrames'), 'error');
    return;
  }

  const canonical = buildCanonicalAnimationDefinition();
  const speedMultiplier = getPreviewSpeedMultiplier();
  const animationForImport = ui.previewImportSpeed?.checked
    ? retimeAnimationDefinition(canonical, speedMultiplier)
    : canonical;
  const targetConfig = resolveCaptureTargetConfig(group);
  const translated = buildCaptureAnimationForTargetGroup(animationForImport, group, targetConfig);
  if (!translated) {
    setStatus(t('motionRipperImportError'), 'error');
    return;
  }

  const result = importAnimationDataToGroup(translated, group);
  if (!result.success) {
    setStatus(result.error || t('motionRipperImportError'), 'error');
    return;
  }

  refreshAnimationList();
  showTimelineForGroup(group);
  setStatus(t('motionRipperImported', { name: translated.name }), 'success');
  showToast(t('motionRipperImportedToast'));
}

export function motionRipperCreateCaptureCharacter() {
  if (frameEditState.active) {
    setStatus('Save or cancel the current frame edit before creating a capture character.', 'error');
    return;
  }

  if (session.recordedFrames.length < 2) {
    setStatus(t('motionRipperNeedFrames'), 'error');
    return;
  }

  const canonicalFrames = getCanonicalCapturedFrames();
  const captureTrackOptions = resolveCaptureTrackOptions(canonicalFrames);
  const canonical = buildCanonicalAnimationDefinition(canonicalFrames, captureTrackOptions);
  const speedMultiplier = getPreviewSpeedMultiplier();
  const animationForImport = ui.previewImportSpeed?.checked
    ? retimeAnimationDefinition(canonical, speedMultiplier)
    : canonical;
  const sourceSkeleton = animationForImport.sourceSkeleton || canonical.sourceSkeleton;
  const previousActiveGroup = session.activeGroup || getMotionGroup();
  const animationName = ensureAnimationName();
  const safeName = sanitizeDebugFileStem(animationName).replace(/-/g, '_');
  const group = createSkinnedCaptureCharacter(sourceSkeleton, {
    name: `${animationName || 'Capture'} Skinned Human`,
    templateId: `motion_ripper_skinned_${safeName}`,
  });
  group.position.copy(getCaptureCharacterSpawnPosition(previousActiveGroup));
  group.updateMatrixWorld(true);
  const targetConfig = resolveCaptureTargetConfig(group);
  const translated = buildCaptureAnimationForTargetGroup(animationForImport, group, targetConfig);

  if (!translated) {
    setStatus('Could not build animation tracks for the generated capture character.', 'error');
    return;
  }

  const result = importAnimationDataToGroup(translated, group);
  if (!result.success) {
    setStatus(result.error || 'Could not import the capture take onto the generated character.', 'error');
    return;
  }

  state.userObjects.add(group);
  selectMesh(group);
  session.activeGroup = group;
  if (ui.targetLabel) {
    ui.targetLabel.textContent = group.userData?.name || group.name || say('CAPTURE CHARACTER');
  }

  pushAction({
    type: 'Create capture character',
    undo: () => {
      if (state.selectedMesh === group || group.children.includes(state.selectedMesh)) deselect();
      state.userObjects.remove(group);
      emit('scene:objects-changed');
    },
    redo: () => {
      state.userObjects.add(group);
      selectMesh(group);
      emit('scene:objects-changed');
    },
  });

  emit('scene:objects-changed');
  refreshAnimationList();
  showTimelineForGroup(group);
  refreshCapturePreview({ autoPlay: true });
  setStatus(`Created "${group.userData.name}" as a skinned capture rig and imported "${translated.name}".`, 'success');
  showToast('Capture character created');
}

export function motionRipperUpdateSmoothingLabel() {
  ensureUi();
  updateSmoothingLabel();
}

export function motionRipperUpdatePreviewSpeed() {
  ensureUi();
  updatePreviewUi();
}

function getPreviewFrameCommandContext() {
  return {
    frameEditState,
    previewState,
    getRecordedFrames: () => session.recordedFrames,
    setRecordedFrames: (nextFrames) => {
      session.recordedFrames = nextFrames;
    },
    getCurrentCanonicalFrameContext,
    getCanonicalCapturedFrames,
    replaceRecordedFrameByKey,
    setPreviewPlaybackState,
    seekPreviewToFrame,
    refreshCapturePreview,
    updateStats,
    setStatus,
    setPreviewStatus,
  };
}

export function motionRipperTogglePreviewPlayback() {
  togglePreviewPlayback(getPreviewFrameCommandContext());
}

export function motionRipperPreviewPrevFrame() {
  seekPreviousPreviewFrame(getPreviewFrameCommandContext());
}

export function motionRipperPreviewNextFrame() {
  seekNextPreviewFrame(getPreviewFrameCommandContext());
}

export function motionRipperDeleteCurrentFrame() {
  deleteCurrentPreviewFrame(getPreviewFrameCommandContext());
}

export function motionRipperRepairCurrentFrame() {
  repairCurrentPreviewFrame(getPreviewFrameCommandContext());
}

function getFrameEditContext() {
  return {
    frameEditState,
    captureCropState,
    isRecording: () => session.isRecording,
    getLatestLandmarks: () => session.latestPosePacket?.landmarks || null,
    getCurrentCanonicalFrameContext,
    computeCurrentPoseFromLandmarks,
    replaceRecordedFrameByKey,
    clearCaptureDraft,
    seekPreviewToFrame,
    updateCaptureAreaUi,
    updateFrameEditUi,
    updatePreviewUi,
    refreshCapturePreview,
    drawOverlay,
    setStatus,
    setPreviewStatus,
  };
}

function stopFrameEdit(options) {
  stopMotionRipperFrameEdit(getFrameEditContext(), options);
}

export function motionRipperStartFrameEdit() {
  ensureUi();
  startMotionRipperFrameEdit(getFrameEditContext());
}

export function motionRipperCancelFrameEdit() {
  ensureUi();
  cancelMotionRipperFrameEdit(getFrameEditContext());
}

export function motionRipperSaveFrameEdit() {
  ensureUi();
  saveMotionRipperFrameEdit(getFrameEditContext());
}

export function motionRipperExportDebugJsons() {
  exportMotionRipperDebugJsons({
    ui,
    frameEditState,
    getMotionGroup,
    getActiveGroup: () => session.activeGroup,
    setStatus,
    showToast,
    t,
    getCanonicalCapturedFrames,
    resolveCaptureTrackOptions,
    buildCanonicalAnimationDefinition,
    getPreviewSpeedMultiplier,
    retimeAnimationDefinition,
    resolveCaptureTargetConfig,
    buildCaptureAnimationForTargetGroup,
    convertAnimationDefinitionToFastPoserAsset,
    ensureAnimationName,
    getActiveCaptureRegion,
    getCaptureFacingMode,
    getCaptureFacingYaw,
    isSkinnedCaptureGroup,
    serializeSkinnedCaptureGroup,
    serializeGroupAsImportJSON,
  });
}

function replaceRecordedFrameByKey(frameKey, nextFrame) {
  const result = replaceRecordedFrameInListByKey(session.recordedFrames, frameKey, nextFrame);
  session.recordedFrames = result.frames;
  return result.replaced;
}

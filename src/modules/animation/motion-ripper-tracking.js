// Follows a body in the video and samples its pose while recording.
import { t } from '../shared/i18n.js';
import { remapLandmarksFromCaptureRegion } from './motion-ripper-video-source.js';
import { getPoseConfidence, hasReliableTracking, smoothPoseState } from './motion-ripper-pose-solver.js';
import { getMotionRipperDetectionSource } from './motion-ripper-detection-source.js';
import { samplePoseIfRecording as sampleRecordedPoseIfRecording } from './motion-ripper-recorded-frames.js';
import { VISION_BUNDLE_URL, MEDIAPIPE_MODEL_PATH, MEDIAPIPE_WASM_ROOT } from './motion-ripper-constants.js';
import { session } from './motion-ripper-session.js';
import {
  ui,
  captureCropState,
  updateCaptureAreaUi,
  clearCaptureDraft,
  updateTrackingUi,
  getRecordingElapsedSeconds,
  updateStats,
  setStatus,
  clearOverlay,
  drawOverlay,
  computeCurrentPoseFromLandmarks,
} from './motion-ripper-view.js';

export async function warmupMediaPipe() {
  if (session.poseLandmarker) {
    setStatus(t('motionRipperReady'), 'success');
    return session.poseLandmarker;
  }

  if (!session.visionModulePromise) {
    session.visionModulePromise = import(/* @vite-ignore */ VISION_BUNDLE_URL);
  }

  setStatus(t('motionRipperLoading'));
  const { FilesetResolver, PoseLandmarker } = await session.visionModulePromise;

  const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);

  try {
    session.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MEDIAPIPE_MODEL_PATH,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  } catch (gpuError) {
    console.warn('Motion Ripper GPU init failed, retrying on CPU.', gpuError);
    session.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MEDIAPIPE_MODEL_PATH,
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }

  setStatus(t('motionRipperReady'), 'success');
  return session.poseLandmarker;
}

function getDetectionSource() {
  return getMotionRipperDetectionSource(ui, captureCropState);
}

export function stopScreenShare({ keepStatus = false } = {}) {
  cancelAnimationFrame(session.trackingFrameId);
  session.trackingFrameId = 0;
  session.lastProcessedVideoTime = -1;

  if (session.mediaStream) {
    session.mediaStream.getTracks().forEach((track) => track.stop());
    session.mediaStream = null;
    if (session.captureSourceKind === 'screen') {
      session.captureSourceKind = null;
    }
  }

  if (ui.video) {
    ui.video.pause();
    ui.video.srcObject = null;
  }

  session.latestPosePacket = null;
  captureCropState.selecting = false;
  clearCaptureDraft();
  updateCaptureAreaUi();
  clearOverlay();
  if (!keepStatus) {
    setStatus(t('motionRipperShareStopped'));
  }
}

export function startTrackingLoop() {
  cancelAnimationFrame(session.trackingFrameId);

  const tick = () => {
    session.trackingFrameId = requestAnimationFrame(tick);

    if (!session.poseLandmarker || !ui.video || ui.video.readyState < 2) {
      return;
    }

    if (ui.video.currentTime === session.lastProcessedVideoTime) {
      return;
    }

    session.lastProcessedVideoTime = ui.video.currentTime;
    const nowMs = performance.now();
    const { source, region } = getDetectionSource();
    const result = session.poseLandmarker.detectForVideo(source, nowMs);
    const rawLandmarks = result?.landmarks?.[0];
    const landmarks = region ? remapLandmarksFromCaptureRegion(rawLandmarks, region) : rawLandmarks;

    if (!landmarks || !hasReliableTracking(landmarks)) {
      session.latestPosePacket = null;
      updateTrackingUi(0);
      drawOverlay();
      return;
    }

    session.latestPosePacket = {
      landmarks,
      confidence: getPoseConfidence(landmarks),
    };

      const nextPose = computeCurrentPoseFromLandmarks(landmarks);
    session.currentPoseState = smoothPoseState(session.currentPoseState, nextPose, Number.parseFloat(ui.smoothing?.value || '0.55'));

    updateTrackingUi(session.latestPosePacket.confidence);
    drawOverlay(landmarks);
    samplePoseIfRecording(nowMs, landmarks);
  };

  tick();
}

export function samplePoseIfRecording(nowMs, landmarks = session.latestPosePacket?.landmarks || null) {
  sampleRecordedPoseIfRecording({
    ui,
    isRecording: () => session.isRecording,
    getCurrentPoseState: () => session.currentPoseState,
    getLatestLandmarks: () => session.latestPosePacket?.landmarks || null,
    getRecordingElapsedSeconds,
    getLastSampledAt: () => session.lastSampledAt,
    setLastSampledAt: (nextValue) => {
      session.lastSampledAt = nextValue;
    },
    getRecordedFrames: () => session.recordedFrames,
    updateStats,
  }, nowMs, landmarks);
}

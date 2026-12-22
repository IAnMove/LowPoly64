// What the capture window is doing now. Every part of the capture reads and
// writes this one object.
export const session = {
  poseLandmarker: null,
  visionModulePromise: null,
  mediaStream: null,
  localVideoObjectUrl: null,
  captureSourceKind: null,
  trackingFrameId: 0,
  lastProcessedVideoTime: -1,
  activeGroup: null,
  latestPosePacket: null,
  currentPoseState: null,
  rootBaseline: null,
  captureRestPose: null,
  isRecording: false,
  recordingStartedAt: 0,
  recordingVideoStartedAt: 0,
  lastSampledAt: -Infinity,
  recordedFrames: [],
  overlayController: null,
  localVideoController: null,
  previewController: null,
};

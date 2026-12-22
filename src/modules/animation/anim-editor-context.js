// Which clip, track and frame the animation editor is working on.
import * as THREE from 'three';
import { state } from '../shared/state.js';
import { stopAnimation, seekAnimation, hasPlaybackClip } from './animation.js';
import { nativeClipAt, nativeFrameTimes, readNativeFrame } from './native-clip-editor.js';
import { collectAnimationFrameTimes, sampleTrackValue } from './anim-mode-timeline-utils.js';
import { buildNamedNodeLookup, ensureAnimModeRestPoseSnapshot, restoreGroupLocalPoseSnapshot } from './anim-mode-node-utils.js';
import { rigPreview } from './rig-preview.js';

export function cloneAnimationDef(animDef) {
  return {
    ...animDef,
    tracks: (animDef?.tracks || []).map((track) => ({
      ...track,
      keyframes: (track?.keyframes || []).map((keyframe) => ({
        ...keyframe,
        value: Array.isArray(keyframe?.value) ? [...keyframe.value] : keyframe?.value,
      })),
    })),
  };
}

export const animEditorState = {
  trackKey: '',
  keyframeIndex: 0,
  cursor: null,
};

export function getAnimEditorDom() {
  return {
    panel: document.getElementById('anim-mode-editor'),
    trackSelect: document.getElementById('anim-mode-track-select'),
    frameSlider: document.getElementById('anim-mode-keyframe-slider'),
    frameLabel: document.getElementById('anim-mode-editor-frame-label'),
    xInput: document.getElementById('anim-mode-keyframe-x'),
    yInput: document.getElementById('anim-mode-keyframe-y'),
    zInput: document.getElementById('anim-mode-keyframe-z'),
    status: document.getElementById('anim-mode-editor-status'),
  };
}

export function getEditablePointEntries(group = state.animationModeObject) {
  if (!group?.isGroup) return [];

  if (group.userData.nativeGltf) {
    const named = [];
    group.traverse(node => {
      if (node.name && node !== group) named.push({ boneName: node.name, targetName: node.name, label: node.name });
    });
    if (named.length) return named;
  }
  const entries = [];
  const seenTargets = new Set();
  const sourceEntries = rigPreview.group === group && rigPreview.boneEntries.length
    ? rigPreview.boneEntries
    : [];

  sourceEntries.forEach((entry) => {
    const targetName = rigPreview.targetMap?.[entry.bone.name] || entry.targetName || '';
    if (!targetName || seenTargets.has(targetName)) return;
    seenTargets.add(targetName);
    entries.push({
      boneName: entry.bone.name,
      targetName,
      label: targetName,
    });
  });

  if (entries.length > 0) {
    return entries;
  }

  const nodeLookup = buildNamedNodeLookup(group);
  return Array.from(nodeLookup.keys()).filter(key => nodeLookup.get(key) !== group).map((targetName) => ({
    boneName: targetName,
    targetName,
    label: targetName,
  }));
}

export function setAnimEditorStatus(message, mode = 'idle') {
  const { status } = getAnimEditorDom();
  if (!status) return;
  status.textContent = message;
  status.className = mode === 'error'
    ? 'text-rose-300 text-[9px] leading-relaxed mt-2 min-h-[1em]'
    : mode === 'success'
      ? 'text-[#00ff88] text-[9px] leading-relaxed mt-2 min-h-[1em]'
      : 'text-zinc-500 text-[9px] leading-relaxed mt-2 min-h-[1em]';
}

export function findAnimationTargetNode(group, targetName) {
  if (!group || !targetName) return null;
  let node = null;
  group.traverse((child) => {
    if (node) return;
    const name = String(child?.userData?.name || child?.name || '').trim();
    if (name === targetName || child.name === targetName) {
      node = child;
    }
  });
  return node;
}

export function applyAnimationDefinitionAtTime(group, animationDef, time) {
  if (!group || !animationDef) return;

  const index = group.userData.animations.indexOf(animationDef);
  if (!hasPlaybackClip(group, index)) {
    stopAnimation();
    restoreGroupLocalPoseSnapshot(group);
  }
  seekAnimation(group, index, time);
}

export function getCurrentAnimationEditorContext() {
  const object = state.animationModeObject;
  const animationIndex = getAnimSelectIdx();
  const animationDef = object?.userData?.animations?.[animationIndex] || null;
  if (!object || !animationDef) {
    return {
      object: null,
      animationIndex: -1,
      animationDef: null,
      frameTimes: [0],
      selectedTime: 0,
      pointEntries: [],
      selectedPointEntry: null,
      selectedPointNode: null,
      selectedPositionTrack: null,
      selectedValue: [0, 0, 0],
    };
  }
  const nativeClip = nativeClipAt(object, animationIndex);
  const frameTimes = nativeClip ? nativeFrameTimes(nativeClip) : collectAnimationFrameTimes(animationDef);
  if (animEditorState.cursor?.clip === animationDef) {
    const time = animEditorState.cursor.time;
    if (!frameTimes.some(t => Math.abs(t - time) < 1e-6)) {
      frameTimes.push(time);
      frameTimes.sort((a,b) => a-b);
    }
  }
  const channel = document.getElementById('anim-mode-channel')?.value || 'position';
  animEditorState.keyframeIndex = THREE.MathUtils.clamp(
    animEditorState.keyframeIndex,
    0,
    Math.max(frameTimes.length - 1, 0)
  );
  const selectedTime = frameTimes[animEditorState.keyframeIndex] ?? 0;
  const pointEntries = getEditablePointEntries(object);
  const preferredPointEntry = pointEntries.find(entry => entry.targetName === animationDef.tracks?.[0]?.target)
    || pointEntries.find((entry) => ['CHEST', 'TORSO', 'HEAD', 'NECK', 'PELVIS'].includes(entry.targetName))
    || pointEntries[0]
    || null;
  const selectedPointEntry = pointEntries.find((entry) => entry.targetName === animEditorState.trackKey)
    || preferredPointEntry
    || pointEntries.find((entry) => entry.targetName === rigPreview.selectedTargetName)
    || null;

  if (selectedPointEntry) {
    animEditorState.trackKey = selectedPointEntry.targetName;
  } else {
    animEditorState.trackKey = '';
  }

  const selectedPointNode = selectedPointEntry ? findAnimationTargetNode(object, selectedPointEntry.targetName) : null;
  const rest = ensureAnimModeRestPoseSnapshot(object).get(selectedPointEntry?.targetName);
  const track = animationDef.tracks?.find(t => t.target === selectedPointEntry?.targetName && t.property === channel);
  const restValue = channel === 'rotation' && rest?.quaternion
    ? new THREE.Euler().setFromQuaternion(rest.quaternion).toArray().slice(0, 3)
    : rest?.[channel]?.toArray() || selectedPointNode?.[channel]?.toArray().slice(0, 3) || [0, 0, 0];
  const selectedValue = nativeClip && selectedPointNode
    ? readNativeFrame(nativeClip, selectedPointNode, channel, selectedTime, rest)
    : sampleTrackValue(track, selectedTime) || restValue;

  return {
    object,
    animationIndex,
    animationDef,
    frameTimes,
    selectedTime,
    pointEntries,
    selectedPointEntry,
    selectedPointNode,
    channel, nativeClip, restValue,
    selectedValue,
  };
}

export function getAnimSelectIdx() {
  const select = document.getElementById('anim-select');
  return select ? parseInt(select.value, 10) || 0 : 0;
}

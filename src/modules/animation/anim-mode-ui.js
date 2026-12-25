import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state } from '../shared/state.js';
import { showToast } from '../shared/ui-helpers.js';
import { t, say } from '../shared/i18n.js';
import { stopAnimation, handOver, playAnimation, togglePlayPause, compileAnimation } from './animation.js';
import { nativeClipAt, writeNativeFrame } from './native-clip-editor.js';
import { importAnimationToGroup } from './animation-import.js';
import { convertAnimationDefinitionToFastPoserAsset } from './animateur-animation-import.js';
import { buildRigPreviewHelper, computeSkeletonWorldPositions } from './anim-mode-rig-preview.js';
import { upsertVectorTrackKeyframe } from './anim-mode-timeline-utils.js';
import {
  buildNamedNodeLookup,
  captureGroupLocalPoseSnapshot,
  ensureAnimModeRestPoseSnapshot,
  restoreGroupLocalPoseSnapshot,
} from './anim-mode-node-utils.js';
import { restoreDefaultAnimationModeLayout } from './anim-mode-layout.js';
import {
  clearReferenceVideo,
  ensureReferenceVideoBindings,
  loadReferenceVideo,
  pauseReferenceVideo,
  referenceVideoNextFrame,
  referenceVideoPrevFrame,
  setReferenceVideoSpeed,
  toggleReferenceVideoPlayback,
  updateReferenceVideoUi,
} from './anim-mode-reference-video.js';
import {
  applyPoseToFrame,
  deletePose,
  ensurePoseLibraryLoaded,
  exportPoseLibrary,
  importPoseLibrary,
  previewPose,
  refreshPoseLibraryUi,
  savePoseToLibrary,
  selectPose,
} from './anim-mode-pose-library-controller.js';
import { getSkeletonById } from './skeleton-registry.js';
import {
  buildBoneToTargetMap,
  mergeSlotBindings,
  resolveSkeletonPositionScale,
  translateAnimForMesh,
} from './mesh-animation-translation.js';
import { resolveImportEligibility } from './motion-ripper-target-config.js';
import { selectMesh } from '../viewport/selection.js';
import { centerCameraOnSelected } from '../viewport/actions.js';
import {
  rigPreview,
  getRigPreviewDom,
  setRigPreviewMessage,
  resizeRigPreviewViewport,
  frameRigPreviewCamera,
  disposeRigPreviewHelper,
  disposeRigPreviewRuntime,
  updateRigPreviewPose,
  updateRigPreviewSelectionVisuals,
  getRigPreviewEntryForTarget,
  pickRigPreviewEntry,
  startRigPreviewLoop,
} from './rig-preview.js';
import {
  cloneAnimationDef,
  animEditorState,
  getAnimEditorDom,
  getEditablePointEntries,
  setAnimEditorStatus,
  findAnimationTargetNode,
  applyAnimationDefinitionAtTime,
  getCurrentAnimationEditorContext,
  getAnimSelectIdx,
} from './anim-editor-context.js';
import { getStandardClipLibrary, setLibraryClipStatus, syncLibraryClipControls, upsertLibraryClip } from './clip-library-ui.js';
import { syncAnimModeSplitClasses, ensureAnimationModeLayout, scheduleAnimModeLayoutResize } from './anim-mode-sections.js';
export { animModeToggleSection, animModeToggleRigViewport } from './anim-mode-sections.js';
export { getAnimModeRigPreviewDiagnostics } from './rig-preview.js';
export { getAnimSelectIdx } from './anim-editor-context.js';

const hiddenDuringEdit = new Map();

const framePointGizmo = {
  proxy: null,
  activeTargetName: '',
  activeTargetNode: null,
  dragActive: false,
  bindingsReady: false,
};

function ensureRigPreviewRuntime() {
  const { canvas } = getRigPreviewDom();
  if (!canvas || rigPreview.renderer) return;

  rigPreview.scene = new THREE.Scene();
  rigPreview.scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  rigPreview.scene.add(new THREE.GridHelper(20, 20, 0x444444, 0x333333));

  rigPreview.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  rigPreview.camera.position.set(8, 6, 10);

  rigPreview.renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
  });
  rigPreview.renderer.setSize(1, 1, false);

  rigPreview.controls = new OrbitControls(rigPreview.camera, canvas);
  rigPreview.controls.enableDamping = true;

  resizeRigPreviewViewport();
  ensureRigPreviewBindings();
}

function sanitizeFileStem(value, fallback = 'animation') {
  const normalized = String(value || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return normalized || fallback;
}

function downloadJsonFile(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function ensureFramePointProxy() {
  if (framePointGizmo.proxy) return framePointGizmo.proxy;
  const proxy = new THREE.Object3D();
  proxy.name = '__ANIM_FRAME_POINT_PROXY__';
  proxy.userData.isAnimFrameProxy = true;
  proxy.visible = false;
  state.scene?.add(proxy);
  framePointGizmo.proxy = proxy;
  return proxy;
}

function clearFramePointGizmo({ reattachSelection = false } = {}) {
  framePointGizmo.activeTargetName = '';
  framePointGizmo.activeTargetNode = null;
  framePointGizmo.dragActive = false;
  if (framePointGizmo.proxy) {
    framePointGizmo.proxy.visible = false;
  }
  if (state.transformControls?.object?.userData?.isAnimFrameProxy) {
    state.transformControls.detach();
  }
  if (reattachSelection && state.selectedMesh && !state.animationMode) {
    state.transformControls.attach(state.selectedMesh);
  }
}

function syncFramePointProxyToSelection() {
  if (!state.animationMode || !framePointGizmo.activeTargetNode) return;
  const proxy = ensureFramePointProxy();
  const worldPosition = new THREE.Vector3();
  framePointGizmo.activeTargetNode.getWorldPosition(worldPosition);
  proxy.position.copy(worldPosition);
  proxy.rotation.set(0, 0, 0);
  proxy.scale.set(1, 1, 1);
  proxy.visible = true;

  if (state.transformControls.object !== proxy) {
    state.transformControls.attach(proxy);
  }
  state.transformControls.setMode('translate');
}

function ensureFramePointGizmoBindings() {
  if (framePointGizmo.bindingsReady || !state.transformControls) return;

  state.transformControls.addEventListener('dragging-changed', (event) => {
    const obj = state.transformControls.object;
    if (!obj?.userData?.isAnimFrameProxy) return;

    framePointGizmo.dragActive = !!event.value;
    if (!event.value && framePointGizmo.activeTargetName) {
      commitAnimationEditorClip(`Saved ${framePointGizmo.activeTargetName} at frame ${animEditorState.keyframeIndex + 1}.`);
      syncFramePointProxyToSelection();
    }
  });

  state.transformControls.addEventListener('change', () => {
    const obj = state.transformControls.object;
    if (!obj?.userData?.isAnimFrameProxy || !framePointGizmo.dragActive || !framePointGizmo.activeTargetNode) return;

    const localPoint = obj.position.clone();
    const parentNode = framePointGizmo.activeTargetNode.parent || state.animationModeObject;
    parentNode.worldToLocal(localPoint);

    applyPointPositionToCurrentFrame(
      framePointGizmo.activeTargetName,
      [localPoint.x, localPoint.y, localPoint.z],
      { compile: false }
    );
  });

  framePointGizmo.bindingsReady = true;
}

function refreshAnimModeEditor({ previewFrame = true } = {}) {
  const dom = getAnimEditorDom();
  if (!dom.panel) return;

  const context = getCurrentAnimationEditorContext();
  const {
    object,
    animationDef,
    frameTimes,
    selectedTime,
    pointEntries,
    selectedPointEntry,
    selectedValue,
  } = context;

  if (dom.trackSelect) {
    dom.trackSelect.innerHTML = '';
    if (pointEntries.length === 0) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = say('SELECT POINT');
      dom.trackSelect.appendChild(option);
    } else {
      pointEntries.forEach((entry) => {
        const option = document.createElement('option');
        option.value = entry.targetName;
        option.textContent = entry.label;
        dom.trackSelect.appendChild(option);
      });
    }
    dom.trackSelect.value = selectedPointEntry?.targetName || '';
    dom.trackSelect.disabled = pointEntries.length === 0;
  }

  const frameCount = frameTimes.length;
  if (dom.frameSlider) {
    dom.frameSlider.min = '0';
    dom.frameSlider.max = String(Math.max(frameCount - 1, 0));
    dom.frameSlider.value = String(Math.min(animEditorState.keyframeIndex, Math.max(frameCount - 1, 0)));
    dom.frameSlider.disabled = frameCount === 0;
  }

  if (dom.frameLabel) {
    if (frameCount > 0) {
      dom.frameLabel.textContent = say(`FRAME ${animEditorState.keyframeIndex + 1}/${frameCount} @ ${selectedTime.toFixed(2)}s`);
    } else {
      dom.frameLabel.textContent = say('NO FRAME');
    }
  }

  [dom.xInput, dom.yInput, dom.zInput].forEach((input, index) => {
    if (!input) return;
    const value = selectedValue[index] ?? 0;
    input.value = String(+(context.channel === 'rotation' ? THREE.MathUtils.radToDeg(value) : value).toFixed(6));
    input.disabled = !selectedPointEntry;
  });

  if (!object || !animationDef || !selectedPointEntry) {
    setAnimEditorStatus('Select a clip and a point to edit this frame.');
    return;
  }

  if (selectedPointEntry.targetName && rigPreview.selectedTargetName !== selectedPointEntry.targetName) {
    const rigEntry = getRigPreviewEntryForTarget(selectedPointEntry.targetName);
    if (rigEntry) {
      setRigPreviewSelection(rigEntry, { syncEditor: false });
    }
  }

  if (previewFrame) {
    applyAnimationDefinitionAtTime(object, animationDef, selectedTime);
    updateRigPreviewPose();
    syncFramePointProxyToSelection();
  }

  setAnimEditorStatus(`Editing point ${selectedPointEntry.targetName} at ${selectedTime.toFixed(2)}s.`);
}

function setRigPreviewSelection(entry, { syncEditor = true } = {}) {
  rigPreview.selectedBoneName = entry?.bone?.name || '';
  rigPreview.selectedTargetName = entry?.targetName || '';
  framePointGizmo.activeTargetName = entry?.targetName || '';
  framePointGizmo.activeTargetNode = entry?.targetName && rigPreview.group
    ? findAnimationTargetNode(rigPreview.group, entry.targetName)
    : null;
  updateRigPreviewSelectionVisuals();

  if (syncEditor && rigPreview.selectedTargetName) {
    animEditorState.trackKey = rigPreview.selectedTargetName;
    refreshAnimModeEditor({ previewFrame: false });
  }

  syncFramePointProxyToSelection();

  const hint = document.getElementById('anim-mode-rig-hint');
  if (hint) {
    hint.textContent = say(rigPreview.selectedTargetName
      ? `Selected ${rigPreview.selectedTargetName}. Move it with the viewport gizmo or tweak X/Y/Z below.`
      : 'Click a point to edit it. Move it with the viewport gizmo to record that frame.');
  }
}

function commitAnimationEditorClip(successMessage = '') {
  const context = getCurrentAnimationEditorContext();
  const { object, animationIndex, animationDef, selectedTime } = context;
  if (!object || !animationDef) return false;

  const clip = context.nativeClip || compileAnimation(animationDef, object);
  if (!clip) {
    setAnimEditorStatus('Could not rebuild the clip after editing this frame.', 'error');
    return false;
  }

  if (!object.userData.animationClips) {
    object.userData.animationClips = [];
  }
  object.userData.animationClips[animationIndex] = clip;
  if (object.userData.nativeGltf) (object.userData.gltfAnimations ||= [])[animationIndex] = THREE.AnimationClip.toJSON(clip);
  stopAnimation();
  applyAnimationDefinitionAtTime(object, animationDef, selectedTime);
  refreshRigPreview(object);
  syncFramePointProxyToSelection();
  refreshAnimationList();
  showTimelineForGroup(object);
  if (successMessage) {
    setAnimEditorStatus(successMessage, 'success');
  }
  return true;
}

function applyPointPositionToCurrentFrame(targetName, nextValue, { compile = true, statusMessage = '', channel = 'position' } = {}) {
  const context = getCurrentAnimationEditorContext();
  const { object, animationDef, selectedTime } = context;
  if (!object || !animationDef || !targetName || !Array.isArray(nextValue)) {
    return false;
  }

  const restSnapshot = ensureAnimModeRestPoseSnapshot(object);
  const rest = restSnapshot.get(targetName);
  const targetNode = findAnimationTargetNode(object, targetName);
  if (!targetNode) return false;
  if (context.nativeClip) {
    try {
      writeNativeFrame(context.nativeClip, targetNode, channel, selectedTime, nextValue, rest);
    } catch (error) {
      setAnimEditorStatus(error.message, 'error');
      return false;
    }
  } else {
    const initial = channel === 'position' ? rest?.position?.toArray() : context.restValue;
    upsertVectorTrackKeyframe(animationDef, targetName, channel, selectedTime, nextValue, initial);
  }
  targetNode[channel].set(...nextValue);
  object.updateWorldMatrix(true, true);

  if (!compile) {
    updateRigPreviewPose();
    refreshAnimModeEditor({ previewFrame: false });
    return true;
  }

  return commitAnimationEditorClip(statusMessage);
}

function ensureRigPreviewBindings() {
  if (rigPreview.bindingsReady) return;
  const { canvas } = getRigPreviewDom();
  if (!canvas) return;

  canvas.addEventListener('pointerdown', (event) => {
    if (!state.animationMode || event.button !== 0) return;
    const entry = pickRigPreviewEntry(event);
    if (!entry) return;
    event.preventDefault();
    setRigPreviewSelection(entry);
  });

  rigPreview.bindingsReady = true;
}

function refreshRigPreview(group = state.animationModeObject) {
  const desiredTargetName = rigPreview.selectedTargetName || animEditorState.trackKey || '';
  ensureRigPreviewRuntime();
  disposeRigPreviewHelper();

  if (!group?.isGroup) {
    setRigPreviewMessage('Select a group to preview its rig.', 'idle');
    return;
  }

  const skeletonId = group.userData?.skeletonId || null;
  let skeleton = skeletonId ? getSkeletonById(skeletonId) : null;
  const bones = [];
  if (group.userData.nativeGltf) group.traverse(node => {
    if (node.isBone && node.name) bones.push({ name: node.name, parent: node.parent?.isBone ? node.parent.name : null });
  });
  if (bones.length) skeleton = { bones };
  if (!skeleton?.bones?.length) {
    setRigPreviewMessage('This group has no skeleton assigned.', 'error');
    return;
  }

  const restWorldPositions = computeSkeletonWorldPositions(skeleton);
  const { helperGroup, boneEntries, lineEntries } = buildRigPreviewHelper(skeleton, restWorldPositions);
  const slotMap = group.userData?.slotMap || {};
  const slotBindings = group.userData?.slotBindings || skeleton.defaultBindings || {};

  rigPreview.group = group;
  rigPreview.skeleton = skeleton;
  rigPreview.targetMap = bones.length
    ? Object.fromEntries(bones.map(bone => [bone.name, bone.name]))
    : buildBoneToTargetMap(group, slotMap, slotBindings);
  rigPreview.nodeLookup = buildNamedNodeLookup(group);
  rigPreview.helperGroup = helperGroup;
  rigPreview.boneEntries = boneEntries.map((entry) => ({
    ...entry,
    targetName: rigPreview.targetMap[entry.bone.name] || '',
  }));
  rigPreview.lineEntries = lineEntries;
  rigPreview.scene.add(helperGroup);

  updateRigPreviewPose();
  if (desiredTargetName) {
    const desiredEntry = rigPreview.boneEntries.find((entry) => entry.targetName === desiredTargetName) || null;
    if (desiredEntry) {
      setRigPreviewSelection(desiredEntry, { syncEditor: false });
    } else {
      clearFramePointGizmo();
      updateRigPreviewSelectionVisuals();
    }
  } else {
    updateRigPreviewSelectionVisuals();
  }
  rigPreview.focusCenter.copy(new THREE.Box3().setFromObject(helperGroup).getCenter(new THREE.Vector3()));
  frameRigPreviewCamera(helperGroup);
  setRigPreviewMessage('LIVE', 'live');
  startRigPreviewLoop();
}

export function showTimelineForGroup(group) {
  if (state.animationMixer && state.animationMixer.getRoot() !== group) {
    handOver();
    stopAnimation();
  }
  const timeline = document.getElementById('animation-timeline');
  if (!timeline) return;
  if (!group || !group.userData?.animationClips?.length) {
    timeline.classList.add('hidden');
    refreshAnimModeEditor({ previewFrame: false });
    return;
  }
  timeline.classList.remove('hidden');
  const select = document.getElementById('anim-select');
  if (select) {
    const previousValue = select.value;
    select.innerHTML = '';
    group.userData.animations.forEach((anim, i) => {
      const option = document.createElement('option');
      option.value = i;
      option.textContent = anim.name || `Anim ${i + 1}`;
      select.appendChild(option);
    });
    if ([...select.options].some((option) => option.value === previousValue)) {
      select.value = previousValue;
    }
  }
  refreshAnimModeEditor();
}

export function getAnimGroup() {
  return state.animationMode ? state.animationModeObject : state.selectedMesh;
}

export function playAnim() {
  const group = getAnimGroup();
  if (!group || !group.userData?.animationClips?.length) return;
  togglePlayPause(group, getAnimSelectIdx());
  if (state.animationMode && !state.animationPlaying && state.animationAction) {
    animModeEditorJump(state.animationAction.time);
  }
}

export function stopAnim() {
  stopAnimation();
  state.livingClips.delete(getAnimGroup());
  if (state.animationMode) {
    animEditorState.cursor = null;
    animEditorState.keyframeIndex = 0;
    restoreGroupLocalPoseSnapshot(state.animationModeObject);
    refreshAnimModeEditor({ previewFrame: false });
    updateRigPreviewPose();
    syncFramePointProxyToSelection();
  }
}

export function onAnimSelectChange() {
  const group = getAnimGroup();
  if (!group || !group.userData?.animationClips?.length) return;
  animEditorState.keyframeIndex = 0;
  const playing = state.animationPlaying;
  stopAnimation();
  if (playing) {
    playAnimation(group, getAnimSelectIdx());
    refreshAnimModeEditor({ previewFrame: false });
    refreshAnimationList();
    return;
  }
  refreshAnimModeEditor();
  refreshAnimationList();
}

export function enterAnimationMode() {
  if (state.animationMode) return;
  const object = state.selectedMesh;
  if (!object || !object.isGroup) {
    showToast(t('selectGroupForAnimMode'));
    return;
  }

  ensureAnimationModeLayout();
  ensureFramePointGizmoBindings();
  stopAnimation();
  state.animationMode = true;
  state.animationModeObject = object;
  object.userData.animModeRestPoseSnapshot = captureGroupLocalPoseSnapshot(object);

  state.userObjects.children.forEach((child) => {
    hiddenDuringEdit.set(child, child.visible);
    if (child !== object) child.visible = false;
  });

  selectMesh(object);
  centerCameraOnSelected();

  const objectName = object.userData.name || 'Grupo';
  document.getElementById('left-panel')?.classList.add('hidden');
  document.getElementById('properties-panel')?.classList.add('hidden');
  document.getElementById('scene-info-view')?.classList.add('hidden');
  document.getElementById('anim-mode-preview-split')?.classList.remove('hidden');
  document.getElementById('anim-mode-rig-panel')?.classList.remove('hidden');
  document.getElementById('anim-mode-tools-panel')?.classList.remove('hidden');
  document.getElementById('anim-mode-panel')?.classList.remove('hidden');
  document.getElementById('anim-mode-bottom-dock')?.classList.remove('hidden');
  document.getElementById('anim-mode-banner')?.classList.remove('hidden');
  syncAnimModeSplitClasses();
  document.getElementById('anim-mode-obj-name').textContent = objectName;
  document.getElementById('anim-mode-banner-name').textContent = objectName;
  const leftToggleIcon = document.getElementById('toggle-left-icon');
  const rightToggleIcon = document.getElementById('toggle-right-icon');
  if (leftToggleIcon) {
    leftToggleIcon.innerHTML = document.getElementById('anim-mode-panel')?.classList.contains('panel-collapsed') ? '&#9654;' : '&#9664;';
  }
  if (rightToggleIcon) {
    rightToggleIcon.innerHTML = document.getElementById('right-panel')?.classList.contains('panel-collapsed') ? '&#9664;' : '&#9654;';
  }
  clearFramePointGizmo();
  state.transformControls.detach();

  ensureReferenceVideoBindings();
  ensurePoseLibraryLoaded();
  updateReferenceVideoUi();
  refreshPoseLibraryUi();
  refreshAnimationList();
  showTimelineForGroup(object);
  refreshRigPreview(object);
  scheduleAnimModeLayoutResize();
  showToast(t('animModeLabel') + (object.userData.name || 'Group'));
}

export function exitAnimationMode() {
  if (!state.animationMode) return;
  stopAnimation();
  pauseReferenceVideo();
  restoreGroupLocalPoseSnapshot(state.animationModeObject);

  for (const [child, visible] of hiddenDuringEdit) child.visible = visible;
  hiddenDuringEdit.clear();
  delete state.animationModeObject.userData.animModeRestPoseSnapshot;

  state.animationMode = false;
  state.animationModeObject = null;

  restoreDefaultAnimationModeLayout();
  document.getElementById('left-panel')?.classList.remove('hidden');
  document.getElementById('anim-mode-rig-panel')?.classList.add('hidden');
  document.getElementById('anim-mode-tools-panel')?.classList.add('hidden');
  document.getElementById('anim-mode-panel')?.classList.add('hidden');
  document.getElementById('anim-mode-bottom-dock')?.classList.add('hidden');
  document.getElementById('anim-mode-banner')?.classList.add('hidden');
  const leftToggleIcon = document.getElementById('toggle-left-icon');
  const rightToggleIcon = document.getElementById('toggle-right-icon');
  if (leftToggleIcon) {
    leftToggleIcon.innerHTML = document.getElementById('left-panel')?.classList.contains('panel-collapsed') ? '&#9654;' : '&#9664;';
  }
  if (rightToggleIcon) {
    rightToggleIcon.innerHTML = document.getElementById('right-panel')?.classList.contains('panel-collapsed') ? '&#9664;' : '&#9654;';
  }
  clearFramePointGizmo({ reattachSelection: true });
  disposeRigPreviewRuntime();
  animEditorState.trackKey = '';
  animEditorState.keyframeIndex = 0;
  animEditorState.cursor = null;

  if (state.selectedMesh) {
    document.getElementById('properties-panel')?.classList.remove('hidden');
    showTimelineForGroup(state.selectedMesh);
  } else {
    document.getElementById('scene-info-view')?.classList.remove('hidden');
  }

  scheduleAnimModeLayoutResize();
  showToast(t('backToScene'));
}

export function refreshAnimationList() {
  const list = document.getElementById('anim-mode-list');
  if (!list) return;
  list.replaceChildren();
  syncLibraryClipControls();

  const object = state.animationModeObject;
  if (!object) return;

  const animations = object.userData.animations || [];
  const activeIndex = getAnimSelectIdx();
  if (animations.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'text-zinc-500 text-[10px]';
    empty.textContent = t('noAnimations');
    list.appendChild(empty);
    return;
  }

  animations.forEach((anim, index) => {
    const row = document.createElement('div');
    const isActive = index === activeIndex;
    row.className = isActive
      ? 'flex items-center gap-2 bg-zinc-800 border border-[#ffcc00] px-3 py-2 rounded cursor-pointer'
      : 'flex items-center gap-2 bg-zinc-800 border border-zinc-700 px-3 py-2 rounded cursor-pointer hover:border-[#00ff88]/60';
    row.addEventListener('click', () => {
      const select = document.getElementById('anim-select');
      if (select) {
        select.value = String(index);
      }
      onAnimSelectChange();
      refreshAnimationList();
    });

    const name = document.createElement('span');
    name.className = 'flex-1 text-[10px] text-white truncate';
    name.textContent = anim.name || `Anim ${index + 1}`;

    const duration = document.createElement('span');
    duration.className = 'text-[10px] text-zinc-400';
    duration.textContent = anim.duration ? `${anim.duration.toFixed(1)}s` : '';

    const tracks = document.createElement('span');
    tracks.className = 'text-[10px] text-zinc-500';
    tracks.textContent = String(nativeClipAt(object, index)?.tracks.length ?? anim.tracks?.length ?? 0) + 't';

    const playButton = document.createElement('button');
    playButton.className = 'retro-button bg-[#ffcc00] text-black px-2 py-0.5 text-[10px] font-bold';
    playButton.textContent = say('PLAY');
    playButton.addEventListener('click', (event) => {
      event.stopPropagation();
      animModePlayClip(index);
    });

    const exportButton = document.createElement('button');
    exportButton.className = 'retro-button bg-zinc-800 text-[#00d0ff] border border-[#00d0ff] px-2 py-0.5 text-[10px]';
    exportButton.textContent = 'FP';
    exportButton.title = say('EXPORT FAST POSER');
    exportButton.addEventListener('click', (event) => {
      event.stopPropagation();
      animModeExportFastPoserClip(index);
    });

    const deleteButton = document.createElement('button');
    deleteButton.className = 'retro-button bg-red-600 text-white px-2 py-0.5 text-[10px]';
    deleteButton.textContent = 'X';
    deleteButton.addEventListener('click', (event) => {
      event.stopPropagation();
      animModeDeleteClip(index);
    });

    row.append(name, duration, tracks, playButton, exportButton, deleteButton);
    list.appendChild(row);
  });
}

export function animModeApplyLibraryClip() {
  const object = state.animationModeObject;
  const select = document.getElementById('anim-mode-library-clip-select');
  const clipName = String(select?.value || 'walk');

  if (!object) {
    const message = t('selectGroupForAnimMode');
    setLibraryClipStatus(message, 'error');
    showToast(message);
    return;
  }

  const eligibility = resolveImportEligibility(object);
  if (!eligibility.ok) {
    setLibraryClipStatus(eligibility.error, 'error');
    showToast(eligibility.error);
    return;
  }

  const skeleton = getSkeletonById('HUMANOID_STANDARD');
  const sourceClip = getStandardClipLibrary().find((clip) => clip.name === clipName);
  if (!skeleton || !sourceClip) {
    const message = t('standardClipMissing');
    setLibraryClipStatus(message, 'error');
    showToast(message);
    return;
  }

  object.updateWorldMatrix(true, true);
  const slotBindings = mergeSlotBindings(
    skeleton.defaultBindings || {},
    object.userData.slotBindings || {}
  );
  const boneToTarget = buildBoneToTargetMap(
    object,
    object.userData.slotMap,
    slotBindings
  );
  const positionScale = resolveSkeletonPositionScale(skeleton, object, boneToTarget);
  const translated = translateAnimForMesh(sourceClip, object, boneToTarget, { positionScale });
  const animationDef = {
    ...cloneAnimationDef(translated),
    name: sourceClip.name,
    source: 'standard-clip-library',
    sourceSkeletonId: skeleton.id,
    standardClipName: sourceClip.name,
  };

  if (!Array.isArray(animationDef.tracks) || animationDef.tracks.length === 0) {
    const message = t('standardClipNoTracks');
    setLibraryClipStatus(message, 'error');
    showToast(message);
    return;
  }

  const clip = compileAnimation(animationDef, object);
  if (!clip) {
    const message = t('standardClipNoTracks');
    setLibraryClipStatus(message, 'error');
    showToast(message);
    return;
  }

  stopAnimation();
  const index = upsertLibraryClip(object, animationDef, clip);
  showTimelineForGroup(object);
  const timelineSelect = document.getElementById('anim-select');
  if (timelineSelect) timelineSelect.value = String(index);
  refreshAnimationList();
  refreshRigPreview(object);
  refreshAnimModeEditor({ previewFrame: false });
  playAnimation(object, index);

  const message = t('standardClipApplied', { name: sourceClip.name });
  setLibraryClipStatus(message, 'ok');
  showToast(message);
}

export function animModeNewClip() {
  const object = state.animationModeObject;
  if (!object) return;
  const entries = getEditablePointEntries(object);
  const entry = entries.find(item => item.targetName === animEditorState.trackKey)
    || entries.find(item => findAnimationTargetNode(object, item.targetName) !== object);
  const node = entry && findAnimationTargetNode(object, entry.targetName);
  if (!node) return setAnimEditorStatus(say('Select a group with pieces that can be animated.'), 'error');
  stopAnimation();
  restoreGroupLocalPoseSnapshot(object);
  const list = object.userData.animations || [];
  let n = list.length + 1;
  while (list.some(anim => anim.name === 'Clip ' + n)) n++;
  const definition = { name: 'Clip ' + n, duration: 2, loop: true, tracks: [{
    target: entry.targetName, property: 'position', interpolation: 'linear',
    keyframes: [0, 1, 2].map(time => ({ time, value: node.position.toArray() })),
  }] };
  const clip = compileAnimation(definition, object);
  if (!clip) return setAnimEditorStatus(say('The track could not be created.'), 'error');
  const index = upsertLibraryClip(object, definition, clip);
  if (object.userData.nativeGltf) {
    object.userData.animations[index] = { ...definition, tracks: [] };
    (object.userData.gltfAnimations ||= [])[index] = THREE.AnimationClip.toJSON(clip);
  }
  animEditorState.trackKey = entry.targetName;
  animEditorState.keyframeIndex = 1;
  showTimelineForGroup(object);
  document.getElementById('anim-select').value = String(index);
  animEditorState.keyframeIndex = 1;
  refreshAnimModeEditor();
  refreshAnimationList();
  setAnimEditorStatus(say('Edit the middle pose and press SAVE FRAME. The piece will go back to the first pose.'), 'success');
}

export function animModeEditorJump(time) {
  const { animationDef } = getCurrentAnimationEditorContext();
  if (!animationDef || !Number.isFinite(time)) return;
  animEditorState.cursor = { clip: animationDef, time: THREE.MathUtils.clamp(time, 0, animationDef.duration) };
  const { frameTimes } = getCurrentAnimationEditorContext();
  animEditorState.keyframeIndex = frameTimes.findIndex(t => Math.abs(t - animEditorState.cursor.time) < 1e-6);
  refreshAnimModeEditor();
}

export function animModeEditorChangeTrack() {
  const { trackSelect } = getAnimEditorDom();
  animEditorState.trackKey = String(trackSelect?.value || '');
  const selectedEntry = getRigPreviewEntryForTarget(animEditorState.trackKey);
  if (selectedEntry) {
    setRigPreviewSelection(selectedEntry, { syncEditor: false });
  }
  refreshAnimModeEditor({ previewFrame: false });
}

export function animModeEditorScrubFrame() {
  const { frameSlider } = getAnimEditorDom();
  animEditorState.keyframeIndex = Math.max(0, Number.parseInt(frameSlider?.value || '0', 10) || 0);
  refreshAnimModeEditor();
}

export function animModeEditorPrevFrame() {
  animEditorState.keyframeIndex = Math.max(0, animEditorState.keyframeIndex - 1);
  refreshAnimModeEditor();
}

export function animModeEditorNextFrame() {
  const { frameTimes } = getCurrentAnimationEditorContext();
  const maxIndex = Math.max((frameTimes?.length || 1) - 1, 0);
  animEditorState.keyframeIndex = Math.min(maxIndex, animEditorState.keyframeIndex + 1);
  refreshAnimModeEditor();
}

export function animModeEditorPreviewFrame() {
  refreshAnimModeEditor({ previewFrame: true });
}

export function animModeLoadReferenceVideo(event) {
  loadReferenceVideo(event);
}

export function animModeClearReferenceVideo() {
  clearReferenceVideo();
}

export async function animModeToggleReferenceVideoPlayback() {
  await toggleReferenceVideoPlayback();
}

export function animModeReferenceVideoPrevFrame() {
  referenceVideoPrevFrame();
}

export function animModeReferenceVideoNextFrame() {
  referenceVideoNextFrame();
}

export function animModeSetReferenceVideoSpeed(speed) {
  setReferenceVideoSpeed(speed);
}

function getPoseLibraryControllerContext() {
  return {
    getCurrentAnimationEditorContext,
    getKeyframeIndex: () => animEditorState.keyframeIndex,
    applyAnimationDefinitionAtTime,
    refreshRigPreview,
    refreshAnimationList,
    showTimelineForGroup,
    refreshAnimModeEditor,
  };
}

export function animModeSelectPose() {
  selectPose();
}

export function animModeSavePoseToLibrary() {
  savePoseToLibrary();
}

export function animModePreviewPose() {
  previewPose({ refreshRigPreview });
}

export function animModeApplyPoseToFrame() {
  applyPoseToFrame(getPoseLibraryControllerContext());
}

export function animModeDeletePose() {
  deletePose();
}

export function animModeExportPoseLibrary() {
  exportPoseLibrary();
}

export async function animModeImportPoseLibrary(event) {
  await importPoseLibrary(event);
}

export function animModePlayClip(index) {
  const object = state.animationModeObject;
  if (!object || !object.userData?.animationClips?.[index]) return;
  const select = document.getElementById('anim-select');
  if (select) select.value = index;
  animEditorState.keyframeIndex = 0;
  refreshAnimModeEditor({ previewFrame: false });
  stopAnimation();
  playAnimation(object, index);
  refreshAnimationList();
}

export function animModeDeleteClip(index) {
  const object = state.animationModeObject;
  if (!object) return;
  stopAnimation();
  if (object.userData.animations) object.userData.animations.splice(index, 1);
  if (object.userData.animationClips) object.userData.animationClips.splice(index, 1);
  object.userData.gltfAnimations?.splice(index, 1);
  refreshAnimationList();
  showTimelineForGroup(object);
  refreshRigPreview(object);
  refreshAnimModeEditor({ previewFrame: false });
  showToast(t('animDeleted'));
}

export function animModeExportFastPoserClip(index) {
  const object = state.animationModeObject;
  const animationDef = object?.userData?.animations?.[index];
  if (!object || !animationDef) return;

  const exported = convertAnimationDefinitionToFastPoserAsset(animationDef, object);
  if (!exported.success) {
    showToast(exported.error || 'Could not export Fast Poser animation');
    return;
  }

  const fileStem = sanitizeFileStem(animationDef.name || `${object.userData?.name || object.name || 'group'}_${index + 1}`);
  downloadJsonFile(exported.data, `${fileStem}.fast-poser.animation.json`);
  showToast('Fast Poser animation exported');
}

export function animModeImportAnim() {
  const text = document.getElementById('anim-mode-textarea')?.value?.trim();
  const errorElement = document.getElementById('anim-mode-import-error');
  if (!text) {
    if (errorElement) errorElement.textContent = t('pasteAnimJson');
    return;
  }

  const object = state.animationModeObject;
  if (!object) {
    if (errorElement) errorElement.textContent = t('noActiveObject');
    return;
  }

  const result = importAnimationToGroup(text, object);
  if (result.success) {
    document.getElementById('anim-mode-textarea').value = '';
    if (errorElement) errorElement.textContent = result.warnings ? result.warnings.join(' | ') : '';
    refreshAnimationList();
    showTimelineForGroup(object);
    refreshRigPreview(object);
    refreshAnimModeEditor();
    return;
  }

  if (errorElement) errorElement.textContent = result.error;
}

export function animModeEditorApply() {
  const context = getCurrentAnimationEditorContext();
  const { selectedPointEntry } = context;
  const dom = getAnimEditorDom();
  if (!selectedPointEntry) {
    setAnimEditorStatus('Select a point before saving this frame.', 'error');
    return;
  }

  const nextValue = [dom.xInput, dom.yInput, dom.zInput].map(input => input.valueAsNumber);
  if (!nextValue.every(Number.isFinite)) {
    setAnimEditorStatus(say('Enter valid values for X, Y and Z.'), 'error');
    return;
  }
  applyPointPositionToCurrentFrame(
    selectedPointEntry.targetName,
    context.channel === 'rotation' ? nextValue.map(THREE.MathUtils.degToRad) : nextValue,
    { channel: context.channel, compile: true, statusMessage: `Saved ${selectedPointEntry.targetName} at frame ${animEditorState.keyframeIndex + 1}.` }
  );
}

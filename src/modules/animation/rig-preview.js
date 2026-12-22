// The small view of the skeleton in animation mode: its scene, its loop and
// what is picked in it.
import * as THREE from 'three';
import { state } from '../shared/state.js';
import { isAnimModeSplitPreviewActive } from './anim-mode-layout.js';

export const rigPreview = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  helperGroup: null,
  boneEntries: [],
  lineEntries: [],
  targetMap: {},
  nodeLookup: new Map(),
  skeleton: null,
  group: null,
  focusCenter: new THREE.Vector3(0, 1.8, 0),
  frameId: 0,
  selectedBoneName: '',
  selectedTargetName: '',
  raycaster: new THREE.Raycaster(),
  pointer: new THREE.Vector2(),
  dragActive: false,
  dragMoved: false,
  dragBoneName: '',
  dragTargetName: '',
  dragTargetNode: null,
  dragPlane: new THREE.Plane(),
  dragOffset: new THREE.Vector3(),
  dragPointWorld: new THREE.Vector3(),
  bindingsReady: false,
};

export function getRigPreviewDom() {
  return {
    viewport: document.getElementById('anim-mode-rig-viewport'),
    canvas: document.getElementById('anim-mode-rig-canvas'),
    empty: document.getElementById('anim-mode-rig-empty'),
    status: document.getElementById('anim-mode-rig-status'),
  };
}

export function setRigPreviewMessage(message, mode = 'idle') {
  const { empty, status } = getRigPreviewDom();
  if (status) {
    status.textContent = message;
    status.className = mode === 'live'
      ? 'text-[#00ff88] text-[8px]'
      : mode === 'error'
        ? 'text-rose-300 text-[8px]'
        : 'text-zinc-500 text-[8px]';
  }
  if (empty) {
    empty.classList.toggle('hidden', mode === 'live');
    if (mode !== 'live') {
      empty.textContent = message;
    }
  }
}

export function resizeRigPreviewViewport() {
  const { viewport, canvas } = getRigPreviewDom();
  if (!viewport || !canvas || !rigPreview.renderer || !rigPreview.camera) return false;

  const width = Math.max(viewport.clientWidth || 0, 1);
  const height = Math.max(viewport.clientHeight || 0, 1);
  const resized = canvas.width !== width || canvas.height !== height;

  if (resized) {
    canvas.width = width;
    canvas.height = height;
    rigPreview.renderer.setSize(width, height, false);
    rigPreview.camera.aspect = width / height;
    rigPreview.camera.updateProjectionMatrix();
  }

  return resized;
}

export function frameRigPreviewCamera(object3D, fallbackCenter = new THREE.Vector3(0, 1.8, 0)) {
  if (!rigPreview.camera || !rigPreview.controls) return;

  const box = object3D ? new THREE.Box3().setFromObject(object3D) : null;
  if (!box || box.isEmpty()) {
    rigPreview.focusCenter.copy(fallbackCenter);
    rigPreview.controls.target.copy(fallbackCenter);
    rigPreview.camera.position.copy(fallbackCenter).add(new THREE.Vector3(6, 5, 8));
    rigPreview.camera.lookAt(fallbackCenter);
    rigPreview.controls.update();
    return;
  }

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxSize = Math.max(size.x, size.y, size.z, 1);
  const fitHeight = maxSize / (2 * Math.tan(THREE.MathUtils.degToRad(rigPreview.camera.fov / 2)));
  const fitWidth = fitHeight / Math.max(rigPreview.camera.aspect, 0.1);
  const distance = Math.max(fitHeight, fitWidth, 4) * 1.35;
  const offset = new THREE.Vector3(1.05, 0.8, 1.1).normalize().multiplyScalar(distance);

  rigPreview.focusCenter.copy(center);
  rigPreview.controls.target.copy(center);
  rigPreview.camera.position.copy(center).add(offset);
  rigPreview.camera.lookAt(center);
  rigPreview.controls.update();
}

export function disposeRigPreviewHelper() {
  if (rigPreview.helperGroup && rigPreview.scene) {
    rigPreview.scene.remove(rigPreview.helperGroup);
  }
  rigPreview.helperGroup = null;
  rigPreview.boneEntries = [];
  rigPreview.lineEntries = [];
  rigPreview.targetMap = {};
  rigPreview.nodeLookup = new Map();
  rigPreview.skeleton = null;
  rigPreview.group = null;
  rigPreview.selectedBoneName = '';
  rigPreview.selectedTargetName = '';
}

export function disposeRigPreviewRuntime() {
  if (rigPreview.frameId) {
    cancelAnimationFrame(rigPreview.frameId);
    rigPreview.frameId = 0;
  }
  rigPreview.dragActive = false;
  rigPreview.dragMoved = false;
  rigPreview.dragBoneName = '';
  rigPreview.dragTargetName = '';
  rigPreview.dragTargetNode = null;
  disposeRigPreviewHelper();
  rigPreview.controls?.dispose?.();
  rigPreview.renderer?.dispose?.();
  rigPreview.renderer = null;
  rigPreview.scene = null;
  rigPreview.camera = null;
  rigPreview.controls = null;
}

function syncRigPreviewCameraToMainViewport() {
  if (!state.camera || !rigPreview.camera) return;

  rigPreview.camera.fov = state.camera.fov;
  rigPreview.camera.near = state.camera.near;
  rigPreview.camera.far = state.camera.far;
  rigPreview.camera.zoom = state.camera.zoom;
  rigPreview.camera.up.copy(state.camera.up);
  rigPreview.camera.position.copy(state.camera.position);
  rigPreview.camera.quaternion.copy(state.camera.quaternion);
  rigPreview.camera.updateProjectionMatrix();
}

export function updateRigPreviewPose() {
  if (!rigPreview.group || !rigPreview.helperGroup) return;

  const worldPosition = new THREE.Vector3();
  const accumulatedCenter = new THREE.Vector3();
  let visibleCount = 0;
  rigPreview.group.updateWorldMatrix(true, true);

  rigPreview.boneEntries.forEach((entry) => {
    const boneName = entry.bone.name;
    const targetName = rigPreview.targetMap[boneName];
    const targetNode = targetName ? rigPreview.nodeLookup.get(targetName) : null;

    if (targetNode) {
      targetNode.getWorldPosition(worldPosition);
      entry.node.position.copy(worldPosition);
      entry.node.visible = true;
      accumulatedCenter.add(worldPosition);
      visibleCount += 1;
      return;
    }

    entry.node.position.copy(rigPreview.group.localToWorld(entry.restPosition.clone()));
    entry.node.visible = true;
    accumulatedCenter.add(entry.node.position);
    visibleCount += 1;
  });

  rigPreview.lineEntries.forEach(({ parentEntry, childEntry, line }) => {
    const positions = line.geometry.attributes.position;
    positions.setXYZ(0, parentEntry.node.position.x, parentEntry.node.position.y, parentEntry.node.position.z);
    positions.setXYZ(1, childEntry.node.position.x, childEntry.node.position.y, childEntry.node.position.z);
    positions.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    line.visible = parentEntry.node.visible && childEntry.node.visible;
  });

  updateRigPreviewSelectionVisuals();
  if (visibleCount > 0) {
    rigPreview.focusCenter.copy(accumulatedCenter.multiplyScalar(1 / visibleCount));
  }
}

export function updateRigPreviewSelectionVisuals() {
  rigPreview.boneEntries.forEach((entry) => {
    const isSelected = !!rigPreview.selectedTargetName && entry.targetName === rigPreview.selectedTargetName;
    entry.sphere.material.color.setHex(isSelected ? 0xffcc00 : 0x00ffff);
    entry.sphere.material.wireframe = !isSelected;
    entry.sphere.scale.setScalar(isSelected ? 1.35 : 1);
  });
}

export function getRigPreviewEntryForTarget(targetName) {
  return rigPreview.boneEntries.find((entry) => entry.targetName === targetName) || null;
}

function setRigPreviewPointerFromEvent(event) {
  const { canvas } = getRigPreviewDom();
  if (!canvas || !rigPreview.camera) return false;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;

  rigPreview.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  rigPreview.pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  rigPreview.raycaster.setFromCamera(rigPreview.pointer, rigPreview.camera);
  return true;
}

export function pickRigPreviewEntry(event) {
  if (!setRigPreviewPointerFromEvent(event)) return null;
  const intersections = rigPreview.raycaster.intersectObjects(
    rigPreview.boneEntries.map((entry) => entry.sphere),
    false
  );
  if (!intersections.length) return null;

  const hitSphere = intersections[0].object;
  return rigPreview.boneEntries.find((entry) => entry.sphere === hitSphere) || null;
}

export function startRigPreviewLoop() {
  if (rigPreview.frameId) return;

  const animate = () => {
    if (!state.animationMode || !rigPreview.renderer || !rigPreview.scene || !rigPreview.camera) {
      rigPreview.frameId = 0;
      return;
    }

    rigPreview.frameId = requestAnimationFrame(animate);
    resizeRigPreviewViewport();
    updateRigPreviewPose();
    if (isAnimModeSplitPreviewActive()) {
      rigPreview.controls.enabled = false;
      syncRigPreviewCameraToMainViewport();
    } else {
      rigPreview.controls.enabled = true;
      rigPreview.controls?.update();
    }
    rigPreview.renderer.render(rigPreview.scene, rigPreview.camera);
  };

  animate();
}

export function getAnimModeRigPreviewDiagnostics() {
  const { viewport, canvas, empty, status } = getRigPreviewDom();
  const splitHost = document.getElementById('anim-mode-preview-split');
  const modelStage = document.getElementById('anim-mode-model-stage');
  const rigStage = document.getElementById('anim-mode-rig-stage');
  return {
    animationMode: !!state.animationMode,
    groupTemplateId: rigPreview.group?.userData?.templateId || null,
    skeletonId: rigPreview.skeleton?.id || null,
    hasRenderer: !!rigPreview.renderer,
    hasScene: !!rigPreview.scene,
    hasCamera: !!rigPreview.camera,
    helperAttached: !!(rigPreview.helperGroup && rigPreview.scene?.children?.includes(rigPreview.helperGroup)),
    boneCount: rigPreview.boneEntries.length,
    lineCount: rigPreview.lineEntries.length,
    mappedBoneCount: Object.keys(rigPreview.targetMap || {}).length,
    selectedTargetName: rigPreview.selectedTargetName || '',
    splitHidden: !!splitHost?.classList.contains('hidden'),
    modelStageHidden: !!modelStage?.classList.contains('hidden'),
    rigStageHidden: !!rigStage?.classList.contains('hidden'),
    viewportSize: viewport
      ? { width: viewport.clientWidth || 0, height: viewport.clientHeight || 0 }
      : { width: 0, height: 0 },
    canvasSize: canvas
      ? {
          clientWidth: canvas.clientWidth || 0,
          clientHeight: canvas.clientHeight || 0,
          width: canvas.width || 0,
          height: canvas.height || 0,
        }
      : { clientWidth: 0, clientHeight: 0, width: 0, height: 0 },
    statusText: status?.textContent || '',
    emptyHidden: !!empty?.classList.contains('hidden'),
  };
}

import * as THREE from 'three';
import { state } from '../shared/state.js';
import { updatePropertiesPanel, clearPropertiesPanel, showMultiSelectionPanel, updateExportButtonText } from './ui.js';
import { raycastBones } from './scene.js';
import { t } from '../shared/i18n.js';
import { emit, on } from '../../event-bus.js';
import { stopAnimation } from '../animation/animation.js';

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function getMeshFromIntersect(intersects) {
  if (intersects.length === 0) return null;
  let obj = intersects[0].object;
  if (!obj.isMesh) return null;
  // PNG-derived models are authored and exported as one editable group. Selecting
  // an individual front/side mesh would hide the editor action and could export
  // only half of the model, so always promote a hit to that recipe root.
  let ancestor = obj;
  while (ancestor && ancestor !== state.userObjects) {
    if (ancestor.isGroup && ancestor.userData?.pngModelSource?.dataURL) return ancestor;
    ancestor = ancestor.parent;
  }
  // If the mesh is inside a PivotGroup, return the PivotGroup as selection target
  if (obj.parent && obj.parent.userData.isPivot) {
    return obj.parent;
  }
  return obj;
}

export function onMouseDown(event) {
  if (state.transformControls.dragging) return;

  const rect = state.renderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, state.camera);
  const intersects = raycaster.intersectObjects(state.userObjects.children, true);
  const mesh = getMeshFromIntersect(intersects);

  if ((event.ctrlKey || event.metaKey) && !state.animationMode) {
    // Multi-selection toggle (disabled in animation mode)
    if (mesh) {
      if (state.selectedMeshes.has(mesh)) {
        removeFromMultiSelection(mesh);
      } else {
        addToMultiSelection(mesh);
      }
      updateSelectionUI();
    }
    return;
  }

  // In animation mode, keep the group selected — don't allow changing selection
  if (state.animationMode) return;

  // Bones interaction
  if (state.bonesVisible) {
    const pivotFromBone = raycastBones(raycaster);
    if (pivotFromBone) {
      // Shift+click on a bone: attach currently selected bone to clicked bone
      if (event.shiftKey && state.selectedMesh && state.selectedMesh.userData.isPivot && pivotFromBone !== state.selectedMesh) {
        emit('bone:attach', pivotFromBone);
        return;
      }
      // Normal click on bone: select it
      deselectAll();
      selectMesh(pivotFromBone);
      return;
    }
  }

  // Normal click
  if (mesh) {
    deselectAll();
    selectMesh(mesh);
  } else {
    deselectAll();
  }
}

export function onDoubleClick(event) {
  const rect = state.renderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, state.camera);
  const intersects = raycaster.intersectObjects(state.userObjects.children, true);
  const mesh = getMeshFromIntersect(intersects);

  if (mesh) {
    // Traverse up past any PivotGroup parents to find the root Group (direct child of userObjects)
    let target = mesh;
    while (target.parent && target.parent !== state.userObjects) {
      target = target.parent;
    }
    if (target && target !== mesh && target.isGroup) {
      deselectAll();
      selectMesh(target);
    }
  }
}

<<<<<<< HEAD
// A figure with a painted skin keeps its colours while it is selected.
const strength = new WeakMap();

function highlightMesh(mesh) {
  const mark = (node) => {
    const material = node.isMesh && node.material;
    if (!material?.emissive) return;
    const original = material.emissive.clone();
    strength.set(original, material.emissiveIntensity);
    state.originalEmissive.set(node.uuid, original);
    material.emissive = new THREE.Color(0x4488ff);
    material.emissiveIntensity = node.isSkinnedMesh ? 0.06 : 0.4;
  };
  // If it's a Group, highlight all children
  if (mesh.isGroup) mesh.traverse(mark);
  else mark(mesh);
}

function unhighlightMesh(mesh) {
  const restore = (node) => {
    if (!node.isMesh) return;
    const original = state.originalEmissive.get(node.uuid);
    if (original && node.material?.emissive) {
      node.material.emissive.copy(original);
      node.material.emissiveIntensity = strength.get(original) ?? 0;
    }
    state.originalEmissive.delete(node.uuid);
  };
  if (mesh.isGroup) mesh.traverse(restore);
  else restore(mesh);
=======
// Lamps and game finishes have their own glow. Keep its strength with its color.
function rememberGlow(mesh) {
  const original = mesh.material.emissive.clone();
  original.intensity = mesh.material.emissiveIntensity;
  state.originalEmissive.set(mesh.uuid, original);
}

function highlightMesh(mesh) {
  if (mesh.isMesh && mesh.material && mesh.material.emissive) {
    rememberGlow(mesh);
    mesh.material.emissive = new THREE.Color(0x4488ff);
    mesh.material.emissiveIntensity = 0.4;
  }
  // If it's a Group, highlight all children
  if (mesh.isGroup) {
    mesh.traverse((child) => {
      if (child.isMesh && child.material && child.material.emissive) {
        rememberGlow(child);
        child.material.emissive = new THREE.Color(0x4488ff);
        child.material.emissiveIntensity = 0.4;
      }
    });
  }
}

function unhighlightMesh(mesh) {
  if (mesh.isMesh) {
    const orig = state.originalEmissive.get(mesh.uuid);
    if (orig && mesh.material && mesh.material.emissive) {
      mesh.material.emissive.copy(orig);
      mesh.material.emissiveIntensity = orig.intensity;
    }
    state.originalEmissive.delete(mesh.uuid);
  }
  if (mesh.isGroup) {
    mesh.traverse((child) => {
      if (child.isMesh) {
        const orig = state.originalEmissive.get(child.uuid);
        if (orig && child.material && child.material.emissive) {
          child.material.emissive.copy(orig);
          child.material.emissiveIntensity = orig.intensity;
        }
        state.originalEmissive.delete(child.uuid);
      }
    });
  }
>>>>>>> 6ce96bd (Fix editor undo, scene reset, multi-object drags and late session closes)
}

export function selectMesh(mesh) {
  // If coming from multi-selection, clear it first
  if (state.selectedMeshes.size > 0) {
    deselectAll();
  }
  deselect();

  state.selectedMesh = mesh;
  state.transformControls.attach(mesh);
  highlightMesh(mesh);

  const sceneInfo = document.getElementById('scene-info-view');
  if (sceneInfo) sceneInfo.classList.add('hidden');
  document.getElementById('properties-panel').classList.remove('hidden');
  document.getElementById('selected-name').textContent = mesh.userData.name || 'Mesh';
  updatePropertiesPanel();
  updateExportButtonText();
  // Show timeline if group has animations
  emit('animation:show-timeline', mesh);
}

export function deselect() {
  if (state.selectedMesh) {
    unhighlightMesh(state.selectedMesh);
    state.transformControls.detach();
    state.selectedMesh = null;
  }
  clearPropertiesPanel();
}

// ── Multi-selection proxy ──────────────────────────────────────────

function ensureProxy() {
  if (!state.multiSelectProxy) {
    state.multiSelectProxy = new THREE.Object3D();
    state.multiSelectProxy.userData.isProxy = true;
    state.scene.add(state.multiSelectProxy);
  }
  return state.multiSelectProxy;
}

function removeProxy() {
  if (state.multiSelectProxy) {
    state.transformControls.detach();
    state.scene.remove(state.multiSelectProxy);
    state.multiSelectProxy = null;
  }
}

/** Reposition the proxy at the center of all selected objects. */
export function updateProxyPosition() {
  if (state.selectedMeshes.size < 2) return;
  const proxy = ensureProxy();
  const center = new THREE.Vector3();
  state.selectedMeshes.forEach((obj) => {
    const wp = new THREE.Vector3();
    obj.getWorldPosition(wp);
    center.add(wp);
  });
  center.divideScalar(state.selectedMeshes.size);
  proxy.position.copy(center);
  proxy.rotation.set(0, 0, 0);
  proxy.scale.set(1, 1, 1);
  state.transformControls.attach(proxy);
}

function addToMultiSelection(mesh) {
  // If there was a single selection, move it to multi
  if (state.selectedMesh && !state.selectedMeshes.has(state.selectedMesh)) {
    state.selectedMeshes.add(state.selectedMesh);
    // Already highlighted; detach transform from single
    state.transformControls.detach();
    state.selectedMesh = null;
  }

  state.selectedMeshes.add(mesh);
  highlightMesh(mesh);
  updateProxyPosition();
}

function removeFromMultiSelection(mesh) {
  state.selectedMeshes.delete(mesh);
  unhighlightMesh(mesh);

  // If only one left, switch to single selection
  if (state.selectedMeshes.size === 1) {
    const remaining = state.selectedMeshes.values().next().value;
    state.selectedMeshes.clear();
    removeProxy();
    selectMesh(remaining);
    return;
  }
  if (state.selectedMeshes.size === 0) {
    removeProxy();
    clearPropertiesPanel();
    return;
  }
  updateProxyPosition();
}

function updateSelectionUI() {
  const count = state.selectedMeshes.size;
  if (count > 1) {
    document.getElementById('selected-name').textContent = t('nObjects', { n: count });
    document.getElementById('properties-panel').classList.remove('hidden');
    showMultiSelectionPanel();
  } else if (count === 1) {
    const mesh = state.selectedMeshes.values().next().value;
    state.selectedMeshes.clear();
    removeProxy();
    selectMesh(mesh);
  }
}

export function deselectAll() {
  // Clear multi-selection
  state.selectedMeshes.forEach((mesh) => unhighlightMesh(mesh));
  state.selectedMeshes.clear();
  removeProxy();

  // Clear single selection
  if (state.selectedMesh) {
    unhighlightMesh(state.selectedMesh);
    state.transformControls.detach();
    state.selectedMesh = null;
  }
  clearPropertiesPanel();
  updateExportButtonText();
  // Hide timeline (but keep it in animation mode)
  if (!state.animationMode) {
    stopAnimation();
    const timeline = document.getElementById('animation-timeline');
    if (timeline) timeline.classList.add('hidden');
  }
}

// Listen for proxy position updates from scene.js (avoids circular import)
on('proxy:update-position', () => updateProxyPosition());

/**
 * Toggle an object in/out of multi-selection. Used by lists with Ctrl+click.
 */
export function toggleMultiSelect(mesh) {
  if (state.selectedMeshes.has(mesh)) {
    removeFromMultiSelection(mesh);
  } else {
    addToMultiSelection(mesh);
  }
  updateSelectionUI();
}

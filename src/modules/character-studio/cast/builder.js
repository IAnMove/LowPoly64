import { buildGroupFromDefinition } from '../../viewport/definition-build.js';
import { rebuildRigAnimationsForGroup } from '../../animation/rigging-utils.js';
import { createCastDefinition } from './geometry.js';
import { resolveCast } from './catalog.js';

export function disposeCast(group) {
  group?.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) material.dispose();
  });
}
function clonePart(original) {
  const part = original.clone(true);
  part.traverse((child) => {
    if (!child.isMesh) return;
    child.geometry = child.geometry.clone();
    child.material = Array.isArray(child.material) ? child.material.map((m) => m.clone()) : child.material.clone();
  });
  return part;
}
function preserveEdits(group, target, definition) {
  // Compare two pristine recipes, never the previous preview. Unaffected parts
  // keep their authored meshes, transforms and any additional children.
  const prior = createCastDefinition(target.userData.castRecipe);
  const before = new Map(prior.pieces.map((piece) => [piece.name, piece]));
  const next = new Map(definition.pieces.map((piece) => [piece.name, piece]));
  const source = new Map();
  target.traverse((node) => {
    if (node.userData.isPivot) source.set(node.name, node);
  });
  const pivots = [];
  group.traverse((node) => {
    if (node.userData.isPivot) pivots.push(node);
  });
  for (const pivot of pivots) {
    const original = source.get(pivot.name);
    if (!original) continue;
    const old = before.get(pivot.name);
    const fresh = next.get(pivot.name);
    const unchanged = JSON.stringify(old) === JSON.stringify(fresh);
    if (original.userData.agentId) pivot.userData.agentId = original.userData.agentId;
    if (unchanged) {
      pivot.position.copy(original.position);
      pivot.quaternion.copy(original.quaternion);
      pivot.scale.copy(original.scale);
      pivot.visible = original.visible;
      for (const mesh of pivot.children.filter((child) => child.isMesh)) {
        pivot.remove(mesh);
        disposeCast(mesh);
      }
    }
    const primary = old?.geometry.type === 'label' ? null : original.children.find((node) => node.isMesh);
    for (const node of original.children) {
      if (node.userData.isPivot && before.has(node.name)) continue;
      if (node === primary && !unchanged) continue;
      pivot.add(clonePart(node));
    }
  }
  for (const node of target.children) if (!before.has(node.name)) group.add(clonePart(node));
  group.position.copy(target.position);
  group.quaternion.copy(target.quaternion);
  group.scale.copy(target.scale);
  group.visible = target.visible;
  if (target.userData.agentId) group.userData.agentId = target.userData.agentId;
  if (target.userData.animations) group.userData.animations = structuredClone(target.userData.animations);
}
export function buildCastGroup(input, target = null) {
  const plan = resolveCast(input);
  const def = createCastDefinition(plan);
  const group = buildGroupFromDefinition(def, { compileAnimations: false });
  group.name = plan.name;
  group.rotation.y = Math.PI;
  Object.assign(group.userData, {
    name: plan.name,
    castRecipe: plan,
    archetype: def.archetype,
    slotMap: def.slotMap,
    skeletonId: def.skeletonId,
    animationProfile: def.animationProfile,
    slotBindings: def.slotBindings,
    humanoidRigMode: 'standard',
    characterDesignRevision: target?.userData.characterDesignRevision || 0,
  });
  if (target?.userData.castRecipe) preserveEdits(group, target, def);
  rebuildRigAnimationsForGroup(group, { skeletonId: def.skeletonId, animationProfile: def.animationProfile });
  group.updateMatrixWorld(true);
  return group;
}

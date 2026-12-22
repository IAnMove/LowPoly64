import { rebuildRigAnimationsForGroup } from '../animation/rigging-utils.js';
import { t } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { pushAction } from '../shared/undo.js';
import { buildGroupFromDefinition } from './definition-build.js';
import { ensureDefaultFaceMode } from './face-mode.js';
import { normalizeHumanoidTemplateGroup, normalizeLegacyHumanoidAnimations, shouldApplyHumanoidFacing } from './humanoid-rig.js';
import { selectMesh, deselect } from './selection.js';
import { TEMPLATE_EDITION, getTemplateRegistry } from './template-registry.js';
import { findTemplateSpawnPosition } from './template-spawn.js';

// Loading this module loads the whole catalogue. The list on screen only needs
// template-catalog.js, and code that builds its own pieces, definition-build.js.
export { buildGroupFromDefinition };

export function instantiateTemplateDefinition(def) {
  const group = buildGroupFromDefinition(def);
  group.userData.templateId = def.id || null;
  if (def._templateEdition) group.userData.templateEdition = def._templateEdition;

  if (def._archetypeMeta) {
    const meta = def._archetypeMeta;
    group.userData.archetype = meta.archetype;
    group.userData.slotMap = Object.fromEntries(
      Object.entries(meta.slotMap || {}).map(([slotId, names]) => [slotId, Array.isArray(names) ? [...names] : []])
    );
    group.userData.animationProfile = meta.animationProfile || null;
    group.userData.skeletonId = meta.skeletonId || null;
    if (meta.slotBindings) {
      group.userData.slotBindings = Object.fromEntries(
        Object.entries(meta.slotBindings || {}).map(([slotId, names]) => [slotId, Array.isArray(names) ? [...names] : []])
      );
    }
  }

  normalizeHumanoidTemplateGroup(group, def);
  normalizeLegacyHumanoidAnimations(group);

  if (group.userData.skeletonId || group.userData.animationProfile) {
    const { skeleton } = rebuildRigAnimationsForGroup(group, {
      skeletonId: group.userData.skeletonId || undefined,
      animationProfile: group.userData.animationProfile,
    });
    if (skeleton?.defaultBindings && !group.userData.slotBindings) {
      group.userData.slotBindings = { ...skeleton.defaultBindings };
    }
  }

  if (shouldApplyHumanoidFacing(def, group.userData)) {
    group.rotation.y = Math.PI;
    group.userData.defaultFacingYaw = Math.PI;
  }

  if (def.faceMode) group.userData.faceMode = def.faceMode;
  ensureDefaultFaceMode(group);

  return group;
}

export const findTemplate = (id, edition = TEMPLATE_EDITION) =>
  getTemplateRegistry(edition).find((template) => template.id === id);

export function addTemplate(id, edition) {
  const def = findTemplate(id, edition);
  if (!def) {
    console.warn(`Template not found: ${id}`);
    return;
  }

  const group = instantiateTemplateDefinition(def);
  const spawnPosition = findTemplateSpawnPosition(group, state.userObjects?.children || []);
  group.position.copy(spawnPosition);

  state.userObjects.add(group);

  selectMesh(group);

  pushAction({
    type: t('actionCreateTemplate'),
    undo: () => { if (state.selectedMesh === group || group.children.includes(state.selectedMesh)) deselect(); state.userObjects.remove(group); },
    redo: () => { state.userObjects.add(group); selectMesh(group); },
  });
  return group;
}

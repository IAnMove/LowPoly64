// A character inside the open scene. It enters as any other animated GLB, so
// it can be moved, saved, undone and exported. Its plan travels with it, and
// that is what the studio edits.
import { Box3, Vector3 } from 'three';
import { emit } from '../../event-bus.js';
import { playAnimation } from '../animation/animation.js';
import { pushAction } from '../shared/undo.js';
import { getLang } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { deselect, selectMesh } from '../viewport/selection.js';
import { bakeCharacter, styleOf } from './api.js';
import { characterGroup } from './saved.js';

const within = (node, root) => { while (node && node !== root) node = node.parent; return !!node; };
const idle = group => Math.max(0, group.userData.animationClips.findIndex(clip => clip.name === 'Idle'));

function enter(group) {
  state.userObjects.add(group);
  selectMesh(group);
  playAnimation(group, idle(group));
}
function leave(group) {
  if (within(state.selectedMesh, group)) deselect();
  state.userObjects.remove(group);
}

// The first object of a scene comes near: from the starting camera it looks tiny.
function approach(group) {
  const box = new Box3().setFromObject(group, true), middle = box.getCenter(new Vector3()), { camera, orbitControls: orbit } = state;
  const far = box.getSize(new Vector3()).length() * 1.6, back = new Vector3(0.3, 0.2, 1).normalize();
  if (!camera.isPerspectiveCamera || camera.position.distanceTo(middle) < far) return;
  camera.position.copy(middle).addScaledVector(back, far);
  orbit.target.copy(middle);
  orbit.update();
}

/** The character that holds `node`, or the one selected. */
export function characterOf(node = state.selectedMesh) {
  while (node && !node.userData?.character) node = node.parent;
  return node ?? null;
}

export async function addCharacter(plan, { style, position, replace, voices = [], onProgress, quality } = {}) {
  const look = styleOf(style, plan), baked = await bakeCharacter(plan, { style: look, quality, voices, onProgress });
  const name = String(getLang() !== 'es' && plan.en?.name || plan.nombre || plan.name || 'Personaje').slice(0, 60);
  const group = await characterGroup(baked.bytes, { plan: structuredClone(plan), style: look, voices: voices.map(({ name, mouth }) => ({ name, mouth: Array.from(mouth) })), name });
  // How high over the ground of what it touches its lowest point is.
  if (plan.toca) group.userData.lift = baked.facts.base;
  const old = replace?.parent === state.userObjects ? replace : null;
  if (old) { group.position.copy(old.position); group.quaternion.copy(old.quaternion); group.scale.copy(old.scale); }
  else if (position) group.position.fromArray(position);
  if (old) leave(old);
  const alone = !state.userObjects.children.length && !old;
  enter(group);
  if (alone) approach(group);
  pushAction({
    type: old ? 'Editar personaje' : 'Añadir personaje',
    undo: () => { leave(group); if (old) enter(old); },
    redo: () => { if (old) leave(old); enter(group); },
  });
  emit('scene:objects-changed');
  return group;
}

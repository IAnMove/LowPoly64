import { Box3, Group } from 'three';
import { buildCastGroup } from '../character-studio/cast/builder.js';
import { buildGroupFromDefinition } from '../viewport/definition-build.js';
import { findTemplateSpawnPosition } from '../viewport/template-spawn.js';
import { state } from '../shared/state.js';
import { selectMesh, deselect } from '../viewport/selection.js';
import { pushAction } from '../shared/undo.js';
import { emit } from '../../event-bus.js';
import { islandDefinition } from './island.js';
import { stationDefinition } from './station.js';
import { parseConsoleRecipe, consoleTemplates } from './templates.js';

export function buildConsole(input) {
  const recipe = parseConsoleRecipe(input);
  const info = consoleTemplates[recipe.console];
  const actor = buildCastGroup(recipe.cast);
  const box = new Box3().setFromObject(actor, true);
  const scale = info.height / (box.max.y - box.min.y);
  actor.scale.setScalar(scale);
  actor.position.set(0, 0.036 - scale * box.min.y, 1.05);
  actor.rotation.y += 0.2;
  const stage = buildGroupFromDefinition(
    info.id === 'n64' ? islandDefinition(recipe.variant) : stationDefinition(recipe.variant),
  );
  stage.name = stage.userData.name;
  const root = new Group();
  root.name = 'Retrovisor_' + info.id;
  root.add(stage, actor);
  root.updateMatrixWorld(true);
  return { root, actor, stage, clips: actor.userData.animationClips, recipe };
}

// The neighbour of the preview. The scene that is exported or added to the
// editor holds only the recipe's character and the stage.
export function buildFriend(id) {
  const { cast, height, at, turn } = consoleTemplates[id].friend;
  const actor = buildCastGroup(cast);
  const box = new Box3().setFromObject(actor, true);
  const scale = height / (box.max.y - box.min.y);
  actor.scale.setScalar(scale);
  actor.position.set(at[0], at[1] - scale * box.min.y, at[2]);
  actor.rotation.y = Math.PI + turn;
  return { actor, clips: actor.userData.animationClips };
}

export function installConsole(recipe) {
  const { root, stage, actor } = buildConsole(recipe);
  const parent = state.userObjects;
  const offset = findTemplateSpawnPosition(root, parent.children);
  stage.position.add(offset);
  actor.position.add(offset);
  const append = () => {
    deselect();
    parent.add(stage, actor);
    selectMesh(actor);
    emit('scene:objects-changed');
  };
  append();
  if (!state.animationMode && state.camera?.isPerspectiveCamera && state.orbitControls) {
    const controls = state.orbitControls;
    controls.target.copy(offset).y = 1.28;
    const camera = state.camera;
    const distance = Math.max(14, 8.8 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 2.15);
    camera.position.set(0.12, 0.354, 1).setLength(distance).add(controls.target);
    controls.update();
  }
  pushAction({
    type: 'Console template',
    undo() {
      deselect();
      stage.removeFromParent();
      actor.removeFromParent();
      emit('scene:objects-changed');
    },
    redo: append,
  });
  return { stage, actor };
}

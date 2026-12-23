import { state } from '../shared/state.js';
import { emit } from '../../event-bus.js';
import { neonDistrict, neonView } from '../objects/neon-district.js';
import { buildPsxStreet } from '../objects/psx-street.js';
import { startSceneSession } from '../agent/scene-session.js';
import { pushAction } from '../shared/undo.js';
import { disposeObject } from '../objects/object-review.js';
import { compileObject } from '../objects/object-design.js';
import { buildGroupFromDefinition } from './definition-build.js';
import { applySceneFinish } from '../texture/psx-map.js';
import { restoreSceneSettings } from './scene-settings.js';
import { makeTerrainMesh } from './terrain-mesh.js';
import flash from '../../data/psx/flash.json';
import compact from '../../data/psx/compact.json';
import streetDemo from '../../data/psx/street.json';

// Use native editable pivots, geometry and textures. No backdrop or external images.
export function openNeonDemo(demo) {
  if (state.generationId || state.userObjects.children.length) return;
  const replay = demo==='flash-psx' ? flash : demo==='flash-compact' ? compact :
    demo==='flash-street' ? streetReplay(streetDemo) : null;
  state.userObjects.add(...makeGroups(replay));
  restoreSceneSettings(replay?.view ?? neonView);
  emit('scene:objects-changed');
}

function streetReplay({street,light,camera}) {
  const scene=buildPsxStreet(street,light);
  if (camera) scene.view.camera={position:camera.slice(0,3),target:camera.slice(3),fov:52};
  return scene;
}

// Keep the whole replacement in one undo step, including camera and lighting.
export function remixStreet(plan) {
  const replay=streetReplay(plan);
  const session=startSceneSession('new','Variante PSX');
  try {
    const groups=makeGroups(replay);
    const action={
      type:'Calle PSX',
      redo() {
        state.userObjects.add(...groups);
        restoreSceneSettings(replay.view);
      },
      undo() {
        state.userObjects.remove(...groups);
        groups.forEach(disposeObject);
      },
    };
    pushAction(action);
    action.redo();
    session.finish(true);
  } catch (error) {
    session.finish(false);
    throw error;
  }
}

function makeGroups(replay) {
  const groups = (replay?.groups ?? neonDistrict()).map(({name,at,parts},index) => {
    const pieces = parts.map(({shape,at,size,color,rotation},i) => ({
      name: shape+'_'+(i+1), shape, at, size, color, ...(rotation ? {rotation} : {}),
    }));
    const group=buildGroupFromDefinition(compileObject({name,parts:pieces}),{compileAnimations:false});
    group.name=name;
    group.position.fromArray(at);
    group.children.forEach((pivot,i) => {
      const {material,texture,opacity,roughness,metalness}=parts[i];
      applySceneFinish(pivot.children[0],{material,texture,opacity,roughness,metalness},replay?i:index*101+i);
    });
    return group;
  });
  if (replay?.terrain) groups.unshift(makeTerrainMesh(replay.terrain));
  return groups;
}

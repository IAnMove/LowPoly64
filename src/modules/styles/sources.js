// The models that the style studio can dress, wherever they come from.
import { Group, PropertyBinding } from 'three';
import { catalogFigure, figureIds } from '../../data/figures/index.js';
import { lastCharacter } from '../objects/skin-character.js';
import { runSkin } from '../objects/skin-run.js';
import { getLang } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { parseGlbGroup } from '../viewport/native-gltf.js';

const lang = (es, en) => getLang() === 'es' ? es : en;
const nameOf = group => group.userData.name || group.name || lang('Modelo', 'Model');
const open = (bytes, name) => parseGlbGroup(bytes.slice().buffer, name + '.glb');

async function fuse(job, name) {
  const result = await runSkin(job);
  if (!result.ok) throw Error(result.issues?.[0]?.suggestion || lang('No se pudo construir.', 'It could not be built.'));
  return open(result.bytes, name);
}

// The object that contains the selected piece.
function selected() {
  let node = state.selectedMesh;
  while (node && node.parent !== state.userObjects) node = node.parent;
  return node ?? undefined;
}
// Every figure of a scene keeps the clip it has there. Bones of two figures
// share their names, so each track names its node by identity.
export function gatherScene(children, living = new Map()) {
  const group = new Group(), clips = [];
  for (const child of children) {
    const own = child.userData.animationClips ?? [], clip = living.get(child) ?? own.find(c => c.name === 'idle') ?? own[0];
    if (!clip?.tracks) continue;
    const next = clip.clone();
    next.name = 'idle';
    next.tracks = next.tracks.filter(track => {
      const dot = track.name.lastIndexOf('.'), node = PropertyBinding.findNode(child, track.name.slice(0, dot));
      if (node) track.name = node.uuid + track.name.slice(dot);
      return node;
    });
    if (next.tracks.length) clips.push(next);
  }
  // Only a list: the objects stay in the scene and the actor copies them.
  group.children = [...children];
  group.userData.animationClips = clips;
  return group;
}

/** @returns `{ id, label, model(), low?() }`, what is in the scene first */
export function styleSources(names = {}) {
  const list = [], { children } = state.userObjects ?? { children: [] }, own = selected(), last = lastCharacter();
  if (own) list.push({ id: 'selected', label: lang('Seleccionado: ', 'Selected: ') + nameOf(own), model: async () => own });
  if (children.length > 1 || children.length && !own) list.push({
    id: 'scene', label: children.length === 1 ? nameOf(children[0]) : lang('Toda la escena', 'The whole scene') + ' (' + children.length + ')',
    model: async () => children.length === 1 ? children[0] : gatherScene(children, state.livingClips),
  });
  if (last) list.push({ id: 'last', label: lang('Último personaje creado: ', 'Last character made: ') + last.name, model: () => open(last.glb, last.name),
    ...(last.design ? { low: () => fuse({ kind: 'skin', input: last.design, options: { look: 'psx', joints: last.joints } }, last.name) } : {}) });
  for (const id of figureIds) {
    const label = names[id] ?? id, build = look => fuse({ kind: 'figure', input: catalogFigure(id, { name: label, lang: getLang() }), options: { look } }, label);
    list.push({ id: 'figure:' + id, label, catalog: true, model: () => build('ps3'), low: () => build('psx') });
  }
  return list;
}
export const fileSource = file => ({ id: 'file', label: file.name, model: async () => parseGlbGroup(await file.arrayBuffer(), file.name) });

import { state } from '../shared/state.js';
import { pushAction } from '../shared/undo.js';
import { readScreen } from './console-screen.js';
import { validateToolArguments } from '../agent/tool-validation.js';
import { applySky, defaultLighting, makeLights } from './scene-lighting.js';
import { addWorldEffects } from '../retro/world-effects.js';
import { createContactShadows } from './contact-shadows.js';
import { fineShadows } from './fine-look.js';
import { emit } from '../../event-bus.js';

export function initSceneSettings(lights, guides) {
  state.stage = {
    lights, guides, originalFog: state.scene.fog, originalSky: state.scene.background,
    lighting: null, rig: null, cameraSet: false, initialView: view(), consoleScreen:'native',
    shadows: createContactShadows(state.scene, state.userObjects),
  };
}

function view() {
  const { camera, orbitControls } = state;
  return { position: camera.position.toArray(), target: orbitControls.target.toArray(), fov: camera.fov };
}

function setView(pose, custom) {
  const { camera, orbitControls: controls, stage } = state;
  // Clear any inertia from a previous drag before setting an exact pose.
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.minDistance = custom ? 0.1 : 5;
  controls.maxDistance = custom ? 1500 : 60;
  camera.near = custom ? 0.02 : 0.1;
  camera.far = custom ? 4000 : 1000;
  camera.fov = pose.fov;
  camera.updateProjectionMatrix();
  camera.position.fromArray(pose.position);
  controls.target.fromArray(pose.target);
  controls.update();
  controls.enableDamping = damping;
  stage.cameraSet = custom;
}

export function editCamera(args) {
  const before = view(), custom = state.stage.cameraSet;
  const after = { ...before, ...args };
  setView(after, true);
  pushAction({ type: 'Camera', undo: () => setView(before, custom), redo: () => setView(after, true) });
  return view();
}

export function rememberView() {
  const pose = view(), custom = state.stage.cameraSet;
  return () => setView(pose, custom);
}

function setLights(settings) {
  const { stage, scene } = state;
  if (stage.rig) {
    stage.removeFine?.();
    stage.removeFine=null;
    stage.removeWorld?.();
    stage.removeWorld=null;
    scene.remove(stage.rig);
    scene.background.dispose();
    stage.rig = null;
  }
  stage.lights.forEach(light => { light.visible = !settings; });
  stage.guides.forEach(guide => { guide.visible = settings?.guides ?? true; });
  stage.lighting = settings;
  if (settings) {
    applySky(scene, settings);
    stage.rig = makeLights(settings);
    stage.removeWorld=addWorldEffects(stage.rig,settings,state.renderer,state.userObjects);
    scene.add(stage.rig);
    shadeFine();
  } else {
    scene.background = stage.originalSky;
    scene.fog = stage.originalFog;
  }
  stage.shadows.update(settings, true);
  emit('scene:lighting', settings);
}

function shadeFine() {
  const { stage, orbitControls: { target }, camera } = state;
  stage.removeFine = fineShadows(stage.rig, stage.lighting, state.renderer, state.userObjects, { focus: target.clone(), distance: camera.position.distanceTo(target) });
}
/** Sculpted things that arrived, or a new view, after the light was set. */
export function refreshShadows() {
  const { stage } = state;
  if (!stage?.rig) return;
  stage.removeFine?.();
  shadeFine();
}

export function editLighting({ reset, ...patch }) {
  const before = state.stage.lighting;
  const after = reset && !Object.keys(patch).length ? null
    : { ...(reset ? defaultLighting : before || defaultLighting), ...patch };
  setLights(after);
  pushAction({ type: 'Lighting', undo: () => setLights(before), redo: () => setLights(after) });
  return after;
}

// Keep a review pass atomic without resetting unrelated camera or lighting edits.
export function applySceneRepairs({ moves, lighting, camera }, syncUi) {
  if (!moves.length && !lighting && !camera) return;
  const stage = state.stage;
  const initial = { lighting: stage.lighting, camera: view(), custom: stage.cameraSet };
  const positions = moves.map(({ object, y }) => ({ object, from: object.position.y, to: y }));
  function apply(forward) {
    for (const { object, from, to } of positions) {
      object.position.y = forward ? to : from;
      object.updateMatrixWorld(true);
    }
    if (lighting) setLights(forward ? {
      ...(initial.lighting || { ...defaultLighting, guides: true, contact: 0.55 }), ...lighting,
    } : initial.lighting);
    else stage.shadows.update(stage.lighting, true);
    if (camera) setView(forward ? camera : initial.camera, forward || initial.custom);
    syncUi();
  }
  apply(true);
  pushAction({ type: 'Scene review', undo: () => apply(false), redo: () => apply(true) });
}

function setScreen(screen){
  state.stage.consoleScreen=screen;
  emit('scene:screen',screen);
}

export function editScreen(value){
  const before=state.stage.consoleScreen??'native',after=readScreen(value);
  if(before===after)return;
  setScreen(after);
  pushAction({type:'Display',displayOnly:true,undo:()=>setScreen(before),redo:()=>setScreen(after)});
}

export function sceneSettings() {
  const stage = state.stage;
  if (!stage) return {};
  return {
    ...(stage.consoleScreen&&stage.consoleScreen!=='native'?{consoleScreen:stage.consoleScreen}:{}),
    ...(stage.cameraSet ? { camera: view() } : {}),
    ...(stage.lighting ? { lighting: structuredClone(stage.lighting) } : {}),
  };
}

// Validate the entire file before swapping any live scene contents.
export function readSceneSettings(json) {
  const camera = json.camera == null ? null : validateToolArguments('set_camera', json.camera);
  const lighting = json.lighting == null ? null : validateToolArguments('set_lighting', json.lighting);
  const consoleScreen=readScreen(json.consoleScreen);
  return { camera, lighting, ...(consoleScreen==='native'?{}:{consoleScreen}) };
}

export function restoreSceneSettings({ camera, lighting, consoleScreen='native' }) {
  const { stage } = state;
  if (!stage) return;
  if (consoleScreen!==stage.consoleScreen) setScreen(readScreen(consoleScreen));
  if (lighting || stage.lighting) setLights(lighting ? { ...defaultLighting, ...lighting } : null);
  if (camera || stage.cameraSet) setView({ ...stage.initialView, ...camera }, Boolean(camera));
  // The view that has just been set decides where the shadows are sharp.
  refreshShadows();
}

export function attachSceneSettings(group) {
  const settings = sceneSettings();
  if (!settings.camera && !settings.lighting && !settings.consoleScreen) return group;
  group.userData.retrovisorScene = settings;
  if (settings.lighting) group.add(makeLights(settings.lighting, true));
  if (settings.camera) {
    const camera = state.camera.clone(false);
    camera.name = 'Retrovisor_Camera';
    group.add(camera);
  }
  return group;
}

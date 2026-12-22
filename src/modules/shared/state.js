import * as THREE from 'three';

export const state = {
  scene: null,
  camera: null,
  renderer: null,
  orbitControls: null,
  transformControls: null,
  userObjects: null,
  selectedMesh: null,
  selectedMeshes: new Set(),
  multiSelectProxy: null, // invisible Object3D used as TransformControls target for multi-selection
  originalEmissive: new Map(),

  animationMixer: null,
  animationAction: null,
  animationSourceClip: null,
  animationActions: [], // all actions of the playing clip (root-additive + parts), kept in sync
  animationPlaying: false,
  animationClipIndex: 0,
  livingClips: new Map(), // looping clips of the groups that left the player, see living-figures.js

  // Animation mode
  animationMode: false,
  animationModeObject: null,

  // Rig panel
  rigPanelOpen: false,
  rigPanelGroup: null,

  wireframeEnabled: false,
  flatShadingEnabled: true,
  bonesVisible: false,
  snapEnabled: false,
  pixelatedMode: true,
  currentMaterialType: 'Lambert',

  // PSX retro effects
  psxMode: false,
  vertexJitterEnabled: false,
  ditheringEnabled: false,
  lowResEnabled: false,
  affineTextureEnabled: false,

  retroPalette: [
    '#ffcc00', '#ff0000', '#00ff00', '#0088ff',
    '#ff8800', '#aa00ff', '#555555', '#ffffff',
    '#8b4513', '#00b74a', '#e60012', '#ffcc66',
  ],
};

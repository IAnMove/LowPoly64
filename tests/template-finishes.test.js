import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { buildPieceGroups } from '../src/modules/viewport/piece-groups.js';
import { compileAnimation, seekAnimation, stopAnimation } from '../src/modules/animation/animation.js';
import { finishTemplate } from '../src/data/templates/finishes/index.js';
import { finishedModels } from '../src/data/templates/finishes/catalog.js';
import { translateAnimForMesh } from '../src/modules/animation/mesh-animation-translation.js';

function read(path) {
  return JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
}

test('every stock finish has a generated preview for the correct family', () => {
  const { templates } = read('public/template-thumbnails/manifest.json');
  const categories = new Map(templates.map((item) => [item.id, item.category]));
  let count = 0;
  for (const [family, ids] of Object.entries(finishedModels)) {
    for (const id of ids) {
      assert.equal(categories.get(id), family, id);
      count++;
    }
  }
  assert.equal(count, 305);
});

test('new templates and opted-out originals keep their own materials, parts and transforms', () => {
  for (const [category, ids] of Object.entries(finishedModels)) {
    const source = {
      id: 'my_custom_controller',
      category,
      pieces: [
        {
          name: 'BODY',
          color: '#222211',
          geometry: { type: 'cube', params: { width: 1, height: 1, depth: 1 } },
          position: [1, 2, 3],
          vertexColors: { top: '#ff00ff', bottom: '#120032' },
        },
      ],
    };
    for (const def of [source, { ...source, id: [...ids][0], finish: false }]) {
      const expected = structuredClone(def);
      finishTemplate(def);
      assert.deepEqual(def, expected);
    }
  }
});

test('the new waterfall preserves relative movement from its new resting pose', () => {
  const source = read('src/data/workshop-bases.json')['nature/waterfall_cliff.json'];
  const def = { ...structuredClone(source), id: 'waterfall_cliff', category: 'Naturaleza' };
  finishTemplate(def);
  const tracks = def.animations.flatMap((clip) => clip.tracks);
  const main = tracks.find((t) => t.target === 'FALL_MAIN' && t.property === 'scale');
  const center = tracks.find((t) => t.target === 'FALL_CENTER' && t.property === 'position');
  assert.deepEqual(main.keyframes[0].value, [1, 1, 1]);
  assert.deepEqual(center.keyframes[0].value, def.pieces.find((p) => p.name === 'FALL_CENTER').position);
  assert.ok(Math.abs(center.keyframes[1].value[1] - center.keyframes[0].value[1] - 0.14) < 1e-8);
  assert.ok(Math.abs(main.keyframes[1].value[0] - 1.5 / 1.42) < 1e-8);
});

test('Studio keeps the independent waterfall motion and the same catalog identifiers', () => {
  const studio = read('src/data/templates/nature/waterfall_cliff.json');
  const tracks = studio.animations.flatMap((clip) => clip.tracks);
  const fall = tracks.find((t) => t.target === 'FALL_MAIN' && t.property === 'scale');
  const center = tracks.find((t) => t.target === 'FALL_CENTER' && t.property === 'position');
  assert.equal(fall.keyframes[1].value[0], 1.04);
  assert.ok(Math.abs(center.keyframes[1].value[1] - center.keyframes[0].value[1] + 0.1) < 1e-8);
  const a = read('public/template-thumbnails/manifest.json');
  const b = read('public/template-thumbnails/studio/manifest.json');
  assert.equal(a.edition, 'workshop');
  assert.equal(b.edition, 'studio');
  assert.ok(a.complete && b.complete);
  assert.deepEqual(a.templates.map(t => t.id).sort(), b.templates.map(t => t.id).sort());
});

test('Studio palm fronds stay attached to the crown throughout the wind cycle', t => {
  t.after(stopAnimation);
  const def = read('src/data/templates/nature/palm_tree.json');
  const group = buildPieceGroups(def);
  group.userData.animationClips = def.animations.map(clip => compileAnimation(clip, group));
  const fronds = def.pieces.filter(p => p.name.startsWith('LEAF_'));
  assert.equal(fronds.length, 8);
  for (const time of [0, .8, 1.6, 2.4, 3.2]) {
    seekAnimation(group, 0, time);
    for (const p of fronds) {
      const mesh = group.getObjectByName(p.name).children[0];
      const base = mesh.localToWorld(new Vector3(0, -p.geometry.params.height / 2, 0));
      assert.ok(base.distanceTo(new Vector3(...p.pivot)) < 1e-5, p.name);
    }
  }
});

test('partial rigs keep real motion without emitting tracks for absent optional pivots', () => {
  const group = { traverse: (visit) => visit({ name: 'BODY', position: { x: 0, y: 1, z: 0 } }) };
  const tracks = ['position', 'scale', 'rotation'].map((property) => ({
    target: 'Shoulder',
    property,
    keyframes: [{ time: 0, value: [1, 1, 1] }],
  }));
  const bones = { Shoulder: 'CLAVICLE_L', Spine: 'BODY' };
  assert.equal(translateAnimForMesh({ tracks }, group, bones), null);
  const valid = { ...tracks[2], target: 'Spine' };
  const clip = translateAnimForMesh({ tracks: [...tracks, valid] }, group, bones);
  assert.deepEqual(clip.tracks, [{ ...valid, target: 'BODY' }]);
});

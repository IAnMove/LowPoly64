import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inspectScene, frameBounds, planRepairs } from '../src/modules/viewport/scene-review.js';
import { createContactShadows, groundProbe } from '../src/modules/viewport/contact-shadows.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { lightingLooks, defaultLighting, makeLights } from '../src/modules/viewport/scene-lighting.js';

function setup() {
  const root = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(54, 1.2, 0.02, 4000);
  camera.position.set(0, 3, 10);
  camera.lookAt(0, 1, 0);
  const meter = { counts: new Map(), exposure: { samples: 1300, mean: 12, darkPercent: 69, brightPercent: 0 } };
  function add(name, x, y, z = 0) {
    const obj = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshLambertMaterial());
    obj.name = name;
    obj.position.set(x,y,z);
    root.add(obj);
    meter.counts.set(obj, 90);
    return obj;
  }
  return { root, camera, meter, add };
}

test('scene inspection measures gaps, occlusion and exposure without changing the composition', () => {
  const scene = setup();
  const raised = scene.add('raised', -1, 0.62);
  const buried = scene.add('buried', 1, 0.39);
  scene.add('distant star', 100, 25);
  scene.add('stack', -1, 1.62);
  const air = scene.add('unlit effect', -3, 0.58);
  air.material = new THREE.MeshBasicMaterial();
  scene.meter.counts.delete(buried);
  const report = inspectScene(scene);
  assert.deepEqual(report.moves.map(m => m.object.name), ['raised','buried']);
  assert.ok(report.summary.issues.some(i => i.name === 'distant star' && i.code === 'outside'));
  assert.ok(report.summary.issues.some(i => i.name === 'buried' && i.code === 'occluded_or_tiny'));
  assert.equal(report.summary.issues.find(i => i.name === 'raised').deltaY, -0.12);
  assert.equal(report.summary.issues.find(i => i.code === 'buried').deltaY, 0.11);
  const repairs = planRepairs(report, scene.camera);
  assert.ok(repairs.moves.every(m => m.y === 0.5));
  assert.equal(repairs.lighting.bounce, 1.25);
  assert.equal(repairs.camera, null);
  assert.equal(raised.position.y, 0.62);
  assert.equal(buried.position.y, 0.39);
  const scoped = inspectScene({ ...scene, targets: [buried], lighting: { bounce: 1.25 } });
  assert.equal(scoped.moves.length, 1);
  assert.equal(scoped.lift, false);
  assert.equal(planRepairs(scoped, scene.camera, { ground: false }).moves.length, 0);
});

test('framing retains viewing angle and fits every box corner in a portrait viewport', () => {
  const {camera} = setup();
  camera.aspect = 0.48;
  camera.position.set(18,9,7);
  camera.lookAt(4,3,-7);
  camera.updateProjectionMatrix();
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const bounds = new THREE.Box3(new THREE.Vector3(-15,-2,-8), new THREE.Vector3(8,3,7));
  const pose = frameBounds(camera, bounds);
  camera.position.fromArray(pose.position);
  camera.lookAt(...pose.target);
  camera.updateMatrixWorld(true);
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).distanceTo(direction) < 1e-6);
  for (const x of [-15,8]) for (const y of [-2,3]) for (const z of [-8,7]) {
    const p = new THREE.Vector3(x,y,z).project(camera);
    assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.88);
  }
  assert.equal(frameBounds(camera, bounds.translate(new THREE.Vector3(3000,0,0))), null);
});

test('terrain misses, stacking and deliberately airborne props never get grounded', () => {
  const scene = setup();
  const island = new THREE.Mesh(new THREE.PlaneGeometry(8,8).rotateX(-Math.PI/2));
  island.position.y = 2;
  island.userData.isTerrain = true;
  scene.root.add(island);
  const probe = groundProbe(scene.root);
  assert.equal(probe(0,0).y, 2);
  assert.equal(probe(10,0), null);
  scene.add('off island', 10, 0.61);
  const low = scene.add('stool', 0, 2.56);
  scene.add('air', 1, 7);
  const base = scene.add('base', -2, 2.05);
  base.scale.y = 0.1;
  scene.add('on base', -2, 2.6);
  const result = inspectScene(scene);
  assert.deepEqual(result.moves.map(m=>m.object), [low]);
  assert.equal(result.moves[0].y, 2.5);
});

test('contact shadow layer batches footprints, follows transforms and stays out of exports', () => {
  const {root,add} = setup();
  const scene = new THREE.Scene();
  scene.add(root);
  const a = add('boot',0,0.5);
  add('far',3,5);
  add('boot 2',1,0.5);
  const shadows = createContactShadows(scene,root);
  shadows.update({contact:0.7,guides:true},true);
  const layer = scene.getObjectByName('Retrovisor_ContactShadows');
  assert.equal(layer.count,2);
  assert.equal(layer.material.opacity,0.7);
  assert.equal(root.children.length,3);
  assert.equal(root.getObjectByName(layer.name),undefined);
  a.position.y += 3;
  shadows.update({contact:0.4,guides:true},true);
  assert.equal(layer.count,1);
  shadows.update({contact:0.4,guides:false},true);
  assert.equal(layer.count,0);
  shadows.update({contact:0.6,guides:false,studio:true},true);
  assert.equal(layer.count,1);
  assert.equal(root.getObjectByName(layer.name),undefined);
  shadows.update({contact:0},true);
  assert.equal(layer.visible,false);
  shadows.dispose();
  assert.equal(scene.children.length,1);
});

test('review and lighting schemas reject unsafe framing, invalid IDs and unbounded values', () => {
  for (const [command, args] of [
    ['review_scene',{ids:[]}],['polish_scene',{ids:['bad']}],['polish_scene',{frame:true}],
    ['review_scene',{ground:true}],['set_lighting',{contact:2}],['set_lighting',{bounce:-1}],
    ['set_lighting',{finish:'invalid'}],
  ]) assert.throws(()=>validateToolArguments(command, args));
  for (const look of Object.values(lightingLooks)) {
    assert.deepEqual(validateToolArguments('set_lighting', look),look);
    const settings = { ...defaultLighting,...look };
    assert.ok(makeLights(settings).children.some(n=>n.isHemisphereLight));
    assert.ok(!makeLights(settings,true).children.some(n=>n.isHemisphereLight));
  }
});

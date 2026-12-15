import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Raycaster, Mesh, Vector3 } from 'three';
import { terrainGeometry, groundCopies } from '../src/modules/viewport/landscape.js';
import { makeLights, makeSky, defaultLighting } from '../src/modules/viewport/scene-lighting.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { callSceneTool } from '../server/agent/scene-profile.js';

const ground = { name: 'Forest', color: '#667733', size: [36, 24], seed: 33, segments: 20, flat_radius: 4 };
test('landscape is deterministic, bounded, and keeps the central clearing level', () => {
  const mesh = new Mesh(terrainGeometry(ground));
  const { parameters, attributes, index, boundingBox } = mesh.geometry;
  assert.equal(attributes.color.count, 441);
  assert.equal(index.count, 2400);
  assert.deepEqual(parameters, terrainGeometry(ground).parameters);
  assert.notDeepEqual(parameters.vertices, terrainGeometry({ ...ground, seed: 34 }).parameters.vertices);
  assert.ok(boundingBox.max.y > 0);
  assert.equal(boundingBox.min.y, 0);
  assert.equal(boundingBox.min.x, -18);
  assert.equal(boundingBox.max.z, 12);
  for (let i = 0; i < 360; i += 10) {
    const ray = new Raycaster(new Vector3(4 * Math.cos(i), 4, 4 * Math.sin(i)), new Vector3(0,-1,0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit && Math.abs(hit.point.y) < 1e-6);
  }
  assert.ok(terrainGeometry({ ...ground, style: 'island' }).boundingBox.min.y < 0);
  assert.equal(terrainGeometry({ ...ground, style: 'plain' }).boundingBox.max.y, 0);
});

test('lighting creates real local lights, a smooth background and a glTF-compatible directional source', () => {
  const settings = { ...defaultLighting, sky: '#112233', horizon: '#cc8855',
    points: [{ at: [3,2,1], color: '#ff3300', intensity: 30, range: 8 }] };
  const lights = makeLights(settings);
  assert.equal(lights.children.length, 3);
  assert.equal(lights.children[2].isPointLight, true);
  assert.equal(lights.children[2].distance, 8);
  assert.deepEqual(lights.children[2].position.toArray(), [3,2,1]);
  const output = makeLights(settings, true);
  assert.equal(output.children.length, 2);
  assert.ok(output.children[0].isDirectionalLight);
  assert.equal(output.children[0].target.parent, output.children[0]);
  const sky = makeSky(settings);
  assert.deepEqual([...sky.image.data.slice(0, 3)], [204,136,85]);
  assert.deepEqual([...sky.image.data.slice(-4,-1)], [17,34,51]);
});

test('invalid inputs never reach the live scene', async () => {
  const point = { at: [0,0,0], color: '#fff', intensity: 30, range: 4 };
  for (const [name,args] of [
    ['set_lighting', { fog: [9,3] }], ['set_lighting', { points: Array(9).fill(point) }],
    ['set_lighting', { sun_position: [0,0,0] }], ['set_lighting', { points: [{ ...point, range: 0 }] }],
    ['set_camera', { position: [1,2,3], target: [1,2,3] }],
    ['set_camera', { position: [1,2,3], target: [0,0,0], fov: 184 }],
    ['add_terrain', { ...ground, segments: 2000 }], ['add_terrain', { ...ground, seed: -1 }],
    ['place_parts', { name: 'x', parts: [{ shape:'box', color:'#fff', at:[0,0,0], size:[1,1,1], opacity:2 }] }],
  ]) {
    await assert.rejects(callSceneTool(() => assert.fail('Unexpected call'), name, args), {code:'VALIDATION_ERROR'});
  }
  assert.deepEqual(validateToolArguments('set_lighting', { fog: false, points: [] }), {fog: false, points: []});
});

test('per-part materials follow copies and do not enter the geometry recipe', async () => {
  const parts = [{ shape:'box', color:'#fff', at:[0,0,0], size:[1,1,1] },
    { shape:'cone', color:'#fd4', at:[0,1,0], size:[1,1,1], material:'Basic', opacity:0.65 }];
  const commands = [];
  await callSceneTool(async (name, args) => {
    commands.push([name,args]);
    return {ok:true, data:{previewId:'preview_12345678',baseCenter:[1,0,0]}};
  },'place_parts',{ name:'pair',material:'Standard',metalness:0.6,parts,copies:[[2,0,0]] });
  const expected = [{material:'Standard',metalness:0.6},{material:'Basic',opacity:0.65}];
  assert.deepEqual(commands[1][1].finishes,[...expected,...expected]);
  assert.equal(commands[0][1].recipe.parts[1].material,undefined);
  assert.equal(parts[1].material, 'Basic');
});

test('snap copies individually to transformed slopes without deforming an assembly', () => {
  const mesh = new Mesh(terrainGeometry(ground));
  mesh.userData.isTerrain = true;
  mesh.position.y = 2;
  const group = new Group();
  for (const x of [0,14]) for (const y of [0,1]) {
    const box = new Mesh(new BoxGeometry(1,1,1));
    box.position.set(x,y,0);
    group.add(box);
  }
  groundCopies(group,2,mesh);
  const levels = group.children.map(n=>n.position.y);
  assert.deepEqual(levels.slice(0,2),[2.5,3.5]);
  assert.ok(levels[2] > 2.5);
  assert.ok(Math.abs(levels[3] - levels[2] - 1) < 1e-6);
  group.children[3].position.x = 100;
  assert.throws(() => groundCopies(group,2,mesh), /outside the terrain/);
  assert.deepEqual(group.children.map(n=>n.position.y),levels);
});

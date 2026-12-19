import test from 'node:test';
import assert from 'node:assert/strict';
import { godotId, godotScene } from '../src/modules/objects/godot-scene.js';

test('model labels cannot supply paths or code to a Godot resource', () => {
  const recipe = new TextEncoder().encode('{"version":1}');
  for (const name of ['Fénix', '📽', 'CON', 'NUL', '', 'I:/here/../../world',
    '" ]\n[ext_resource path="res://evil.gd" type="Script" id="7"]', 'a'.repeat(500)]) {
    const id = godotId(name, recipe);
    assert.match(id, /^rv_[a-z0-9_]{1,30}_[a-f0-9]{8}$/);
    const scene = godotScene(id, 4);
    assert.equal(scene.match(/^\[ext_resource /gm).length, 4);
    assert.deepEqual([...scene.matchAll(/path="([^"]+)"/g)].map(m=>m[1]),
      ['game_asset.gd', ...[0,1,2].map(n=>id+'_LOD'+n+'.glb')]);
    assert.match(scene, /middle_distance = 12\.800\nfar_distance = 24\.000/);
    assert.match(scene, /name="LOD0" parent="\." instance=ExtResource\("2"\)/);
    assert.equal(id, godotId(name,recipe));
  }
  assert.notEqual(godotId('radio',recipe), godotId('radio',new Uint8Array(4)));
  for (const id of ['../foo', '/test', 'bad.x','file://foo', 'res://folder', '"\n']) {
    assert.throws(()=>godotScene(id,1));
  }
  for (const scale of [NaN,Infinity,-1,0,'1','1\n']) assert.throws(()=>godotScene('demo',scale));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { remixActor, wardrobeColor } from '../src/modules/retro/wardrobe.js';
import { isolate } from '../src/modules/retro/isolate.js';

const plans=JSON.parse(readFileSync(new URL('../src/data/psx/retro-plans.json',import.meta.url)));

test('wardrobe updates one actor while preserving the original Flash plan and all placement data',()=>{
  const scene=plans['flash-cafe'].plan.args;
  const original=structuredClone(scene);
  const next=remixActor(remixActor(scene,1,'pose','toast'),1,'prop','glass');
  assert.deepEqual(scene,original);
  assert.deepEqual(next.actors[1],{...scene.actors[1],pose:'toast',prop:'glass'});
  assert.equal(next.actors[0],scene.actors[0]);
  assert.equal(next.items,scene.items);
  assert.equal(next.camera,scene.camera);
  const solo=isolate(next,'actors-1');
  assert.equal(solo.args.prop,'glass');
  assert.equal(solo.args.pose,'toast');
  assert.equal(solo.command,'design_actor');
});

test('features can be layered, changed independently of the face and restored to defaults',()=>{
  const actor=plans['flash-actor'].plan.args;
  const first=remixActor(actor,null,'eyes','young');
  const second=remixActor(first,null,'marks',['scar','mole']);
  const third=remixActor(second,null,'iris','#719acf');
  assert.deepEqual(first.features,{eyes:'young'});
  assert.deepEqual(third.features,{eyes:'young',marks:['scar','mole'],iris:'#719acf'});
  assert.equal(third.face,actor.face);
  const changed=remixActor(third,null,'face','freckles');
  assert.equal(changed.outfit,actor.outfit);
  assert.deepEqual(changed.features,third.features);
  const plain=remixActor(remixActor(remixActor(third,null,'marks',[]),null,'iris',''),null,'eyes','');
  assert.deepEqual(plain,actor);
});

test('wardrobe keeps unspecified crowd defaults and accepts 3- or 6-digit clothing tints',()=>{
  const original={actors:[{x:0,z:0,repeat:5,scatter:4}]};
  const next=remixActor(original,0,'gear',['apron','belt']);
  assert.deepEqual(remixActor(next,0,'gear',[]),original);
  assert.deepEqual(remixActor(remixActor(next,0,'accent','#fc0'),0,'accent',''),next);
  assert.equal(wardrobeColor('#fc0'),'#ffcc00');
  assert.equal(wardrobeColor('#123456'),'#123456');
  assert.equal(wardrobeColor('not a tint'),'#808080');
  assert.throws(()=>remixActor(original,1,'face','smile'));
  assert.throws(()=>remixActor(original,0,'__proto__',{}));
});

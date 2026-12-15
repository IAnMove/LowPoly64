import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindCargo } from '../src/modules/retro/cargo.js';
import { actorCamera } from '../src/modules/retro/actor-camera.js';
import { remixActor } from '../src/modules/retro/wardrobe.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { isolate } from '../src/modules/retro/isolate.js';

test('loose cargo is mounted in pack coordinates and the original Flash plan stays editable',()=>{
  const entry=JSON.parse(readFileSync(new URL('../src/data/psx/retro-plans.json',import.meta.url)))['flash-cartero'];
  const original=structuredClone(entry.plan.args);
  const {plan,adjustments}=resolveSet(original);
  assert.deepEqual(original,entry.plan.args);
  assert.equal(original.actors[0].attach,undefined);
  assert.equal(adjustments.cargo.length,3);
  assert.ok(adjustments.cargo.every(c=>c.gap>.04&&c.gap<.09));
  assert.equal(plan.actors[0].attach[0].slot,'pack');
  const bound=plan.items.filter(o=>o.def===plan.actors[0].attach[0].of);
  assert.equal(bound.length,3);
  assert.ok(bound.every(o=>Math.abs(o.z)<.1&&o.y<o.size[1]*o.scale/2));
  assert.deepEqual(validateToolArguments('compose_set',plan),plan);
  assert.deepEqual(resolveSet(plan).plan,plan);
  const solo=isolate(original,'actors-0');
  assert.equal(solo.args.items.length,3);
  assert.deepEqual(validateToolArguments(solo.command,solo.args),solo.args);
  const scaled=remixActor(original,0,'scale',1.22);
  assert.equal(scaled.actors[0].attach[0].slot,'pack');
  assert.equal(scaled.items.filter(row=>row.def===scaled.actors[0].attach[0].of).length,3);
  assert.deepEqual(validateToolArguments('compose_set',scaled),scaled);
  const literal={...original,snap:false};
  assert.deepEqual(resolveSet(literal).plan,literal);
  assert.equal(bindCargo(literal),undefined);
});

test('do not capture distant, intentionally grouped, supported or ambiguous props',()=>{
  const a={x:0,z:0,gear:['backpack']};
  const item={kind:'box',size:[.12,.14,.02],x:0,y:1.55,z:-.226};
  const input={items:[item],actors:[a]};
  assert.equal(bindCargo(input).changes.length,1);
  for(const extra of [{x:2},{y:1.29},{y:1.88},{group:'clock'},{def:'clock'},{repeat:2,step:[1,0]},{size:[2,2,2]}])
    assert.equal(bindCargo({...input,items:[{...item,...extra}]}),undefined);
  for(const actors of [[a,a],[{...a,gear:[]}],[{...a,attach:[{of:'clock',slot:'pack'}]}],[{...a,repeat:3,step:[2,1]}]])
    assert.equal(bindCargo({...input,actors}),undefined);
  assert.equal(bindCargo({items:[{...item,label:'handle'}],actors:[{...a,targets:{leftHand:'handle'}}]}),undefined);
});

test('a seated subject inside a solid block gets an interior and a view of both target hands',()=>{
  const entry=JSON.parse(readFileSync(new URL('../src/data/psx/retro-plans.json',import.meta.url)))['flash-relojera'];
  const original=structuredClone(entry.plan.args);
  const {plan,adjustments}=resolveSet(original);
  assert.deepEqual(original,entry.plan.args);
  assert.equal(adjustments.interiors,1);
  assert.equal(adjustments.windows,1);
  assert.equal(adjustments.seats,1);
  assert.equal(adjustments.camera,true);
  assert.equal(plan.items[0].kind,'room');
  assert.equal(plan.items.find(o=>o.kind==='window').z,-4.44);
  assert.ok(plan.camera[2]<0 && plan.camera[0]>0);
  assert.ok(resolveSet({...original,ground:'grass'}).plan.items[0].kind==='apartment');
  assert.ok(resolveSet({...original,camera:[0,1.3,17,0,1,0]}).plan.items[0].kind==='apartment');
  const raw={...original,snap:false};
  assert.deepEqual(resolveSet(raw).plan,raw);
  for(const entry of [original,{...original,actors:[{...original.actors[0],x:2,z:5,pose:'stand',yaw:75}]}]){
    const views=['face','back','chest'].map(shot=>actorCamera(entry,0,shot));
    assert.equal(new Set(views.map(v=>JSON.stringify(v.camera))).size,3);
    for(const view of views)validateToolArguments('compose_set',{...entry,...view});
  }
});

test('a rotated room only mounts windows where they fit and supports explicit literal mode',()=>{
  const room={kind:'room',x:3,z:-2,size:[6,3,7],yaw:90};
  const win={kind:'window',x:6,z:-1,y:1,size:[1.4,1.4,.1]};
  const raw={items:[room,win]};
  const {plan}=resolveSet(validateToolArguments('compose_set',raw));
  assert.equal(plan.items[1].yaw,270);
  assert.ok(Math.abs(plan.items[1].x-6.44)<1e-8);
  assert.deepEqual(resolveSet({...raw,snap:false}).plan.items,raw.items);
  const wide={items:[room,{...win,size:[9,1.4,.1]}]};
  assert.deepEqual(resolveSet(wide).plan,wide);
  assert.throws(()=>validateToolArguments('compose_set',{items:[{...room,size:[6,.01,7]}]}),{code:'VALIDATION_ERROR'});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, BoxGeometry, Mesh, Vector3 } from 'three';
import { applySetChanges } from '../server/agent/set-drafts.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { completeCamera } from '../src/modules/retro/aim.js';
import { swingSession } from '../src/modules/retro/turn-motion.js';
import { sharedActionShot } from '../src/modules/retro/slide-camera.js';
import { gripSection } from '../src/modules/retro/round-contact.js';

const validate=args=>validateToolArguments('compose_set',args);

test('an eye alone aims at the participants and an explicit six-value camera is left alone',()=>{
  const plan={items:[{kind:'box',label:'C',x:0,z:0}],
    actors:[{x:11,z:1},{x:0,z:.6,targets:{rightHand:'C'}},{x:0,z:-.6,targets:{leftHand:'C'}}],
    camera:[1.1,1.75,4.9],snap:false};
  const aim=completeCamera(validate(plan));
  assert.deepEqual(aim,[...plan.camera,0,.96,0]);
  assert.deepEqual(resolveSet(plan).plan.camera,aim);
  assert.equal(plan.camera.length,3);
  const six=[1.1,1.75,4.9,7,8,2];
  assert.deepEqual(resolveSet(validate({...plan,camera:six})).plan.camera,six);
  assert.throws(()=>validate({...plan,camera:[0,.96,0]}),/Separate/);
  assert.throws(()=>validate({...plan,camera:[1,2,3,4]}));
  const lane={paths:[{kind:'walk',points:[[3,1],[9,9]]}],camera:[2,3,4]};
  assert.deepEqual(completeCamera(validate(lane)),[2,3,4,6,0,5]);
});

test('a sparse correction can complete a numeric tuple in any order, never append rows or leave holes',()=>{
  const draft={camera:[1,2,3],slide:{part:'box',by:[1]},items:[{kind:'box',x:0,z:0,label:'box',size:[.5]}]};
  const changes={'/camera/5':0,'/camera/4':1,'/camera/3':0,'/slide/by/1':.5,'/slide/by/2':0,
    '/items/0/size/2':1,'/items/0/size/1':.5};
  const result=validate(applySetChanges(draft,changes));
  assert.deepEqual(result.camera,[1,2,3,0,1,0]);
  assert.deepEqual(result.slide.by,[1,.5,0]);
  assert.deepEqual(result.items[0].size,[.5,.5,1]);
  assert.deepEqual(draft.camera,[1,2,3]);
  for(const patch of [{'/camera/5':1},{'/camera/3':false},{'/camera/6':9},{'/items/1':0},
    {'/camera/123456789':1},{'/items/0/size/1':1},{'/slide/by/2':'bad','/slide/by/1':0}])
    assert.throws(()=>applySetChanges(draft,patch));
});

test('the fallback shot includes all participants and keeps unrelated scenery out of its bounds',()=>{
  const rig=new Group(),carrier=new Mesh(new BoxGeometry(.2,.3,.2));
  carrier.position.set(0,1,0);rig.add(carrier);
  const distant=new Mesh(new BoxGeometry(10,6,6));
  distant.position.set(40,2,-40);
  const groups=[distant,rig];
  const session=swingSession({items:[{kind:'box',label:'item',x:0,z:0}],slide:{part:'item',by:[0,.3,0]}});
  session.capture(carrier);session.bake(groups);
  assert.equal(sharedActionShot(groups,1),undefined);
  for(const s of [-1,1]){
    const actor=new Mesh(new BoxGeometry(.42,1.8,.4));actor.position.set(0,.9,s);
    groups[1].add(actor);
  }
  const view=sharedActionShot(groups,1.1,43);
  assert.equal(view.fov,43);
  assert.ok(new Vector3(...view.target).distanceTo(new Vector3(0,.9,0))<.001);
  assert.ok(Math.abs(view.position[0])>Math.abs(view.position[2]));
  assert.ok(groups.every(g=>!g.parent));
});

test('the outer fingers follow a rounded sleeve without cutting into its through-shaft',()=>{
  const grip={radius:.075,sleeve:{inner:.052,slope:.15}};
  assert.equal(gripSection(grip,0,.01),.075);
  assert.ok(gripSection(grip,.0315,.01)<.07);
  assert.equal(gripSection(grip,.0315,.01),gripSection(grip,-.0315,.01));
  assert.equal(gripSection({radius:.026},.0315,.01),.026);
  const thick={radius:.075,sleeve:{inner:.069,slope:.11}};
  assert.ok(gripSection(thick,.032,.01)>.072);
});

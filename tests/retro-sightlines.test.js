import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSet} from '../src/modules/retro/layout.js';
import {worldMoods} from '../src/modules/retro/world-moods.js';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';

const street=()=>({world:{palette:'moon'},camera:[0,1.8,8,0,2,0],items:[
  {kind:'sign',x:0,y:2,z:0,size:[2,.6,.1],finish:{text:'HOLA'}},
  {kind:'lamp',x:.43,y:0,z:3}
]});

test('the line to the sign is cleared by nudging a single unbound post sideways once',()=>{
  const plan=street(),before=structuredClone(plan);
  const {plan:result,adjustments}=resolveSet(plan);
  assert.deepEqual(before,plan);
  const [change]=adjustments.fits;
  assert.equal(change.kind,'sightline');
  assert.equal(change.item,1);assert.equal(change.support,0);
  assert.ok(change.distance>0&&change.distance<.65);
  assert.deepEqual(result.camera,before.camera);
  assert.deepEqual(result.items[0],before.items[0]);
  assert.ok(result.items[1].x>.73);
  assert.deepEqual(resolveSet(result).plan,result);
  validateToolArguments('compose_set',result);
});

test('fixed, repeated, blocked, named and moving fixtures are kept where the author put them',()=>{
  for(const edit of [
    p=>{delete p.world;},p=>{delete p.camera;},p=>{p.snap=false;},p=>{p.hero=0;},
    p=>{p.items[1].fit=false;},p=>{p.items[1].label='bound';},p=>{p.items[1].repeat=3;},
    p=>{p.items[1].fixed=true;},p=>{p.items[1].z=-1;},p=>{p.items[1].x=0;},
    p=>{p.items.push({kind:'box',size:[.3,1,.3],x:.86,z:3});},
    p=>{p.actors=[{x:1.04,z:3}];},p=>{p.slide={part:0,by:[1,0,0],seconds:2};}
  ]){
    const p=street();edit(p);
    assert.deepEqual(resolveSet(p).plan.items,p.items);
  }
});

test('moods use the public world schema and preserve actor, camera and placement fields',()=>{
  for(const {world,light} of Object.values(worldMoods)){
    const input={...street(),world,light};
    assert.deepEqual(validateToolArguments('compose_set',input),input);
  }
});

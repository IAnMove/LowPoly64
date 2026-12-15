import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {resolveSet} from '../src/modules/retro/layout.js';
import {itemBasis} from '../src/modules/retro/targets.js';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';

const brace=()=>({
  world:{palette:'gold'},
  items:[
    {def:'stand',kind:'box',size:[.6,.6,.6],x:-1.6,y:.3,z:0},
    {def:'stand',kind:'cylinder',size:[.5,2.1,.5],x:-.8,y:.85,z:0,roll:55},
    {def:'stand',kind:'cylinder',size:[.5,2.1,.5],x:.8,y:.85,z:0,roll:55},
    {def:'stand',kind:'sphere',size:[.6,.6,.6],x:1.6,y:.3,z:0},
    {kind:'copy',of:'stand',x:3,z:-5,yaw:25},
  ],
});
const position=p=>new Vector3(p.x,p.y,p.z);
function ends(rod){
  const axis=new Vector3(0,1,0).transformDirection(itemBasis(rod));
  return [-1,1].map(side=>position(rod).addScaledVector(axis,side*rod.size[1]/2));
}
function check(input){
  const original=structuredClone(input);
  const {plan,adjustments}=resolveSet(validateToolArguments('compose_set',input));
  assert.deepEqual(input,original);
  assert.equal(adjustments.fits.length,1);
  assert.equal(adjustments.fits[0].kind,'link');
  assert.ok(adjustments.fits[0].gap>.2);
  const [cap,left,right,foot]=plan.items;
  for(const i of [0,3,4])assert.deepEqual(plan.items[i],input.items[i]);
  for(const [rod,anchor] of [[left,cap],[right,foot]])
    assert.ok(ends(rod).some(p=>p.distanceTo(position(anchor))<.3));
  assert.ok(ends(left).some(p=>ends(right).some(q=>p.distanceTo(q)<.1)));
  assert.deepEqual(resolveSet(plan).plan,plan);
  validateToolArguments('compose_set',plan);
}

test('rejoins a reversed brace in its own local frame and keeps all mounts and instances fixed',()=>{
  check(brace());
  const rotated=brace();
  for(const row of rotated.items.slice(0,4)){
    row.z=row.x;row.x=0;row.yaw=90;row.mirror=true;
  }
  check(rotated);
});

test('respects intentional gaps, existing contact, ambiguous anchors and moving parts',()=>{
  for(const edit of [
    p=>{delete p.world;},p=>{p.snap=false;},p=>{p.items[1].fit=false;},
    p=>{p.items[1].label='named';},p=>{p.items[1].roll=-55;},
    p=>{p.items[2].fixed=true;},p=>{p.items.push({...p.items[0],x:-1.65});},
    p=>{p.slide={part:4,by:[1,0,0],seconds:2};}
  ]){
    const p=brace();edit(p);
    assert.deepEqual(resolveSet(p).plan.items,p.items);
  }
});

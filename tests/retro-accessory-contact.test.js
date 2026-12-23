import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Line3, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { createPortrait } from '../src/modules/retro/set.js';
import { enclosesHead, seatTube } from '../src/modules/retro/accessory-contact.js';

test('closed fittings differ from a crown, a visor, a transparent cover and a user-defined offset',()=>{
  const shell={kind:'sphere',size:[.34,.32,.32],x:0,y:.02,z:0};
  const pin={of:'shell',slot:'head',fit:true};
  assert(enclosesHead(pin,[shell]));
  for(const delta of [{fit:false},{slot:'back'},{offset:[0,0,0]},{opacity:.4},{pitch:40}]){
    assert(!enclosesHead({...pin,...delta},[shell]));
  }
  for(const delta of [{y:.19},{material:'glass'},{opacity:.4},{size:[.27,.05,.1]},
    {kind:'box',wall:.01},{kind:'box',opening:{width:.2,height:.18}},{kind:'lathe'}])
    assert(!enclosesHead(pin,[{...shell,...delta}]));
});

test('collars and the hand follow the centre of a bent tube, with no change to the authored controls',()=>{
  const group=new Group(),pipe=new Group(),collar=new Group(),remote=new Group();
  group.add(pipe,collar,remote);
  group.position.set(.9,.2,-.4);group.rotation.y=.33;group.scale.setScalar(1.3);
  pipe.position.set(.21,.1,0);
  collar.position.set(.15,.55,.09);
  remote.position.set(.45,.6,.4);
  const rows=[{kind:'pipe',radius:.025,profile:[[0,0,0],[0,.4,0],[0,.6,.3]]},
    {kind:'cylinder',size:[.07,.04,.07]},{kind:'cylinder',size:[.07,.04,.07]}];
  const copy=JSON.stringify(rows);
  const grip=seatTube(group,rows);
  const near=new Line3(new Vector3(.21,.5,0),new Vector3(.21,.7,.3));
  assert(near.closestPointToPoint(collar.position,true,new Vector3()).distanceTo(collar.position)<1e-8);
  assert(new Vector3(0,1,0).applyQuaternion(collar.quaternion).dot(near.delta(new Vector3()).normalize())>.9999);
  assert.deepEqual(remote.position.toArray(),[.45,.6,.4]);
  const world=group.localToWorld(new Vector3(.25,.55,.09));
  assert(grip(world).distanceTo(collar.getWorldPosition(new Vector3()))<1e-8);
  assert.equal(JSON.stringify(rows),copy);
  assert.equal(seatTube(group,[rows[0],{...rows[1],kind:'box'},rows[2]]),undefined);
});

test('an original wearable stays editable after the enclosing accessory is removed',()=>{
  const samples=JSON.parse(readFileSync(new URL('../src/data/psx/flash-shots.json',import.meta.url)));
  const input=JSON.parse(samples.diver.raw),before=JSON.stringify(input);
  const args=prepareDirect('actor',input).args;
  const normalized=JSON.stringify(args);
  assert.equal(input.hat,'cap');
  assert.equal(args.hat,'hair'); // the custom assembly already replaces the built-in cap
  const make=args=>createPortrait(Object.assign(()=>null,{geometryOnly:true,era:args.era,world:args.world}),args);
  const headCount=g=>g.getObjectByName('Cabeza').children.length;
  const helmet=make(args);
  const free=make({...args,attach:args.attach.filter(pin=>pin.slot!=='head')});
  assert(headCount(helmet)<headCount(free));
  const hose=helmet.getObjectByName(input.wear.hand);
  const points=args.parts.find(row=>row.kind==='pipe').profile.map(xyz=>new Vector3(...xyz).add(hose.children[0].position));
  for (const ring of hose.children.slice(1)){
    const gap=Math.min(...points.slice(1).map((p,i)=>new Line3(points[i],p).closestPointToPoint(ring.position,true,new Vector3()).distanceTo(ring.position)));
    assert(gap<1e-6);
  }
  assert.equal(args.cut,'bob');
  assert.equal(JSON.stringify(args),normalized);
  assert.equal(JSON.stringify(input),before);
});

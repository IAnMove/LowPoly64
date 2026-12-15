import { shotMeter,collectSurfaces } from '../src/modules/retro/shot-meter.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh,BoxGeometry } from 'three';
import { clearPortrait, detailCamera } from '../src/modules/retro/portrait-view.js';

const lens={position:[0,1.48,2.4],target:[0,1.29,0],fov:36};
function block(w,h,d,x,y,z){
  const obj=new Mesh(new BoxGeometry(w,h,d));
  obj.position.set(x,y,z);
  return obj;
}

test('inspection lens moves around a partition without moving or hiding scenery',()=>{
  const actor=block(.53,1.9,.26,0,.95,0),wall=block(5,4,.34,0,1.8,1.73);
  const groups=[wall,actor];
  const before=groups.map(g=>g.position.toArray());
  const {camera,report}=clearPortrait(groups,actor,lens,1.2);
  assert.equal(report.before,0);
  assert.ok(report.changed&&report.after>.95);
  assert.deepEqual(camera.target,lens.target);
  assert.ok(camera.position[2]<1.56);
  assert.ok(camera.fov<=80);
  assert.deepEqual(groups.map(g=>g.position.toArray()),before);
  assert.deepEqual(clearPortrait(groups,actor,lens,1.2),{camera,report});
});

test('clear and over-budget portrait views keep the requested camera',()=>{
  const subject=block(.5,1.82,.3,0,.91,0);
  const {camera,report}=clearPortrait([subject],subject,lens,1);
  assert.equal(camera,lens);
  assert.equal(report.tried,1);
  assert.equal(report.changed,false);
  assert.equal(clearPortrait([subject],subject,lens,NaN),undefined);
  assert.equal(clearPortrait([subject],new Mesh(),lens),undefined);
  const enormous=block(1,1,1,0,0,0);
  enormous.geometry.attributes.position.count=150001;
  assert.equal(clearPortrait([subject,enormous],subject,lens),undefined);
});

test('the detail view clears backdrop obstructions and fits the full subject at any aspect ratio',()=>{
  const item=block(3,1,.62,11,30,-33),wall=block(9,8,.35,11,30,-30);
  const things=[item,wall];
  const positions=things.map(g=>g.position.toArray());
  let cleared=0;
  for(const a of [.51,1.3,1.89]){
    const pick=detailCamera(things,item,a);
    assert.ok(pick.report.after>.95&&pick.report.detail);
    const alone=detailCamera([item],item,a);
    if(shotMeter(collectSurfaces(things),alone.camera,a,192).marks[0].fraction<.4){
      assert.ok(pick.report.tried>1);
      cleared++;
    }
    const pass=shotMeter(collectSurfaces(things),pick.camera,a,192);
    const [l,t,r,b]=pass.marks[0].screen;
    assert.ok(l>=.09&&t>=.09&&r<=.91&&b<=.91);
    assert.ok(Math.max(r-l,b-t)>.54);
    assert.deepEqual(pick,detailCamera(things,item,a));
    assert.deepEqual(positions,things.map(g=>g.position.toArray()));
  }
  assert.ok(cleared>=1);
  assert.equal(detailCamera(things,wall,NaN),undefined);
  assert.equal(detailCamera(things,new Mesh()),undefined);
});

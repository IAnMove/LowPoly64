import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { cameraPath, cameraMark, filmOptions } from '../src/modules/viewport/camera-path.js';

function setup(){
  const camera=new PerspectiveCamera(38,1.8,.02,1200);
  camera.position.set(1,2.1,4.7);
  const target=new Vector3(.3,1,.2);
  camera.lookAt(target);
  return {camera,target};
}
const same=(a,b)=>assert(a.distanceTo(b)<1e-8,JSON.stringify([a,b]));

test('all recording formats share the same 24 Hz clock for dialogue and independent camera shots',()=>{
  for(const [name,w,h] of [['classic',960,720],['landscape',1280,720],['portrait',720,1280]]){
    assert.deepEqual(filmOptions(name,4.5),{width:w,height:h,fps:24,frames:108});
  }
  assert.deepEqual(filmOptions('constructor',6),filmOptions('landscape',6));
});

test('preview and export can sample out of order without changing the viewport camera',()=>{
  const {camera,target}=setup();
  const origin=cameraMark(camera,target),range=camera.position.distanceTo(target);
  for(const type of ['push','arc','orbit']){
    const track=cameraPath(camera,target,9/16,type);
    const mid=track(.5).position.clone();
    same(track(0).position,camera.position);
    assert.equal(track(0).aspect,9/16);
    const end=track(1);
    assert(Math.abs(end.position.distanceTo(target)-range*(type==='push'?.8:1))<1e-8);
    if(type==='orbit')same(end.position,camera.position);
    else assert(end.position.distanceTo(camera.position)>.25);
    for(const t of [.5,.8,.25,0]){
      const view=track(t);
      same(view.getWorldDirection(new Vector3()),target.clone().sub(view.position).normalize());
    }
    same(track(.5).position,mid);
    assert.deepEqual(cameraMark(camera,target),origin);
    assert.equal(camera.aspect,1.8);
  }
});

test('two chosen views move through the short arc across the seam with their own focus and field of view',()=>{
  const {camera,target}=setup();
  camera.position.set(-.05,1,-5);
  const start=cameraMark(camera,new Vector3(0,1,0));
  target.set(1,1.6,2);
  camera.position.set(1.05,1.6,-3);camera.fov=52;
  const path=cameraPath(camera,target,4/3,'marks',start);
  same(path(0).position,new Vector3(...start.eye));
  same(path(1).position,camera.position);
  const mid=path(.5);
  assert.equal(mid.fov,45);
  same(mid.position,new Vector3(.5,1.3,1-Math.hypot(5,.05)));
  assert.throws(()=>cameraPath(camera,target,4/3,'marks',{...start,eye:start.aim}));
});

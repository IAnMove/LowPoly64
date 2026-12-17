import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {groundReflection} from '../src/modules/retro/ground-reflection.js';
import {addWorldEffects} from '../src/modules/retro/world-effects.js';
import {directWorld} from '../src/modules/retro/world-colors.js';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';

function setup(weather='clear'){
  const root=new T.Group(),objects=new T.Group(),layer=new T.Group(),scene=new T.Scene();
  const floor=new T.Mesh(new T.PlaneGeometry(10,10).rotateX(-Math.PI/2));
  floor.userData.isTerrain=true;
  const marker=new T.Mesh(new T.BoxGeometry());
  scene.add(root,objects);objects.add(layer,marker);layer.add(floor);
  const camera=new T.PerspectiveCamera(43,1,.02,1000);
  camera.position.set(1,2,7);
  camera.lookAt(0,0,0);
  const settings={points:[]};
  const world=directWorld({palette:'coast',weather},42,'day',{position:[1,2,7],target:[0,0,0],fov:43},settings,true);
  world.sheen=.95;
  const previous={};
  let current=previous;
  const shots=[];
  const renderer={
    isWebGLRenderer:true,shadowMap:{autoUpdate:true},xr:{enabled:true},autoClear:true,
    state:{buffers:{depth:{setMask(){}}}},getRenderTarget:()=>current,setRenderTarget:t=>{current=t;},
    render(_,eye){
      assert.notEqual(current,previous);
      assert.equal(floor.visible,false);
      assert.equal(this.shadowMap.autoUpdate,false);
      assert.equal(root.getObjectByName('Reflejo del entorno').visible,false);
      shots.push(eye.position.toArray());
    }
  };
  function update(){
    scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    const plane=root.getObjectByName('Reflejo del entorno');
    plane.onBeforeRender(renderer,scene,camera);
    assert.equal(renderer.getRenderTarget(),previous);
    assert.equal(renderer.shadowMap.autoUpdate,true);
    assert.equal(renderer.xr.enabled,true);
    assert.equal(floor.visible,true);
    return plane.material.uniforms.opacity.value;
  }
  return {renderer,root,objects,marker,floor,layer,scene,shots,camera,world,settings,update,previous};
}

test('the mirror follows the true floor, the camera and moving objects without editing the model',()=>{
  const {renderer,root,objects,marker,floor,layer,shots,camera,settings,update}=setup();
  const cleanup=addWorldEffects(root,settings,renderer,objects);
  const surface=root.getObjectByName('Reflejo del entorno');
  assert.equal(surface.material.uniforms.rain.value,0);
  let released=0;
  for(const thing of [surface.getRenderTarget(),surface.geometry,surface.material])thing.addEventListener('dispose',()=>released++);
  assert.equal(objects.getObjectByName(surface.name),undefined);
  assert.ok(update()>.5);
  assert.equal(shots.length,1);
  assert.ok(Math.abs(shots[0][1]+1.998)<.0001);
  marker.position.x=2;update();assert.equal(shots.length,2);
  camera.position.y=3;update();assert.equal(shots.length,3);
  layer.position.y=.6;update();
  assert.ok(Math.abs(shots.at(-1)[1]+1.798)<.0001);
  layer.visible=false;assert.equal(update(),0);
  layer.visible=true;layer.rotation.x=.1;assert.equal(update(),0);
  layer.rotation.x=0;camera.position.y=.25;assert.equal(update(),0);
  camera.position.y=2;layer.remove(floor);assert.equal(update(),0);
  assert.equal(shots.length,4);
  cleanup();assert.equal(released,3);assert.equal(root.getObjectByName(surface.name),undefined);
});

test('reflections are optional, skip unlit stages and restore renderer state after a failed pass',()=>{
  const {renderer,root,objects,floor,world,settings,update,previous}=setup('rain');
  world.reflect=false;
  validateToolArguments('set_lighting',settings);
  assert.equal(groundReflection(root,settings,renderer,objects),undefined);
  delete world.reflect;
  assert.equal(groundReflection(root,settings,null,objects),undefined);
  world.sheltered=true;assert.equal(groundReflection(root,settings,renderer,objects),undefined);
  delete world.sheltered;world.sheen=.58;
  const release=groundReflection(root,settings,renderer,objects);
  assert.equal(root.children[0].material.uniforms.rain.value,1);
  renderer.render=()=>{throw Error('draw failed');};
  assert.throws(update,/draw failed/);
  assert.equal(renderer.getRenderTarget(),previous);assert.equal(renderer.xr.enabled,true);
  assert.equal(renderer.shadowMap.autoUpdate,true);assert.ok(floor.visible&&root.children[0].visible);
  release();assert.equal(root.children.length,0);
  world.weather='clear';
  assert.equal(groundReflection(root,settings,renderer,objects),undefined);
});

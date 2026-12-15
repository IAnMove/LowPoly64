import test from 'node:test';
import assert from 'node:assert/strict';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { directWorld,rgb } from '../src/modules/retro/world-colors.js';
import { paintSky } from '../src/modules/retro/sky-paint.js';
import { plate,dressArt } from '../src/modules/retro/illustration.js';
import { finishIndex,injectFinish } from '../src/modules/retro/shading.js';
import { isolate } from '../src/modules/retro/isolate.js';

const camera={position:[0,2,5],target:[0,2,0],fov:48};
const actors=[{x:0,z:0,face:'smile'},{x:-1,z:0,faceArt:'atlas',headScale:1.1}];

test('a cast can share one art direction while keeping specific faces at their own scale',()=>{
  for(const [art,face,index] of [['cel','cel',3],['ink','ink',4],['wash','cel',5],['noir','ink',6]]){
    const world={art,palette:'gold',weather:'aurora',horizon:'spires'};
    const p=validateToolArguments('compose_set',{world,actors,items:[
      {kind:'box',x:1,z:0,finish:{pattern:'stone'}},
      {kind:'cloth',x:2,z:0,finish:{pattern:'seal'}},
      {kind:'cloth',x:3,z:0,finish:{pattern:'brocade'}}]});
    const solo=isolate(p,'actors-0'),fixed=isolate(p,'actors-1');
    assert.equal(solo.args.faceArt,face);
    assert.equal(fixed.args.faceArt,'atlas');assert.equal(fixed.args.headScale,1.1);
    assert.equal(solo.args.headScale,face==='cel'?1.16:undefined);
    assert.equal(actors[0].faceArt,undefined);
    const light={};
    const settings=directWorld(world,38,'dusk',camera,light,true);
    assert.equal(finishIndex(light),index);
    assert.equal(settings.art,art);
    validateToolArguments('set_lighting',light);
    const a=paintSky(settings,192,96);
    assert.deepEqual(a,paintSky(settings,192,96));
    // When the real floor ends in the fog it must meet the painted horizon,
    // including the very last pixel, without a line through the foreground.
    for(const i of [48*192*4,a.length-4])assert.deepEqual([...a.slice(i,i+3)],rgb(light.horizon));
    assert.notDeepEqual(a,paintSky({...settings,art:undefined},192,96));
  }
  const row={...actors[0],faceArt:'ink'};dressArt(row,{art:'cel'});assert.equal(row.faceArt,'ink');
  assert.throws(()=>validateToolArguments('compose_set',{world:{art:'url(xx)'},actors}));
});

test('color plates preserve alpha, include every row, and retain the original renderer styles',()=>{
  const source=new Uint8ClampedArray([10,14,24,0,124,145,116,105,45,33,51,255,164,45,33,140]);
  const a=source.slice(),b=source.slice();
  plate(a,2,2,'cel');plate(b,2,2,'ink');
  assert.notDeepEqual(a,b);
  for(let i=3;i<source.length;i+=4){
    assert.equal(a[i],source[i]);assert.equal(b[i],source[i]);
  }
  assert.equal(finishIndex(),0);assert.equal(finishIndex({finish:'cartridge'}),1);
  assert.equal(finishIndex({finish:'arcade'}),2);
  const shader={uniforms:{},fragmentShader:'void main(){\n#include <opaque_fragment>\n}'};
  const uniform={value:0};injectFinish(shader,uniform);
  assert.match(shader.fragmentShader,/rvFinish/);
  assert.equal(shader.uniforms.rvFinish,uniform);
  assert.equal(shader.fragmentShader.split('#include <opaque_fragment>').length,2);
});

test('gouache and noir engravings use reproducible pigment on the surface and keep alpha',()=>{
  const canvas=new Uint8ClampedArray(128*48*4);
  for(let i=0;i<canvas.length;i+=4)canvas.set([116,130,148,(i>>2)%256],i);
  const a=canvas.slice(),b=canvas.slice();
  plate(a,128,48,'wash');
  plate(b,128,48,'noir');
  for(const [art,p] of [['wash',a],['noir',b]]){
    const repeat=canvas.slice();
    plate(repeat,128,48,art);
    assert.deepEqual(p,repeat);
    const tones=new Set();
    for(let i=0;i<canvas.length;i+=4){
      assert.equal(p[i+3],canvas[i+3]);
      tones.add(p[i]);
    }
    assert.ok(tones.size>1);
  }
  assert.notDeepEqual(a,b);
  const warm=new Uint8ClampedArray([253,12,29,44]);
  plate(warm,1,1,'noir');
  assert.ok(warm[0]>warm[1]+50&&warm[0]>warm[2]+50);
  assert.equal(warm[3],44);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';
import {directWorld,swatches} from '../src/modules/retro/world-colors.js';
import {paintSky} from '../src/modules/retro/sky-paint.js';
import {paintOrbits} from '../src/modules/retro/sky-orbits.js';
import {noiseField} from '../src/modules/retro/world-noise.js';
import {worldMoods} from '../src/modules/retro/world-moods.js';

const camera={position:[0,1.3,5],target:[0,1,0],fov:52};
const scene={actors:[{x:0,z:0,face:'gentle'}]};
const validate=world=>validateToolArguments('compose_set',{...scene,world});
test('all mood buttons resolve to editable scenery and the stage accepts the result',()=>{
  for(const [key,preset] of Object.entries(worldMoods)){
    const plan=validate(preset.world);
    const light={};
    const settings=directWorld(plan.world,13,preset.light,camera,light);
    assert.deepEqual(validateToolArguments('set_lighting',light).world,settings);
    assert.equal(settings.orbit,preset.world.orbit,key);
    assert.equal(Object.hasOwn(settings,'disc'),!!preset.world.orbit);
  }
  assert.throws(()=>validate({orbit:'url(planet.png)'}));
  assert.throws(()=>validate({disc:.1}));
});

for(const orbit of ['rings','moons','eclipse']){
  test(orbit+' is visible, reproducible, optional and fixed to the celestial sphere',()=>{
    const world=directWorld({palette:'moon',weather:'stars',horizon:'plain',orbit},21,'night',camera,{});
    const sky=spec=>paintSky(spec,256,128);
    const pixels=sky(world);
    assert.deepEqual(pixels,sky(world));
    assert.notDeepEqual(pixels,sky({...world,orbit:undefined}));
    assert.deepEqual(sky({...world,sun:'hidden'}),sky({...world,orbit:undefined,sun:'hidden'}));
    for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],255);
    const w=384,h=192,n=w*h;
    const mask=new Uint8ClampedArray(n).fill(255);
    const render=bearing=>{
      const p=new Uint8ClampedArray(4*n);
      paintOrbits(p,w,h,{...world,bearing},swatches(world),mask,noiseField(43));
      return p;
    };
    const zero=render(0),edge=render(Math.PI);
    assert.deepEqual(edge,render(-Math.PI));
    let count=0;
    for(let i=0;i<n;i++){
      const target=i+(i%w<w/2?w/2:-w/2);
      for(let c=0;c<4;c++)assert.equal(edge[i*4+c],zero[target*4+c]);
      if(edge[i*4])count++;
    }
    assert.ok(count>100&&count<n*.10);
    mask.fill(0);
    assert.deepEqual(render(0),new Uint8ClampedArray(4*n));
  });
}

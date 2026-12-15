import test from 'node:test';
import assert from 'node:assert/strict';
import {directWorld,swatches} from '../src/modules/retro/world-colors.js';
import {panoramaBrush} from '../src/modules/retro/distant-hills.js';
import {skyline} from '../src/modules/retro/skyline.js';
import {noiseField} from '../src/modules/retro/world-noise.js';

test('a skyline stroke crossing either end continues on the same row',()=>{
  const canvas=new Uint8ClampedArray(7*3*4);
  const {line,dot}=panoramaBrush(canvas,7,3);
  line(-1,1,2,[255,90,35]);
  line(7,1,2,[255,90,35]);
  assert.deepEqual([...canvas.entries()].filter(([,n])=>n===255).map(([i])=>i),[28,52]);
  dot(0,0,1,[70,30,10]);
  assert.equal(canvas[6*4],70);
  assert.equal(canvas.at(-4),0);
});

test('scenery reacts to its own seed without touching the atmosphere outside its belt',()=>{
  const w=384,h=192;
  function paint(horizon,seed){
    const world=directWorld({palette:'coast',horizon},seed,'dusk',{position:[3,3,7],target:[0,1,0],fov:48},{});
    const bytes=new Uint8ClampedArray(w*h*4);
    skyline(bytes,w,h,world,swatches(world),noiseField(seed));
    assert.ok(!bytes.slice(0,w*4*h*.21).some(Boolean));
    assert.ok(!bytes.slice(w*4*h*.65).some(Boolean));
    assert.ok(!bytes.some((v,i)=>i%4===3&&v));
    return bytes;
  }
  const shots=new Set();
  for(const name of ['karst','terraces','decks']){
    const a=paint(name,639);
    assert.deepEqual(a,paint(name,639));
    assert.notDeepEqual(a,paint(name,109));
    shots.add(a.join(','));
  }
  assert.equal(shots.size,3);
});

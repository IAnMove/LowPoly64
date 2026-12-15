import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { callSceneTool } from '../server/agent/scene-profile.js';
import { psxPlan, composePsx } from '../server/agent/psx-profile.js';
import { quantizePsx } from '../src/modules/texture/psx-paint.js';
import { compileObject } from '../src/modules/objects/object-design.js';

const id='rv_test_1234';
test('only bounded texture recipes and vector path data can reach the renderer', () => {
  for (const texture of ['neon:夜港','facade','svg:M16 1L31 31H1Z','none','brick','glass','road']) {
    assert.equal(validateToolArguments('update_object_appearance',{id,texture}).texture,texture);
  }
  for (const texture of ['svg:<script/>','https://example.com/a.png','neon:<img>','neon:'+'A'.repeat(17),
    'neon:', 'neon:  ', 'svg:M0 1L0 2Z'.repeat(32),'svg:M0 0 url(test)','svg:M0 0L1Z','svg:M200 0L1 3V4Z','roof',{}])
    assert.throws(()=>validateToolArguments('update_object_appearance',{id,texture}),{code:'VALIDATION_ERROR'});
});

test('one material for a row of buildings, overridden by an individual sign',async()=>{
  const operations=[];
  const place=async(name,args)=>{
    operations.push([name,args]);
    return {ok:true,data:{id,previewId:'preview_12345678',baseCenter:[0,0,0]}};
  };
  await callSceneTool(place,'place_parts',{name:'Hotel',texture:'facade',copies:[[9,0,0]],
    parts:[{shape:'box',size:[5,9,4],at:[0,4.5,0],color:'#867'},
      {shape:'box',size:[4,1,.1],at:[0,2,2.1],color:'#f33',texture:'neon:HOTEL'}]});
  assert.deepEqual(operations[1][1].finishes.map(f=>f.texture),['facade','neon:HOTEL','facade','neon:HOTEL']);
  assert.ok(operations[0][1].recipe.parts.every(p=>!('texture' in p)));
});

test('all rows are checked before changing the editor and expansion is bounded',async()=>{
  const calls=[];
  for(const rows of [
    [['road',0,0,0,10,30],['unknown',1,1,1,2,3,4]],
    [['block:SHOP',0,0,0,2,2,2]], [['taxi',0,0,0,'#000',721]], [['road',0,0,0,10,120]],
    Array.from({length:11},()=>['coupe',0,0,0]),
  ]) await assert.rejects(composePsx(name=>calls.push(name),{rows}),{code:'VALIDATION_ERROR'});
  assert.equal(calls.length,0);
});

test('the logged compact Flash response compiles to editable real geometry in one call',async()=>{
  const plan=JSON.parse(readFileSync(new URL('../docs/psx-layout.json',import.meta.url)));
  const {groups,pieces}=psxPlan(plan);
  assert.equal(groups.length,12);
  assert.equal(pieces,49);
  let count=0;
  const report=await composePsx(async (name,args)=>{
    if(name==='preview_object') count+=compileObject(args.recipe).pieces.length;
    return {ok:true,data:{id,previewId:'preview_12345678',baseCenter:[0,0,0],visible:10}};
  },plan);
  assert.equal(count,pieces);
  assert.equal(report.data.visible,10);
  assert.ok(JSON.stringify(report).length<200);
});

test('PSX quantization produces only five bit channels and preserves alpha',()=>{
  const pixels=new Uint8ClampedArray(Array.from({length:256},(_,i)=>[i,255-i,i,i]).flat());
  quantizePsx(pixels,16,()=>0.5,10);
  const levels=new Set(Array.from({length:32},(_,i)=>Math.round(i*255/31)));
  assert.ok(pixels.every((v,i)=>i%4===3 ? v===Math.floor(i/4) : levels.has(v)));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readPlan, validatedPlan } from '../src/modules/retro/plan-file.js';

const actor={command:'design_actor',args:{face:'beard',outfit:'overalls',hat:'flat'}};
const group={command:'compose_set',args:{items:[{kind:'box',bevel:.01,x:0,z:0}]}};
const file=value=>new Blob([JSON.stringify(value)],{type:'application/json'});

test('local plan import accepts only the two complete declarative design contracts',async()=>{
  for(const plan of [actor,group]){
    const loaded=await readPlan(file(plan));
    assert.deepEqual(loaded,plan);
    assert.notEqual(validatedPlan(plan).args,plan.args);
  }
  for(const raw of [null,12,'x',actor.args,{...actor,code:'anything'},
    {command:'clear_scene',args:{confirm:true}},
    {command:'compose_set',args:{items:[{kind:'copy',def:'a',of:'a',x:0,z:0}]}},
    {command:'design_actor',args:{...actor.args,fabric:{art:'https://example.invalid/t.png'}}},
    {command:'compose_set',args:{items:[{kind:'box',x:0,z:0,bevel:200}]}}
  ])await assert.rejects(readPlan(file(raw)));
  await assert.rejects(readPlan(new Blob(['{'])),/válido/);
  let read=false;
  await assert.rejects(readPlan({size:2_000_001,text(){read=true;}}),/2 MB/);
  assert.equal(read,false);
});

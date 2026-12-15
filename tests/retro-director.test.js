import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { retroTools, MCP_TOOLS } from '../src/modules/agent/tool-catalog.js';
import { checkSet } from '../src/modules/retro/contract.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { isolate, listParts } from '../src/modules/retro/isolate.js';

const plans=JSON.parse(readFileSync(new URL('../src/data/psx/retro-plans.json',import.meta.url)));
test('a novel assembly can be extracted from a plan without losing repeated parts',()=>{
  const bar={kind:'beam',x:0,z:0,end:[0,2,0],repeat:2,step:[1,0],group:'Marquesina'};
  const args={items:[bar,{kind:'box',x:.5,z:0,y:2,roll:12,material:'timber',group:bar.group},
    {kind:'car',x:5,z:2,repeat:3,step:[0,5]}],actors:[{x:3,z:-1,pose:'carry'}]};
  assert.deepEqual(validateToolArguments('compose_set',args),args);
  assert.equal(listParts(args).length,3);
  const parts=isolate(args,'items-0');
  assert.deepEqual(parts.args.items,args.items.slice(0,2));
  assert.equal(parts.args.ground,'none');
  assert.equal(isolate(args,'items-2').args.items[0].repeat,undefined);
  assert.equal(args.items[2].repeat,3);
  for(const id of ['items-0','items-2','actors-0']){
    const plan=isolate(args,id);
    validateToolArguments(plan.command,plan.args);
  }
  for(const end of [undefined,[0,0,0],[1,1]]){
    assert.throws(()=>validateToolArguments('compose_set',{items:[{...bar,end}]}),{code:'VALIDATION_ERROR'});
  }
});
test('seating and tabletop alignment is local, orientation-aware and reversible',()=>{
  const args={items:[{kind:'table',x:3,z:-2,yaw:90},{kind:'tray',x:3,z:-2},
    {kind:'cup',x:3,z:-2},{kind:'chair',x:4.34,z:-2}],
    actors:[{x:4.25,z:-2,pose:'sit',prop:'fries'}]};
  const {plan,adjustments}=resolveSet(args);
  assert.equal(args.actors[0].x,4.25);
  assert.equal(plan.actors[0].pose,'eat');
  assert.ok(plan.actors[0].x<4);
  assert.equal(plan.actors[0].x,plan.items[3].x);
  assert.ok(Math.sin(plan.actors[0].yaw*Math.PI/180)<-.9);
  assert.ok(plan.items[2].y>plan.items[1].y);
  assert.equal(adjustments.seats,1);
  const literal={...args,snap:false};
  assert.deepEqual(resolveSet(literal).plan,literal);
});
test('the Flash cafe remains intact while its automatically fitted view uses an unoccupied seat',()=>{
  const args=plans['flash-cafe'].plan.args;
  const {plan,adjustments}=resolveSet(args);
  assert.ok(adjustments.camera);
  assert.equal(args.actors[0].yaw,180);
  assert.equal(plan.actors[0].yaw,0);
  assert.equal(plan.actors[0].pose,'eat');
  assert.notDeepEqual(args.camera,plan.camera);
});
test('dedicated Flash profiles validate each saved unmodified tool input',()=>{
  assert.equal(retroTools.get('actor').name,'design_actor');
  assert.equal(retroTools.get('set').name,'compose_set');
  assert.ok(!MCP_TOOLS.some(tool=>tool.name==='compose_set'));
  assert.ok(plans['flash-actor'] && plans['flash-rail']);
  for (const {plan:{command,args},usage} of Object.values(plans)){
    assert.deepEqual(validateToolArguments(command,args),args);
    assert.ok(usage.output>0 && usage.total>=usage.output && usage.tools>=1);
  }
});
test('actor requests reject unknown fields, poses and unsafe texture strings',()=>{
  const base={face:'smile',outfit:'tracksuit'};
  for (const extra of [{pose:'invalid'},{color:'url(a)'},{name:'<img>'},{look:90},{scale:0},{image:'x'}])
    assert.throws(()=>validateToolArguments('design_actor',{...base,...extra}),{code:'VALIDATION_ERROR'});
  assert.deepEqual(validateToolArguments('design_actor',base),base);
});
test('set budgets and camera checks apply before editing the live scene',()=>{
  const cabin={kind:'cabin',x:3,z:-2};
  for(const plan of [{},{items:[{...cabin,kind:'script'}]},
    {actors:Array.from({length:3},()=>({x:1,z:0,repeat:12,scatter:6}))},
    {items:[{...cabin,repeat:2}]},{items:[{...cabin,repeat:20,step:[90,0]}]},
    {paths:[{kind:'rail',points:[[0,2],[0,2]]}]},
    {paths:[{kind:'road',points:[[-180,180],[180,-180],[-180,180]]}]},
    {items:[cabin],camera:[0,1,2,0,1,2]}])
    assert.throws(()=>validateToolArguments('compose_set',plan),{code:'VALIDATION_ERROR'});
  const solo={items:[cabin],ground:'none'};
  assert.equal(checkSet(solo),undefined);
  assert.deepEqual(validateToolArguments('compose_set',solo),solo);
});

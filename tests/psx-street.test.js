import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composePsx, psxPlan } from '../server/agent/psx-profile.js';
import { buildPsxStreet } from '../src/modules/objects/psx-street.js';
import { compileObject } from '../src/modules/objects/object-design.js';

const flash = JSON.parse(readFileSync(new URL('../src/data/psx/street.json', import.meta.url)));

test('one live Flash street plan builds all 23 groups and keeps the model reply small',async()=>{
  const plan=psxPlan(flash);
  assert.equal(plan.groups.length,23);
  assert.equal(plan.pieces,511);
  assert.deepEqual(plan,psxPlan(flash));
  const parts=plan.groups.flatMap(g=>g.parts);
  for (const sign of flash.street.signs.flatMap(s=>s.split('|')))
    assert.ok(parts.some(p=>p.texture==='neon:'+sign),sign);
  assert.ok(parts.some(p=>p.texture==='road'));
  assert.ok(parts.some(p=>p.color===flash.street.paint));
  const calls=[];
  let pieces=0;
  const report=await composePsx(async (name,args)=>{
    calls.push(name);
    if (name==='preview_object') pieces+=compileObject(args.recipe).pieces.length;
    return {ok:true,data:{baseCenter:[0,0,0],previewId:'preview_12345678',visible:21,issueCount:0}};
  },flash);
  assert.equal(pieces,511);
  assert.equal(calls.length,2*plan.groups.length+3);
  assert.equal(calls.at(-1),'review_scene');
  assert.ok(JSON.stringify(report).length<180);
});

test('street changes the actual geometry, camera and surfaces and supports extra rows',()=>{
  const day=psxPlan({street:{style:'garage',traffic:'empty'},light:'day'});
  const busy=psxPlan({street:{style:'arcade',traffic:'busy',hero:'bus',wet:true,seed:12}});
  assert.equal(day.groups.length,20);
  assert.equal(busy.groups.length,26);
  assert.ok(!day.groups.some(g=>g.parts.some(p=>p.texture==='road')));
  assert.equal(day.lighting.points.length,0);
  assert.notDeepEqual(day.camera,busy.camera);
  const custom=psxPlan({street:{},rows:[['cone',2,0,-12,1,1,1]],camera:[1,3,7,0,4,-12]});
  assert.equal(custom.groups.at(-1).parts[0].shape,'cone');
  assert.deepEqual(custom.camera.position,[1,3,7]);
  const local=buildPsxStreet(flash.street,flash.light);
  assert.deepEqual(local.view.camera,psxPlan(flash).camera);
  const other=buildPsxStreet({...flash.street,seed:1998});
  assert.notDeepEqual(local.groups[2].parts,other.groups[2].parts);
});

test('street schema and expansion limits fail before modifying the editor',async()=>{
  const calls=[];
  for(const plan of [{},{street:{style:'unknown'}},{street:{seed:-1}},
    {street:{signs:['NIGHT|<script>']}},{street:{paint:'blue'}},{street:{signs:['A'.repeat(17)]}},
    {street:{},rows:[['bad',0,0,0]]},{street:{},rows:Array.from({length:6},()=>['coupe',0,0,3])}])
    await assert.rejects(composePsx(name=>calls.push(name),plan),{code:'VALIDATION_ERROR'});
  assert.equal(calls.length,0);
});

test('all districts accept both extremes of traffic and the day and night finishes',()=>{
  for (const style of ['market','hotel','garage','arcade','office']) {
    for (const [light,traffic,seed] of [['day','empty',0],['night','busy',2147483647],['dusk','light',24]]) {
      const plan=psxPlan({street:{style,traffic,seed,accent:'#f45',hero:'taxi',wet:light==='day'},light});
      assert.ok(plan.pieces<=800);
      assert.ok(plan.groups.every(g=>g.parts.length<=96));
    }
  }
});

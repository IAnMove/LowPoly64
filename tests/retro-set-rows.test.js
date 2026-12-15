import test from 'node:test';
import assert from 'node:assert/strict';
import {callSet,applySetChanges} from '../server/agent/set-drafts.js';
import {planSource} from '../scripts/flash-evidence.mjs';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';

const row={kind:'box',x:0,z:0};
const head={...row,kind:'def',def:'part'};
const body={...row,def:'part'};
const copy={...row,kind:'copy',of:'part'};
const bad={items:[head,body,copy,{...head,def:'new'}]};
const inserts=[{...row,kind:'sphere',def:'new'},{...copy,of:'new',x:3,label:'hero'}];

test('a header and a missing assembly can be corrected together without resending the full set',async()=>{
  const routed=[];
  const send=async(name,plan)=>{routed.push(plan);return {ok:true};};
  const source=structuredClone(bad);
  const a=await callSet(send,source);
  assert.equal(a.ok,false);
  assert.equal(routed.length,0);
  assert.deepEqual(a.error.details.map(d=>d.path),['/items/0','/items/3']);
  assert.deepEqual(a.error.details[0].changes,{'/items/0':[]});
  assert.match(a.error.details[1].message,/Empty definition/);
  const changes={'/items/3':inserts,'/items/0':[],'/items/1/color':'#2f6','/hero':'hero'};
  const retry={fix:{draft:a.error.draft,changes}};
  const result=await callSet(send,retry);
  assert.ok(result.ok);
  assert.deepEqual(source,bad);
  assert.deepEqual(routed,[{items:[{...body,color:'#2f6'},copy,...inserts],hero:'hero'}]);
  assert.equal(planSource([{input:bad,status:'error'},{input:retry,status:'completed'}],routed[0]),'patched');
  await assert.rejects(callSet(send,retry),{code:'INVALID_CORRECTION'});
  assert.equal(routed.length,1);
});

test('row edits still pass schema and assembly validation, with no encounter between drafts',async()=>{
  const send=async()=>{throw Error('must not route');};
  const a=await callSet(send,bad);
  const self={...copy,def:'part'};
  const second=await callSet(send,{fix:{draft:a.error.draft,changes:{'/items/0':self,'/items/3':inserts}}});
  assert.equal(second.ok,false);
  assert.equal(second.error.details[0].keyword,'definition');
  const next=await callSet(send,{fix:{draft:second.error.draft,changes:{'/items/0':[], '/items/-':{...row,extra:4}}}});
  assert.equal(next.ok,false);
  assert.ok(next.error.details.some(d=>d.keyword==='additionalProperties'));
  assert.ok(next.error.draft!==second.error.draft);
  for(const changes of [{'/items/1':Array(17).fill(row)},{'/items/0':[null]},
      {'/items/0':[row],'/items/0/x':4},{'/items/1':{x:0}},{'/items/-':[]},
      {'/items/1':{...row,constructor:4}},{'/items/1':{...row,finish:JSON.parse('{"__proto__":{}}')}},
      {'/items/99':row},{'/items/-':row,'/items/2':'actors'},{'/items/0':null},
      {'/items/0':{...row,x:Infinity}},{'/items/01':row},{'/actors/0':row}]){
    assert.throws(()=>applySetChanges(bad,changes),{code:'INVALID_CORRECTION'});
  }
  assert.throws(()=>applySetChanges({items:Array(80).fill(row)},{'/items/-':row}),{code:'INVALID_CORRECTION'});
  assert.throws(()=>validateToolArguments('compose_set',applySetChanges({items:[row]},{'/items/-':{...row,kind:'custom',src:'file'}})));
});

test('all row changes use old indices, preserve numeric focus and do not mutate inputs',()=>{
  const plan={items:[row,body,copy],hero:2};
  const changes={'/items/-':row,'/items/2/y':2,'/items/0':[row,row]};
  const next=applySetChanges(plan,changes);
  assert.equal(next.hero,3);
  assert.equal(next.items[next.hero].y,2);
  assert.equal(plan.items[2].y,undefined);
  assert.deepEqual(next,applySetChanges(plan,Object.fromEntries(Object.entries(changes).reverse())));
  assert.throws(()=>applySetChanges(plan,{'/items/2':[]}),/hero/);
  assert.deepEqual(applySetChanges(plan,{'/items/2':[],'/hero':null}),{items:[row,body]});
  assert.deepEqual(applySetChanges({actors:[{x:0,z:1}]},{'/items/-':row}).items,[row]);
});

test('MCP returns an actionable missing copy even alongside a row limit error',async()=>{
  const world={palette:'moon'};
  const routed=[];
  const send=async(name,args)=>{routed.push(args);return {ok:true};};
  const items=[{...body,def:'inner'},{...copy,def:'outer',of:'inner'},...Array.from({length:79},(_,i)=>({...row,x:i}))];
  const rejected=await callSet(send,{world,items});
  assert.equal(rejected.error.details[0].keyword,'unplaced');
  assert.equal(rejected.error.details[0].path,'/items/1/def');
  assert.match(rejected.error.message,/80 rows/);
  const a=await callSet(send,{fix:{draft:rejected.error.draft,changes:{'/items/79':[]}}});
  assert.equal(a.error.details[0].keyword,'unplaced');
  assert.equal(routed.length,0);
  const b=await callSet(send,{fix:{draft:a.error.draft,changes:{'/items/79':{...copy,of:'outer',x:30}}}});
  assert.equal(b.ok,true);
  assert.equal(routed.length,1);assert.equal(routed[0].items.at(-1).of,'outer');
  assert.equal(items.length,81);
});

test('a worn or filled definition is in use, and local editing can keep unused library shapes',async()=>{
  const world={palette:'gold'};
  const send=async()=>({ok:true});
  for(const input of [
    {items:[body,{...row,fill:{of:'part'}}]},
    {items:[body,row],actors:[{x:0,z:0,attach:[{of:'part',slot:'back'}]}]},
    {snap:false,items:[body,row]},
  ])assert.ok((await callSet(send,{world,...input})).ok);
  const seed={world,items:[body,row]};
  assert.deepEqual(validateToolArguments('compose_set',seed),seed);
  const rejected=await callSet(send,seed);
  assert.equal(rejected.error.details[0].keyword,'unplaced');
  const success=await callSet(send,{fix:{draft:rejected.error.draft,changes:{'/items/-':copy}}});
  assert.ok(success.ok);
});

test('a coil or shaped sweep can be inserted or revised without resending the scene',()=>{
  const shape={kind:'sweep',x:0,z:0,profile:[[0,0,0,.1],[0,1,0,.2],[1,2,0,0]]};
  const coil={kind:'coil',x:2,z:5,size:[2,4,3],radius:.2,turns:-2,taper:0};
  const p=applySetChanges({items:[row]},{'/items/0':shape,'/items/-':coil});
  const profile=[[1,1,1,.1],[2,2,2,.25],[2,3,5,0]];
  const q=applySetChanges(p,{'/items/0/profile':profile,'/items/1/turns':1.5});
  const out=validateToolArguments('compose_set',q);
  assert.deepEqual(out.items[0].profile,profile);
  assert.equal(out.items[1].turns,1.5);
  assert.deepEqual(p.items[0],shape);
});

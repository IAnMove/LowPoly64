import test from 'node:test';
import assert from 'node:assert/strict';
import { assemblyCost } from '../src/modules/retro/assembly.js';
import { expansionHint } from '../server/agent/set-budget.js';
import { callSet, applySetChanges } from '../server/agent/set-drafts.js';

const block={kind:'box',x:0,z:0};
const unit=[{...block,def:'item'},{kind:'ring',def:'item',x:0,z:0,spokes:4}];
const rack={...block,def:'rack',fill:{of:'item',rows:3,cols:4}};
const set={items:[...unit,rack,...Array.from({length:5},(_,i)=>({kind:'copy',of:'rack',x:i,z:0}))],
  actors:[{x:0,z:1,attach:[{of:'item',slot:'hand'}]}]};

test('a budget hint counts nested copies, spokes, contents and pins without modifying the rejected plan',async()=>{
  const plan=structuredClone(set),before=structuredClone(plan);
  const hint=expansionHint(plan);
  assert.equal(hint.total,5*(12*8+2)+9);
  assert.equal(hint.limit,320);
  assert.ok(hint.after<=hint.limit);
  assert.ok(Object.keys(hint.changes).every(k=>k.startsWith('/items/2/fill/')));
  const reduced=applySetChanges(plan,hint.changes);
  assert.equal(assemblyCost(reduced),hint.after);
  assert.equal(expansionHint(reduced),undefined);
  assert.deepEqual(plan,before);
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  plan.items[0].material='missing';
  const {error}=await callSet(route,plan);
  assert.equal(calls.length,0);
  assert.deepEqual(error.details.find(o=>o.keyword==='expansion'),hint);
  assert.ok(error.details.some(o=>o.path==='/items/0/material'));
  const corrected=await callSet(route,{fix:{draft:error.draft,changes:{...hint.changes,'/items/0/material':'metal'}}});
  assert.equal(corrected.ok,true);
  assert.deepEqual(calls,[{...reduced,items:[{...reduced.items[0],material:'metal'},...reduced.items.slice(1)]}]);
});

test('budget advice is bounded on invalid input, uses only existing scalar fields and respects repetition limits',()=>{
  const rack={kind:'beam',x:0,z:0,end:[0,1,0],standoff:[.08,0,0],repeat:24,step:[1,0]};
  const plan={items:Array.from({length:7},()=>rack)};
  const hint=expansionHint(plan);
  assert.equal(hint.total,504);
  assert.equal(hint.after,318);
  assert.deepEqual(expansionHint(plan),hint);
  for(const bad of [{items:[null]},{items:[{...block,fill:{of:'a'}}]},{items:[{...block,def:'a',fill:{of:'a'}}]},
    {items:[{...block,repeat:1e6}]},{items:[{...block,spokes:{}}]},{items:Array(81).fill(block)},
    {...set,actors:[{attach:[null]}]},{...set,actors:'abc'},{...set,items:[{kind:'copy',of:{}}]}]){
    assert.equal(expansionHint(bad),undefined);
  }
});

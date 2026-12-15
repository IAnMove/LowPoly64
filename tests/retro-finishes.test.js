import test from 'node:test';
import assert from 'node:assert/strict';
import { partsByName } from '../src/modules/retro/assembly.js';
import { surfaceHints } from '../src/modules/retro/surface-detail.js';
import { paving } from '../src/modules/retro/paving.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

test('folds and enamel are inferred from structure only for unpainted pieces',()=>{
  const page={kind:'box',def:'A',x:0,z:0,size:[.21,.14,.012],color:'#eed',repeat:2,step:[0,.02]};
  const knob={kind:'sphere',def:'B',x:0,z:0,radius:.075,label:'K'};
  const items=[page,knob,{kind:'copy',x:-.2,z:.3,of:'B',label:'C'}];
  const pack={slot:'pack',of:'A'};
  const actors=[{x:0,z:0,attach:[pack],targets:{rightHand:'C/K'}}];
  const plan=validateToolArguments('compose_set',{items,actors});
  const dress=surfaceHints(plan,partsByName(plan.items));
  const card={...page},handle={...knob};
  dress(card,plan.items[0],pack);
  dress(handle,plan.items[1]);
  assert.equal(handle.material,'enamel');
  assert.equal(card.material,'paper');
  assert.equal(card.finish.pattern,'fold');
  validateToolArguments('compose_set',{items:[card,handle,items[2]],actors});
  assert.deepEqual(plan,{items,actors});
  for(const [edit,parent] of [[{},{}],[{fit:false},pack],[{color:'#324'},pack],
    [{finish:{pattern:'wood'}},pack],[{material:'stone'},pack],[{size:[.17,.12,.08]},pack]]){
    const row={...page,...edit};
    dress(row,plan.items[0],parent);
    assert.deepEqual(row,{...page,...edit});
  }
  const painted={...knob,material:'metal'};
  dress(painted,plan.items[1]);
  assert.equal(painted.material,'metal');
});

test('pavement is deterministic, seeded separately, opaque and quantized in PS1 mode',()=>{
  const a=paving(64,64,5,true);
  assert.deepEqual(a,paving(64,64,5,true));
  assert.notDeepEqual(a,paving(64,64,6,true));
  assert.notDeepEqual(a,paving(64,64,5,false));
  for(let i=0;i<a.length;i+=4){
    assert.equal(a[i+3],255);
    assert.equal(a[i]%8,0);
  }
});

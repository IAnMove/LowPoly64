import test from 'node:test';
import assert from 'node:assert/strict';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { isolate } from '../src/modules/retro/isolate.js';
import { primitiveSize } from '../src/modules/retro/solid-fields.js';
import { landform } from '../src/modules/retro/landforms.js';

const testPlan={ground:'paving',world:{palette:'moon'},camera:[0,1.3,2,0,1,1],
  items:[{kind:'cylinder',x:-2,z:1,y:0,radius:.1,height:1.04,repeat:5,step:[1,0]},
    {kind:'box',x:0,z:1,y:1.0625,size:[4.5,.125,.25]}]};

test('a centered post with a missing half reaches its unambiguous upper support once',()=>{
  const plan=validateToolArguments('compose_set',structuredClone(testPlan));
  const result=resolveSet(plan),[post,rail]=result.plan.items;
  assert.equal(post.y,.5);assert.equal(post.height,1);
  assert.deepEqual(rail,plan.items[1]);
  assert.deepEqual(result.plan.camera,testPlan.camera);
  assert.equal(result.adjustments.fits.length,1);
  assert.deepEqual(result.adjustments.fits[0],{kind:'upright',item:0,support:1,gap:.48,count:5});
  assert.deepEqual(resolveSet(result.plan).plan,result.plan);
  assert.deepEqual(isolate(plan,'items-0').args.items[0].y,post.y);
  assert.deepEqual(testPlan,plan);
  validateToolArguments('compose_set',result.plan);
});

test('lifting requires a ground plane, a single cap and contact across a whole row',()=>{
  const unchanged=p=>assert.deepEqual(resolveSet(p).plan,p);
  for(const key of [{world:undefined},{ground:'none'},{ground:'water'},{snap:false},{slide:{part:'x',by:[1,0,0]}}])
    unchanged({...testPlan,...key});
  const [bar,cap]=testPlan.items;
  for(const change of [{fit:false},{pitch:2},{label:'pivot'},{step:[1,.03]},{step:[1,.1,0]},
    {y:.31},{height:.78},{z:2},{step:[1.55,0]}])unchanged({...testPlan,items:[{...bar,...change},cap]});
  unchanged({...testPlan,items:[bar,cap,{...cap}]});
  unchanged({...testPlan,items:[bar,{...cap,fit:false}]});
  unchanged({...testPlan,items:[bar]});
});

test('a point light on a pole uses surface contact in scaled world units',()=>{
  const input={world:{weather:'stars'},items:[
    {kind:'cylinder',x:1,y:0,z:2,size:[.2,1.3,.2],scale:2},
    {kind:'sphere',x:1,y:2.86,z:2,radius:.16,glow:1.52}]};
  const {plan}=resolveSet(input);
  const post=plan.items[0];
  assert.ok(Math.abs(post.y*2-2.7)<1e-8);
  assert.ok(Math.abs(post.size[1]*2-2.7)<1e-8);
  assert.equal(input.items[0].size[1],1.3);
  assert.deepEqual(plan.items[1],input.items[1]);
});

test('round shorthand respects base and center origins and rejects irrelevant or conflicting dimensions',()=>{
  const col={kind:'column',x:-1,z:.1,height:4.7,radius:.41};
  const valid=item=>validateToolArguments('compose_set',{items:[item]});
  for(const kind of ['cylinder','column']){
    const row=valid({...col,kind}).items[0];
    assert.deepEqual(primitiveSize(row),[.82,4.7,.82]);
    for(const patch of [{size:[1,1,1]},{height:0},{height:120}])
      assert.throws(()=>valid({...row,...patch}),{code:'VALIDATION_ERROR'});
  }
  for(const kind of ['box','beam','rock','sphere'])assert.throws(()=>valid({...col,kind}));
  assert.deepEqual(primitiveSize({kind:'column'}),[.64,3,.64]);
  let geometry;
  landform({map:{era:'ps2'},custom:(title,pos,data)=>{geometry=data;}},col);
  const ys=geometry.vertices.map(v=>v[1]);
  assert.equal(Math.max(...ys),col.height);
  assert.equal(Math.min(...ys),0);
});

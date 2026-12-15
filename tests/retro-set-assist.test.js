import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { resolveSet } from '../src/modules/retro/layout.js';
import { reviewSetView } from '../src/modules/retro/watch-review.js';
import { makeProp } from '../src/modules/retro/props.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { applySetChanges, callSet } from '../server/agent/set-drafts.js';
import { flashVariantConfig, FLASH_MODEL } from '../server/agent/opencode-flash.js';

const accept=plan=>validateToolArguments('compose_set',plan);
const palette=Object.assign(()=>null,{era:'ps1'});
const bounds=row=>{
  const [spec]=accept({items:[{x:0,z:0,...row}]}).items;
  const obj=makeProp(palette,spec,()=>.5,false);
  const box=new Box3().setFromObject(obj,true);
  return {obj,min:box.min.toArray(),max:box.max.toArray(),size:box.getSize(new Vector3()).toArray()};
};
const close=(a,b)=>a.forEach((value,i)=>assert.ok(Math.abs(value-b[i])<.00001,a+' differs from '+b));

test('a cone, a frustum and a shaft obey their declared dimensions and pivots',()=>{
  const cone=bounds({kind:'cone',height:.6,radius:.35});
  close(cone.size,[.7,.6,.7]);
  close(cone.min,[-.35,0,-.35]);
  assert.equal(cone.obj.children[0].children[0].geometry.parameters.radiusTop,0);
  const frustum=bounds({kind:'cone',size:[2,3,1],y:4,taper:.43});
  close(frustum.min,[-1,2.5,-.5]);
  close(frustum.max,[1,5.5,.5]);
  assert.equal(frustum.obj.children[0].children[0].geometry.parameters.radiusTop,.43);
  const upright=bounds({kind:'pole',height:5.2,radius:.09,y:2});
  close(upright.min,[-.09,2,-.09]);
  close(upright.max,[.09,7.2,.09]);
  const rotated=bounds({kind:'pole',height:2,radius:.1,roll:90,y:2});
  close(rotated.min,[-2,1.9,-.1]);
  close(rotated.max,[0,2.1,.1]);
  assert.ok(bounds({kind:'pole'}).obj.children.length>1);
  for(const row of [{kind:'cone',taper:2},{kind:'pole',radius:-1},{kind:'box',taper:.5},
    {kind:'cone',turns:1},{kind:'cone',size:[1,1,1],height:2}])
    assert.throws(()=>accept({items:[{x:0,z:0,...row}]}),{code:'VALIDATION_ERROR'});
});

test('one response covers incompatible fields, material names and missing watch labels without mutating the draft',async()=>{
  const scene={ground:'none',camera:[0,1.5,4,0,1.3,0],watch:['missing'],items:[
    {kind:'box',label:'cabinet',x:0,z:0,y:1.2,size:[1.4,1.4,.8],height:1.4,radius:.1,
      finish:{pattern:'paving',ink:'#654',tiles:3}},
    {kind:'sign',x:2,z:0,finish:{pattern:'bricks'},cut:'fork'},
  ]};
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  const saved=structuredClone(scene);
  const {error}=await callSet(route,scene);
  assert.equal(error.code,'VALIDATION_ERROR');
  assert.equal(calls.length,0);
  const watch=error.details.find(d=>d.keyword==='watch');
  assert.ok(watch.allowed.includes('cabinet'));
  const changes=Object.assign({},...error.details.map(e=>e.changes));
  assert.deepEqual(changes,{'/items/0/height':null,'/items/0/radius':null,'/items/0/material':'paving',
    '/items/0/finish/pattern':null,'/items/1/finish/pattern':'brick','/items/1/cut':null});
  changes['/watch']=['cabinet'];
  const second=await callSet(route,{fix:{draft:error.draft,changes}});
  assert.equal(second.ok,true);
  assert.deepEqual(calls,[applySetChanges(scene,changes)]);
  assert.deepEqual(calls[0].items[0].finish,{ink:'#654',tiles:3});
  assert.deepEqual(scene,saved);
});

test('watch corrections are bounded and only valid references reach the editor',async()=>{
  const input={watch:['nothing'],items:[{kind:'box',x:0,z:0,label:'unit'}]};
  const route=async()=>{throw Error('Do not dispatch');};
  const first=await callSet(route,input);
  const edit=value=>callSet(route,{fix:{draft:first.error.draft,changes:{'/watch':value}}});
  for(const value of [[],['a','b','c','d'],[42],[{}],['<tag>'],['a'.repeat(246)],['']])
    await assert.rejects(edit(value),{code:'INVALID_CORRECTION'});
  const wrong=await edit(['unit','unit']);
  assert.equal(wrong.error.code,'VALIDATION_ERROR');
  for(const malformed of [{items:null,watch:['broken']},{items:[null]},{items:[{kind:'box',x:0,z:0}],watch:[{}]}])
    assert.equal((await callSet(route,malformed)).error.code,'VALIDATION_ERROR');
});

test('the optional fast variant affects only the existing provider and Flash model',()=>{
  const [provider,id]=FLASH_MODEL.split('/');
  assert.deepEqual(flashVariantConfig('low'),{});
  assert.deepEqual(flashVariantConfig('quick'),{
    provider:{[provider]:{models:{[id]:{variants:{quick:{reasoningEffort:'none',thinking:{type:'disabled'}}}}}}},
  });
});

test('a completely hidden subject cannot be fixed by improving the secondary actor',async()=>{
  const input={snap:false,camera:[0,1.3,7,0,1.3,0],watch:['gem','@0'],items:[
    {kind:'box',x:0,y:1.3,z:0,size:[2.2,2.4,2.1]},
    {kind:'sphere',label:'gem',x:0,y:1.3,z:0,radius:.4}],actors:[{x:1.5,z:0}]};
  const report=reviewSetView(input);
  assert.equal(report.current.subjects[0].visible,0);
  assert.equal(report.proposal,undefined);
  assert.equal(report.changes,undefined);
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  const first=await callSet(route,input);
  assert.equal(calls.length,0);
  assert.equal(first.error.code,'VIEW_CHECK');
  assert.match(first.error.message,/\/items\/1 behind \/items\/0/);
  const fix={draft:first.error.draft,changes:{'/items/0/x':-3}};
  assert.equal((await callSet(route,{fix})).ok,true);
  assert.equal(calls.length,1);
  assert.equal(reviewSetView(calls[0],{search:false}).current.subjects[0].visible,100);
});

test('small buildings include their roof inside the given height and lamps respect the base',()=>{
  const size=[3.2,5.5,3],trim='#865445';
  for(const roofShape of [undefined,'gable','spire','hip','dome']){
    const box=bounds({kind:'apartment',size,y:1,trim,...(roofShape&&{roofShape})});
    close(box.min,[-1.6,1,-1.5]);
    close(box.size,size);
  }
  const block=bounds({kind:'apartment'});
  assert.ok(block.size[0]>14&&block.size[1]>24);
  const lantern=bounds({kind:'lamp',y:.8,height:2.6});
  close([lantern.min[1],lantern.max[1]],[.8,3.4]);
  close(bounds({kind:'lamp',size:[.6,3,.4]}).size,[.6,3,.4]);
  const indoors=accept({camera:[0,1.3,1,0,1.2,-2],ground:'tile',
    actors:[{x:0,z:0}],items:[{kind:'table',x:0,z:0},{kind:'apartment',x:4,z:0,size}]});
  assert.equal(resolveSet(indoors).plan.items[1].kind,'apartment');
});

test('one duplicated group origin is removed exactly once, with beam ends in the same frame',()=>{
  const input=accept({world:{art:'cel'},items:[
    {def:'bell',kind:'sphere',x:3,y:7,z:-3,radius:.4},
    {def:'bell',kind:'beam',x:3,y:7.3,z:-3,end:[3,8,-3]},
    {kind:'copy',of:'bell',x:3,y:7,z:-3,label:'ring'}],
    slide:{part:'ring',by:[0,.4,0],seconds:3}});
  const original=structuredClone(input);
  const {plan,adjustments}=resolveSet(input);
  assert.deepEqual(input,original);
  assert.deepEqual(adjustments.fits,[{kind:'origin',item:2,count:2}]);
  assert.deepEqual(plan.items[0],{...input.items[0],x:0,y:0,z:0});
  assert.deepEqual(plan.items[1],{...input.items[1],x:0,y:.3,z:0,end:[0,1,0]});
  assert.deepEqual(plan.items[2],input.items[2]);
  assert.deepEqual(plan.slide,input.slide);
  assert.deepEqual(resolveSet(accept(plan)).plan,plan);
  for(const change of [
    p=>p.snap=false,p=>p.items[0].fit=false,p=>p.items[0].fixed=true,
    p=>p.items[1].y=0,p=>p.items[2].yaw=90,p=>p.items[2].mirror=true,
    p=>p.items.push({...p.items[2],x:6,label:'other'}),
    p=>p.items.push({kind:'box',x:0,z:3,fill:{of:'bell',rows:2}}),
    p=>p.actors=[{x:1,z:0,attach:[{of:'bell',slot:'hand'}]}],
  ]){
    const sample=structuredClone(input);
    change(sample);
    assert.deepEqual(resolveSet(sample).plan.items,sample.items);
  }
});

test('a standing actor can step in from just beyond one elevated shelf, never from a bound or ambiguous stance',()=>{
  const input=accept({world:{art:'cel'},actors:[{x:2.25,y:2,z:0,pose:'stand'}],
    items:[{kind:'crag',x:0,y:2,z:0,size:[4,1,4]}]});
  const {plan,adjustments}=resolveSet(input);
  assert.equal(adjustments.fits[0].kind,'ledge');
  assert.ok(Math.hypot(plan.actors[0].x,plan.actors[0].z)<1.44);
  assert.equal(plan.actors[0].y,2);
  assert.equal(input.actors[0].x,2.25);
  assert.deepEqual(resolveSet(accept(plan)).plan,plan);
  for(const change of [
    p=>p.snap=false,p=>p.items[0].fit=false,p=>p.actors[0].y=2.3,p=>p.actors[0].x=4.8,
    p=>p.actors[0].x=1.96,p=>p.actors[0].targets={leftHand:[1,3,1]},
    p=>p.items.push({...p.items[0],x:5}),p=>p.actors[0].pose='walk',
  ]){
    const sample=structuredClone(input);
    change(sample);
    assert.deepEqual(resolveSet(sample).plan.actors,sample.actors);
  }
});

test('a full item list returned inside a correction preserves a newly built subject and other small edits',async()=>{
  const base={kind:'column',x:-2,z:0,height:4,size:[.2,4,.2]};
  const body={kind:'sphere',def:'float',label:'core',x:0,z:0,y:0,radius:.4};
  const copy={kind:'copy',of:'float',label:'orb',x:0,z:0,y:1.6};
  const input={hero:'orb',watch:['orb'],items:[base],actors:[{x:2,z:0,outfit:'overall'}]};
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  const first=await callSet(route,input);
  assert.ok(first.error.details.some(d=>d.keyword==='hero'));
  const items=[{...base},body,copy];
  const changes={'/actors/0/outfit':'coverall','/items/0/height':null,'/items':items};
  const next=applySetChanges(input,changes);
  assert.equal(items[0].height,4);
  assert.deepEqual(next,applySetChanges(input,Object.fromEntries(Object.entries(changes).reverse())));
  assert.equal(input.items.length,1);
  assert.equal(next.items[0].height,undefined);
  assert.equal(next.items[2].label,'orb');
  assert.equal((await callSet(route,{fix:{draft:first.error.draft,changes}})).ok,true);
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0],accept(next));
  for(const bad of [
    {'/items':[]},{'/items':Array(81).fill(copy)},{'/items':[null]},
    {'/items':[copy],'/items/0/height':null},{'/items':items,'/items/-':copy},
    {'/items':items,'/items/0':copy},{'/items':[copy],'/actors/0':'items'},
    {'/items':[{...copy,finish:JSON.parse('{"__proto__":{}}')}]},
  ])assert.throws(()=>applySetChanges(input,bad),{code:'INVALID_CORRECTION'});
  assert.throws(()=>applySetChanges({...input,hero:0},{'/items':[copy]}),{code:'INVALID_CORRECTION'});
  const replacement=await callSet(route,{...input,hero:null});
  const invalid={'/items':[{...copy,kind:'not-a-shape'}]};
  assert.equal((await callSet(route,{fix:{draft:replacement.error.draft,changes:invalid}})).error.code,'VALIDATION_ERROR');
  assert.equal(calls.length,1);
});

test('a duplicate primitive with of gets an explicit copy suggestion, no automatic insertion',async()=>{
  const part={kind:'lathe',x:.15,y:1.3,z:.2,profile:[[.1,0],[.03,.12]],label:'rim'};
  const data={world:{art:'cel'},items:[{...part,def:'vase'},{...part,of:'vase'}]};
  const route=async()=>({ok:true});
  const first=await callSet(route,data);
  const hint=first.error.details.find(d=>d.keyword==='placement');
  assert.deepEqual(hint.changes,{'/items/1':{kind:'copy',of:'vase',label:'rim',x:0,y:0,z:0}});
  assert.equal((await callSet(route,{fix:{draft:first.error.draft,changes:hint.changes}})).ok,true);
  const different={...data,items:[data.items[0],{...data.items[1],x:3}]};
  const review=await callSet(route,different);
  assert.equal(review.error.details.find(d=>d.keyword==='placement').changes,undefined);
});

test('Flash can bind both sides of a gesture and append a missing subject in one small correction',async()=>{
  const input={actors:[{x:0,z:0,outfit:'overall',targets:{rightHand:'missing'}},
    {x:1.4,z:0,targets:{leftHand:'missing'}}],items:[{kind:'bench',x:0,z:-2}]};
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  const first=await callSet(route,input);
  const rename=first.error.details.find(d=>d.path==='/actors/0/outfit');
  assert.deepEqual(rename.changes,{'/actors/0/outfit':'overalls'});
  const both={...rename.changes,'/actors/0/targets':{rightHand:'disk'},'/actors/1/targets':{leftHand:'disk',rightHand:[1.6,1.3,.4]},
    '/items/-':[{kind:'sphere',label:'disk',x:.7,y:1.5,z:.15,radius:.05}]};
  for(const targets of [[],{},{head:'disk'},{leftHand:[1,2]},{leftHand:[0,1,181]},{leftHand:[0,null,0]},
    {rightFoot:'<bad>'},{leftFoot:{label:'disk'}},JSON.parse('{"__proto__":"bad"}')]){
    assert.throws(()=>applySetChanges(input,{'/actors/1/targets':targets}),{code:'INVALID_CORRECTION'});
  }
  for(const patch of [{...both,'/actors/0/targets/rightHand':[1,1,1]},
    {'/actors/5/targets':{leftHand:'disk'}},{'/actors/1/targets/leftHand':[1,1,999]}])
    assert.throws(()=>applySetChanges(input,patch),{code:'INVALID_CORRECTION'});
  assert.equal((await callSet(route,{fix:{draft:first.error.draft,changes:both}})).ok,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].actors[0].targets.rightHand,'disk');
  assert.deepEqual(calls[0].actors[1].targets,both['/actors/1/targets']);
  const next=applySetChanges(calls[0],{'/actors/1/targets/leftHand':[1,1.3,.6]});
  assert.deepEqual(next.actors[1].targets,{leftHand:[1,1.3,.6],rightHand:[1.6,1.3,.4]});
  assert.equal(input.actors[0].targets.rightHand,'missing');
});

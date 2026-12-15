import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { isolate } from '../src/modules/retro/isolate.js';
import { actorTargets, beam } from '../src/modules/retro/targets.js';
import { bodyFit } from '../src/modules/retro/body-fit.js';
import { poseFrame } from '../src/modules/retro/limb-ik.js';

const plans=JSON.parse(readFileSync(new URL('../src/data/psx/retro-plans.json',import.meta.url)));
const original=plans['flash-reparto'].plan.args;
const valid=p=>validateToolArguments('compose_set',p);
const fit=p=>resolveSet(valid(p));
const near=(x,y,tolerance=1e-6)=>assert.ok(Math.abs(x-y)<tolerance,x+' ≠ '+y);

test('all saved sets can be fitted, saved and fitted again without drift',()=>{
  let checked=0;
  for(const [name,{plan:{command,args}}] of Object.entries(plans)){
    if(command!=='compose_set')continue;
    checked++;
    const input=structuredClone(args);
    const {plan}=resolveSet(input);
    assert.deepEqual(input,args,name);
    assert.deepEqual(fit(JSON.parse(JSON.stringify(plan))).plan,plan,name);
    const raw={...input,snap:false};
    assert.deepEqual(resolveSet(raw).plan,raw,name);
  }
  assert.ok(checked>=10);
});

test('one accepted unmodified Flash plan closes three contacts and keeps both feet planted',()=>{
  const {plan,adjustments}=fit(original);
  assert.deepEqual(adjustments.fits.map(f=>[f.kind,f.gap]),[['joint',.04426],['pack',.03896],['reach',.04006]]);
  const [before]=original.actors,[after]=plan.actors;
  assert.equal(after.twist,35);
  assert.deepEqual(before.targets,after.targets);
  assert.deepEqual(plan.items.slice(1),original.items.slice(1));
  assert.deepEqual(plan.items[0].profile[0],original.items[0].profile[0]);
  assert.ok(plan.items[0].profile[1][1]>.94-.055/2);
  assert.ok(after.attach[0].offset[1]<0);
  const a=poseFrame(before,bodyFit(before));
  const options={...after,...actorTargets(plan.items,after)};
  const b=poseFrame(options,bodyFit(after));
  for(const side of [-1,1])assert.deepEqual(a.legJoints(side),b.legJoints(side));
  const arm=b.armJoints(-1,[-.228*bodyFit(after).shoulders,1.357,0]);
  near(arm.gap,0);
  const hand=b.upperPoint(arm.elbow.map((v,i)=>v+1.17*(arm.wrist[i]-v)));
  hand.forEach((value,i)=>near(value*after.scale+[after.x,after.y,after.z][i],after.targets.rightHand[i]));
  near(options.grips.rightHand.radius,.022/after.scale);
  assert.deepEqual(isolate(original,'items-0').args.items[0],plan.items[0]);
  assert.equal(isolate(original,'actors-0').args.actors[0].twist,after.twist);
  assert.equal(isolate({...original,snap:false},'actors-0').args.actors[0].twist,undefined);
});

const post={kind:'beam',x:0,z:0,end:[0,.52,0],label:'post',radius:.03};
const cap={kind:'box',x:0,y:.58,z:0,size:[.21,.04,.16]};
test('fitting follows the local axis, never changes a support or a named grip',()=>{
  const {plan}=fit({items:[post,cap]});
  near(plan.items[0].end[1],.5642);
  assert.deepEqual(plan.items[1],cap);
  const rod={kind:'pipe',x:1,y:1,z:0,scale:2,roll:-90,mirror:true,profile:[[0,0,0],[0,.26,0]],radius:.015};
  const disc={...cap,kind:'cylinder',x:.42,y:1,roll:90};
  const result=fit({items:[rod,disc]});
  near(result.plan.items[0].profile[1][1],.2821);
  near(result.adjustments.fits[0].gap,.04);
  const inverted={...post,x:.52,y:1,end:[1.04,1,0],mirror:true};
  const bar=fit({items:[inverted,{...disc,x:.58}]}).plan.items[0];
  const {start,delta}=beam(bar);
  near(start.x,.5642);
  near(start.add(delta).x,0);
  const named=fit({items:[post,cap],actors:[{x:0,z:-1,targets:{rightHand:'post'}}]});
  assert.deepEqual(named.plan.items,[post,cap]);
  const parts=[{...post,def:'bench'},{...cap,def:'bench'},{kind:'copy',x:7,z:3,of:'bench',yaw:45}];
  const copy=fit({items:parts}).plan.items;
  near(copy[0].end[1],.5642);
  assert.deepEqual(copy[2],parts[2]);
});

test('ambiguous, curved, off-centre, repeated and intentional joints stay untouched',()=>{
  for(const items of [
    [post,cap,{...cap,y:.59}],[post,{...cap,x:.061}],[post,{...cap,y:.8}],
    [{...post,fit:false},cap],[post,{...cap,fit:false}],[post,{...cap,group:'other'}],
    [{...post,repeat:2,step:[1,0]},cap],[post,{...cap,repeat:2,step:[.4,0]}],
    [{kind:'pipe',x:0,z:0,profile:[[.1,0,0],[0,.26,0],[0,.52,0]]},cap],
  ]){
    assert.deepEqual(fit({items}).plan.items,items);
  }
});

test('carried bundles have independent offsets, bounded depth and no edits to shared definitions',()=>{
  const items=[
    {kind:'box',def:'card',x:0,y:0,z:0,size:[.14,.11,.015]},
    {kind:'copy',def:'mail',of:'card',x:0,z:-.015,step:[0,.03],repeat:2,yaw:7,roll:4},
  ];
  const pin={of:'mail',slot:'pack',offset:[0,.097,0],pitch:7};
  const actor={x:1,y:0,z:3,lean:20,yaw:-90,scale:.7,attach:[pin]};
  const actors=[actor,{...actor,x:2,scale:1.2},{...actor,x:3,attach:[{...pin,fit:false}]}];
  const {plan,adjustments}=fit({items,actors});
  assert.equal(adjustments.fits.length,2);
  assert.deepEqual(plan.items,items);
  assert.deepEqual(plan.actors[0].attach,plan.actors[1].attach);
  assert.ok(plan.actors[0].attach[0].offset[1]<.05);
  near(adjustments.fits[0].gap/.7,adjustments.fits[1].gap/1.2,.00002);
  assert.deepEqual(plan.actors[2],actors[2]);
  for(const offset of [[0,.5,0],[0,-.2,0],[1,.1,0]]){
    const args={items,actors:[{...actor,attach:[{...pin,offset}]}]};
    assert.deepEqual(fit(args).plan,args);
  }
});

test('reach assistance requires a real grip, respects a zero pose and leaves long misses for review',()=>{
  const base={x:0,z:0,targets:{rightHand:[-.228,1.357,.7]}};
  const pipe={kind:'pipe',x:0,z:.7,y:1.357,radius:.02,profile:[[-.4,0,0],[.4,0,0]]};
  const args={items:[pipe],actors:[base]};
  const {plan,adjustments}=fit(args);
  assert.equal(fit({...args,items:[{...pipe,fit:false}]}).adjustments.fits,undefined);
  assert.equal(adjustments.fits[0].kind,'reach');
  assert.ok(plan.actors[0].lean>0&&plan.actors[0].lean<=16);
  assert.equal(plan.actors[0].twist,undefined);
  for(const change of [{lean:0},{twist:0},{pose:'sit'},{repeat:2,step:[1,0]}]){
    const actor={...base,...change};
    assert.deepEqual(fit({...args,actors:[actor]}).plan.actors,[actor]);
  }
  for(const [x,z] of [[-.402,.7],[-.228,.84],[-.228,-.7]]){
    const actor={...base,targets:{rightHand:[x,1.357,z]}};
    const items=[{...pipe,z}];
    assert.deepEqual(fit({items,actors:[actor]}).plan.actors,[actor]);
  }
  const moving=plans['flash-cabina'].plan.args;
  const resolved=fit(moving);
  assert.deepEqual(resolved.plan.actors,moving.actors);
  assert.equal(resolved.adjustments.fits,undefined);
  assert.throws(()=>valid({...args,actors:[{...base,twist:56}]}),{code:'VALIDATION_ERROR'});
});

test('only an unambiguous worktop with room for all fingers opens a resting palm',()=>{
  const table={kind:'table',x:3,z:-2,scale:1.2,yaw:35};
  const actor={x:3,z:-2.3,scale:.8,lean:16,twist:32,targets:{leftHand:[3,.952,-2]}};
  const contact=actorTargets([table],actor);
  const rest=contact.rests.leftHand;
  near(rest.depth,.05);
  const vertical=poseFrame(actor,bodyFit(actor)).upperPoint;
  const p=vertical([0,0,0]),v=vertical(rest.up);
  v.forEach((value,i)=>near(value-p[i],i===1?1:0));
  for(const items of [[table,table],[{...table,fit:false}],[{...table,x:6}],[{...table,y:.15}],
    [{...table,size:[.22,.76,.16]}],[{...table,kind:'box',roll:30}]]){
    assert.equal(actorTargets(items,actor).rests,undefined);
  }
  const {items,actors}=plans['flash-cabina'].plan.args;
  const {goals,grips,rests}=actorTargets(items,actors[0]);
  assert.ok(grips.rightHand.normal);
  near(rests.leftHand.depth,.052/1.02);
  assert.ok(goals.leftHand);
});

test('a table label seats both palms without a single hand coordinate',()=>{
  const desk={kind:'table',label:'mesa',x:0,z:.75};
  const actor={x:0,z:0,targets:{rightHand:'mesa',leftHand:'mesa'}};
  const source={actors:[actor],items:[desk]};
  const {plan,adjustments}=fit(source);
  assert.equal(adjustments.fits.length,1);
  assert.equal(adjustments.fits[0].kind,'reach');
  assert.equal(plan.actors[0].lean,10);
  assert.deepEqual(plan.actors[0].targets,actor.targets);
  assert.deepEqual(fit(plan).plan,plan);
  const a=plan.actors[0];
  const targets=actorTargets(plan.items,a);
  const frame=poseFrame({...a,...targets},bodyFit(a));
  for(const [side,key] of [[-1,'rightHand'],[1,'leftHand']]){
    const [x,y,z]=targets.goals[key];
    near(x,side*.228);
    near(y-targets.rests[key].depth,.76);
    near(z,.75-.954/2+.152);
    near(frame.armJoints(side,[side*.228,1.357,0]).gap,0);
  }
  for(const opt of [{...source,snap:false},{...source,items:[{...desk,fit:false}]},
    {...source,actors:[{...actor,lean:0}]},{...source,items:[{...desk,z:2}]}])
    assert.equal(fit(opt).adjustments.fits,undefined);
});

test('named worktops follow rotated mirrored copies, actor size and furniture scale',()=>{
  for(const yaw of [-170,-90,-38,0,45,91,180])for(const scale of [.6,1,1.3]){
    const r=yaw*Math.PI/180;
    const table={kind:'counter',label:'desk',def:'shop',x:0,y:.125,z:.7,size:[1.75,1,.8]};
    const shop={kind:'copy',label:'shop',of:'shop',x:4,y:.3,z:-2,mirror:true,yaw,scale};
    const actor={x:4,y:.3,z:-2,scale,yaw,targets:{leftHand:'shop/desk',rightHand:'shop/desk'}};
    const rows=[table,shop];
    const {plan}=fit({items:rows,actors:[actor]});
    const {goals,rests}=actorTargets(plan.items,actor);
    for(const [limb,side] of [['leftHand',1],['rightHand',-1]]){
      const [x,y,z]=goals[limb];
      near(x,side*.228);
      near(y-rests[limb].depth,1.125);
      near(z,.452);
      rests[limb].up.forEach((value,i)=>near(value,i===1?1:0,1e-10));
    }
    const direct={...table,x:shop.x+Math.sin(r)*.7*scale,y:shop.y+.125*scale,
      z:shop.z+Math.cos(r)*.7*scale,yaw,scale};
    delete direct.def;
    const via=actorTargets([direct],{...actor,targets:{leftHand:'desk',leftFoot:'desk'}});
    via.goals.leftHand.forEach((v,i)=>near(v,goals.leftHand[i]));
    near(via.goals.leftFoot[1],1.125);
    const narrow={...direct,size:[.2,1,.8]};
    assert.equal(actorTargets([narrow],{...actor,targets:{rightHand:'desk'}}).rests,undefined);
  }
});

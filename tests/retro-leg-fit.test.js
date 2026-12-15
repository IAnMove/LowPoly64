import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { resolveSet } from '../src/modules/retro/layout.js';
import { poseFrame, sole } from '../src/modules/retro/limb-ik.js';
import { bodyFit } from '../src/modules/retro/body-fit.js';
import { actorTargets } from '../src/modules/retro/targets.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const fit=input=>resolveSet(validateToolArguments('compose_set',input));
const v=p=>new Vector3(...p);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' != '+y);
function checkLegs(a,plan,base=0){
  const model=poseFrame({...a,...actorTargets(plan.items,a)},bodyFit(a));
  for(const side of [-1,1]){
    const {hip,knee,foot}=model.legJoints(side);
    near(v(hip).distanceTo(v(knee)),.385);
    near(v(knee).distanceTo(v(foot)),.403);
    const y=(a.y??0)+(foot[1]+model.low-sole.drop-sole.height/2)*(a.scale??1);
    assert.ok(y>=base-1e-6&&y<base+.0051);
  }
  assert.deepEqual(fit(JSON.parse(JSON.stringify(plan))).plan,plan);
}

test('clear a rotating support with the seated legs before touching any hand target',()=>{
  for(const scale of [.7,1,1.3]){
    const a={x:1,z:0,scale,yaw:90,pose:'sit',targets:{rightHand:[1+.44*scale,.9*scale,.2*scale]}};
    const items=[{kind:'cylinder',x:0,y:.25,z:0,size:[.64,.5,.64],def:'part'},
      {kind:'copy',x:1+.64*scale,z:0,scale,of:'part',label:'support',yaw:17}];
    const raw={actors:[a],items,swing:{pivot:'support',degrees:360}};
    const original=structuredClone(raw);
    const {plan,adjustments}=fit(raw);
    assert.equal(adjustments.fits[0].kind,'legs');
    const [seated]=plan.actors;
    assert.deepEqual(seated.targets,a.targets);
    assert.deepEqual(plan.items,raw.items);
    assert.deepEqual(raw,original);
    checkLegs(seated,plan);
    assert.deepEqual(fit({...raw,snap:false}).plan.actors,[a]);
    assert.deepEqual(fit({...raw,items:[{...items[0],fit:false},items[1]]}).plan.actors,[a]);
    for(const override of [{targets:{leftFoot:[.4,0,.7]}},{stance:{tuck:.08}},{pose:'stand'}]){
      const literal={...a,...override};
      assert.deepEqual(fit({...raw,actors:[literal]}).plan.actors,[literal]);
    }
  }
});

test('one supporting slab under both feet leaves a reachable hand link, without drift',()=>{
  const slab={kind:'box',x:1,y:.06,z:1,size:[.96,.12,1.18],yaw:18};
  const fixed={kind:'beam',label:'bar',x:1.42,y:1.22,z:1.14,end:[1.42,1.22,1.32],radius:.024};
  const a={x:1,z:1,yaw:90,targets:{rightHand:'bar'},stance:{width:.33,stride:.13}};
  const input={actors:[a],items:[slab,fixed]};
  const {plan,adjustments}=fit(input);
  assert.equal(adjustments.fits[0].kind,'footing');
  assert.equal(adjustments.fits[0].lift,true);
  const [upright]=plan.actors;
  assert.equal(upright.targets.rightHand,'bar');
  near(upright.y,.1175);
  checkLegs(upright,plan,.12);
  for(const items of [[slab,slab,fixed],[{...slab,roll:30},fixed],[{...slab,fit:false},fixed],
    [{...slab,x:1.44},fixed],[{...slab,y:.4},fixed]]){
    assert.deepEqual(fit({...input,items}).plan.actors,[a]);
  }
  const short={...a,targets:{rightHand:[1.35,.86,1.22]}};
  const lower=fit({...input,actors:[short]});
  assert.equal(lower.adjustments.fits[0].lift,false);
  assert.deepEqual(lower.plan.actors[0].targets.rightHand,short.targets.rightHand);
  checkLegs(lower.plan.actors[0],lower.plan,.12);
});

test('an unreachable open hand reports its actual gap, not the hypothetical closed grip',()=>{
  const pose=poseFrame({goals:{rightHand:[-.23,1.35,.72]}},bodyFit({}));
  const root=[-.23,1.35,0];
  const arm=pose.armJoints(-1,root,null,null,{axis:[1,0,0],radius:.03});
  near(arm.gap,.062);
  const actual=v(arm.elbow).lerp(v(arm.wrist),1.17);
  near(actual.z,.658);
});

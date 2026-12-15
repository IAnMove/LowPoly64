import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyFit, skinColor } from '../src/modules/retro/body-fit.js';
import { solveLimb, poseFrame } from '../src/modules/retro/limb-ik.js';
import { localTargets, actorTargets } from '../src/modules/retro/targets.js';
import { isolate } from '../src/modules/retro/isolate.js';
import { blendFace } from '../src/modules/retro/face-map.js';
import { remixActor } from '../src/modules/retro/wardrobe.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const validate=args=>validateToolArguments('compose_set',args);
const gripAxes=(items,actor)=>actorTargets(items,actor).grips;
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);

test('limbs preserve both lengths under singularities, across the workspace and beyond reach',()=>{
  const root=[0,1.3,0];
  const goals=[root,[0,1.299,0],[.5,1.3,0],[0,.8,0],[0,2,0],[20,0,-1]];
  for(let i=0;i<80;i++)goals.push([Math.cos(i)*.45,.95+i/100,.34*Math.sin(i)]);
  for(const [a,b] of [[.28,.28],[.29,.35],[.4,.33]]){
    for(const goal of goals){
      const solved=solveLimb(root,goal,[0,-1,0],a,b);
      near(dist(root,solved.joint),a);
      near(dist(solved.end,solved.joint),b);
      near(dist(solved.end,goal),solved.gap);
      near(solved.gap,Math.max(0,dist(root,goal)-a-b,Math.abs(a-b)-dist(root,goal)));
      assert.deepEqual(solveLimb(root,goal,[0,-1,0],a,b),solved);
    }
  }
});

test('proportions, stance and torso lean keep the feet on the ground',()=>{
  for(const frame of ['broad','compact','lanky'])for(const legScale of [.6,1,1.3]){
    for(const width of [.19,.33,.8])for(const stride of [-.76,.2,.76]){
      const a={frame,stance:{width,stride},legScale,lean:31};
      const fit=bodyFit(a),rig=poseFrame(a,fit);
      for(const side of [-1,1]){
        const {hip,knee,foot}=rig.legJoints(side);
        near(foot[1]+rig.low,.122);
        near(dist(hip,knee),(.385+fit.length/2)*legScale);
        near(dist(knee,foot),(.403+fit.length/2)*legScale);
        assert.ok(side*foot[0]>0);
      }
    }
  }
});

test('a rotated and scaled actor can grip a named bar, and isolation keeps the pose',()=>{
  const a={x:2,y:.13,z:1,yaw:90,scale:.75,lean:21,targets:{rightHand:'bar',leftHand:[2.3,.91,.8]}};
  const items=[{kind:'beam',x:2.33,y:.93,z:1.13,end:[2.33,.93,1.32],label:'bar'}];
  const plan=validate({items,actors:[a]});
  const goals=localTargets(items,a);
  const local=isolate(plan,'actors-0');
  assert.equal(local.command,'compose_set');
  const solo=validate(local.args).actors[0];
  const again=localTargets([],solo);
  for(const key of Object.keys(goals))near(dist(again[key],goals[key]),0);
  near(dist(goals.rightHand,[-.3,.8/.75,.44]),0);
  const rig=poseFrame({...a,goals},bodyFit(a));
  for(const s of [-1,1]){
    const {elbow,wrist,gap,key}=rig.armJoints(s,[s*.228,1.357,0]);
    const palm=elbow.map((v,i)=>v+(wrist[i]-v)*1.17);
    near(dist(rig.upperPoint(palm),goals[key]),0);
    near(gap,0);
  }
  assert.equal(plan.actors[0].targets.rightHand,'bar');
  for(const bad of [[],[items[0],items[0]],[{...items[0],repeat:2,step:[1,0]}],[{...items[0],def:'hidden'}]]){
    assert.throws(()=>validate({items:bad,actors:[a]}),{code:'VALIDATION_ERROR'});
  }
});

test('a ring target is on the rim, a foot lands on the surface, and literal points are exact',()=>{
  const a={x:0,z:0,targets:{leftHand:'loop',rightFoot:'step',rightHand:[-.3,.95,.18]}};
  const box={kind:'box',label:'step',x:-.15,z:.12,size:[.28,.14,.3]};
  for(const arc of [65,180,360]){
    const ring={kind:'ring',label:'loop',x:.42,y:1.4,z:.3,radius:.12,arc,yaw:54,pitch:27,roll:-52,mirror:true,scale:1.3};
    const targets=localTargets([ring,box],a);
    near(dist(targets.leftHand,[.42,1.4,.3]),.12*1.3);
    near(dist(targets.rightFoot,[-.15,.14,.12]),0);
    assert.deepEqual(targets.rightHand,a.targets.rightHand);
    const rig=poseFrame({...a,goals:targets},bodyFit(a));
    const {foot}=rig.legJoints(-1);
    near(foot[1]+rig.low,.119+.14);
  }
});

test('grips follow a bar within reach and ignore its infinite extension and heavy supports',()=>{
  const actor={x:.4,z:.1,scale:.8,lean:12,yaw:90,targets:{rightHand:[.6,.9,.42]}};
  const bar={kind:'beam',x:.6,y:.9,z:.12,end:[.6,.9,.64],radius:.026,label:'handle'};
  const grip=gripAxes([bar],actor).rightHand;
  near(grip.radius,.026/.8);
  near(dist(grip.axis,[-1,0,0]),0);
  assert.deepEqual(gripAxes([bar],{...actor,targets:{rightHand:'handle'}}).rightHand,grip);
  for(const extra of [{radius:.12},{x:.85,end:[.85,.9,.64]},{end:[.6,.9,.32]},{def:'hidden'}])
    assert.equal(gripAxes([{...bar,...extra}],actor).rightHand,undefined);
});

test('new choices are bounded, editable, and shared by solo and ensemble plans',()=>{
  const a={face:'young',outfit:'work',headScale:1.35,skinColor:'#a9f',
    ears:'droop',noseShape:'hooked',teeth:'tusks',lean:12,expression:'tired',legScale:.8,armScale:.98};
  assert.equal(skinColor(1,null,a.skinColor),'#aa99ff');
  assert.deepEqual(validateToolArguments('design_actor',a),a);
  const args={actors:[{...a,x:0,z:0,attach:[{slot:'pack',of:'label'}]}],
    items:[{def:'label',kind:'box',x:0,z:0,size:[.08,.003,.16]}]};
  assert.deepEqual(validate(args),args);
  const modified=remixActor(remixActor(args,0,'width',.51),0,'stride',-.3);
  assert.deepEqual(validate(modified).actors[0].stance,{width:.51,stride:-.3});
  assert.equal(args.actors[0].stance,undefined);
  assert.equal(remixActor(modified,0,'skin','warm').actors[0].skinColor,undefined);
  for(const bad of [{skinColor:'url(blue)'},{ears:'unknown'},{lean:-92},{headScale:3},{legScale:.1},
    {stance:{}},{stance:{width:-1}},{targets:{rightHand:[1,2]}},{targets:{foo:[1,2,3]}}])
    assert.throws(()=>validate({actors:[{...a,x:0,z:0,...bad}]}),{code:'VALIDATION_ERROR'});
});

test('a small detail can be one millimeter and radial parts count against the expanded budget',()=>{
  const detail={kind:'box',x:0,z:0,size:[.04,.001,.02]};
  const ring={kind:'ring',x:0,z:0,radius:.34,thickness:.025,spokes:16,material:'metal',finish:{pattern:'rust'}};
  const plan={items:[detail,{...ring,repeat:2,step:[1,0]}]};
  assert.deepEqual(validate(plan),plan);
  for(const row of [{...detail,spokes:2},{...detail,size:[.01,.0001,.02]},
    {...ring,spokes:25},{...ring,spokes:3.5},{...ring,repeat:20,step:[0,1]}])
    assert.throws(()=>validate({items:[row]}),{code:'VALIDATION_ERROR'});
});

test('custom skin preserves neutral highlights, changes pigment, and the tired face changes landmarks',()=>{
  const n=64;
  const bytes=new Uint8ClampedArray(n*n*4);
  for(let i=0;i<n*n;i++)bytes.set([147+Math.floor(i/n),93,63,255],i*4);
  bytes.set([244,244,244,255],0);
  const cells=new Map([[0,bytes]]);
  const custom=mood=>blendFace(cells,0,n,'#709c3d',{},mood,true);
  assert.deepEqual([...custom().slice(0,3)],[244,244,244]);
  assert.ok(custom()[5]>custom()[4]);
  assert.notDeepEqual(custom(),custom('tired'));
  assert.deepEqual(custom('tired'),custom('tired'));
});

test('a nested label resolves in one instance and follows a moved or mirrored parent',()=>{
  const bar={def:'tiller',kind:'beam',label:'grip',x:-.2,y:.08,z:.05,end:[.2,.08,.05],radius:.024};
  const child={def:'vehicle',kind:'copy',of:'tiller',label:'handle',x:.1,y:0,z:.2,scale:.75};
  const bike={kind:'copy',of:'vehicle',label:'blue',x:1,y:.3,z:.2,scale:1.2,yaw:90};
  const other={...bike,label:'red',x:2};
  const items=[bar,child,bike,other];
  const actor={x:0,z:0,targets:{rightHand:'blue/handle/grip',leftHand:'red/handle/grip'}};
  const plan=validate({items,actors:[actor]});
  const result=actorTargets(items,actor);
  near(dist(result.goals.rightHand,[1+.2375*1.2,.3+.06*1.2,.2-.1*1.2]),0);
  near(dist(result.grips.rightHand.axis,[0,0,-1]),0);
  near(result.grips.rightHand.radius,.024*.75*1.2);
  const moved=actorTargets([bar,child,{...bike,x:1.4,mirror:true},other],actor);
  near(dist(moved.grips.rightHand.axis,[0,0,1]),0);
  near(dist(moved.goals.rightHand,[1.4+.2375*1.2,.3+.06*1.2,.2+.1*1.2]),0);
  assert.deepEqual(result.goals.leftHand,moved.goals.leftHand);
  const solo=validate(isolate(plan,'actors-0').args);
  near(dist(solo.actors[0].targets.rightHand,result.goals.rightHand),0);
  for(const rows of [[bar,bike,other],[...items,child],[...items,bar],
     [bar,child,{...bike,repeat:2,step:[1,0]},other],[bar,{...child,repeat:2,step:[1,0]},bike,other]]){
    assert.throws(()=>validate({items:rows,actors:[actor]}),{code:'VALIDATION_ERROR'});
  }
  const exact={...bar,label:'blue/handle/grip'};delete exact.def;
  near(dist(actorTargets([...items,exact],actor).goals.rightHand,[0,.08,.05]),0);
});

test('named pipe, partial ring and closed curved handle align the grip with the surface',()=>{
  const actor={x:0,z:0,targets:{rightHand:'u',leftHand:'rim'}};
  const pipe={kind:'pipe',label:'u',x:-.3,y:1.15,z:.25,radius:.022,profile:[[-.2,0,0],[.22,0,0]]};
  const ring={kind:'ring',label:'rim',x:.26,y:1,z:.27,radius:.15,thickness:.017,arc:154};
  validate({actors:[actor],items:[pipe,ring]});
  const {goals,grips}=actorTargets([pipe,ring],actor);
  near(dist(goals.rightHand,[-.228,1.15,.25]),0);
  near(dist(grips.rightHand.axis,[1,0,0]),0);
  const [x,y,z]=goals.leftHand;
  near(Math.hypot(x-ring.x,y-ring.y,z-ring.z),ring.radius);
  const axis=grips.leftHand.axis;
  near((x-ring.x)*axis[0]+(y-ring.y)*axis[1],0);
  near(grips.leftHand.radius,.017);
  for(const era of ['ps1','ps2']){
    const loop={...pipe,mirror:true,roll:30,pitch:32,yaw:9,scale:1.08,
      profile:[[0,.1,0],[.17,0,.026],[0,-.1,0],[-.17,0,.026],[0,.1,0]]};
    const targets=actorTargets([loop,ring],{...actor,era});
    assert.ok(targets.goals.rightHand.every(Number.isFinite));
    near(Math.hypot(...targets.grips.rightHand.axis),1);
    near(targets.grips.rightHand.radius,loop.radius*loop.scale);
    assert.deepEqual(actorTargets([{...loop,radius:.08},ring],actor).grips.rightHand,undefined);
  }
});

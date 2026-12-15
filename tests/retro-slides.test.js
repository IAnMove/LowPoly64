import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { callSet } from '../server/agent/set-drafts.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { swingPivots } from '../src/modules/retro/assembly.js';
import { actorTargets } from '../src/modules/retro/targets.js';
import { slideCamera, slideTrack, openContainer, contentCamera } from '../src/modules/retro/slide-camera.js';
import { trajectory } from '../src/modules/retro/trajectory.js';
import { swingSession } from '../src/modules/retro/turn-motion.js';
import { orbitProblems } from '../src/modules/retro/orbit-reach.js';
import { serializeNativeGltfGroup, deserializeNativeGltfGroup } from '../src/modules/viewport/native-gltf.js';

const validate=args=>validateToolArguments('compose_set',args);
const near=(a,b)=>assert.ok(new Vector3(...a).distanceTo(new Vector3(...b))<1e-6,
  JSON.stringify(a)+' differs from '+JSON.stringify(b));
const rail={kind:'beam',x:-.26,y:1.19,z:.43,end:[.26,1.19,.43],label:'rail',radius:.019};
const slide={part:'rail',by:[0,.24,0],seconds:3};

test('a slide needs a nonzero world displacement and one uniquely placed item',()=>{
  const plan={items:[rail],slide};
  assert.deepEqual(validate(plan),plan);
  assert.deepEqual(swingPivots(plan.items),[]);
  assert.deepEqual(swingPivots(plan.items,true),['rail']);
  const bad=[
    {slide:{...slide,by:[0,0,0]}},
    {slide:{...slide,by:[.1]}},
    {slide:{...slide,by:[1,0,181]}},
    {slide:{...slide,seconds:.49}},
    {slide:{...slide,part:'absent'}},
    {items:[rail,rail]},
    {items:[{...rail,repeat:2,step:[1,1]}]},
    {swing:{pivot:'rail'}},
    {items:[{...rail,def:'part',fixed:true},{kind:'copy',of:'part',label:'rail',x:0,z:0}]},
  ];
  for(const entry of bad)assert.throws(()=>validate({...plan,...entry}));
});

test('one grip spans two shoulders with room for fingers and a stable side for either endpoint order',()=>{
  for(const row of [rail,{...rail,x:.26,end:[-.26,1.19,.43]},
    {kind:'cylinder',size:[.046,.52,.046],roll:90,x:0,y:1.19,z:.43,label:'rail'}]){
    const actor={x:0,z:0,targets:{rightHand:'rail',leftHand:'rail'}};
    const plan=validate({items:[row],actors:[actor],slide});
    const motion=trajectory(plan);
    assert.deepEqual(motion.limbs(actor),['rightHand','leftHand']);
    for(const [t,h] of [[0,0],[.25,.12],[.5,.24],[.75,.12],[1,0]]){
      const {goals,grips}=actorTargets(plan.items,actor,1,{path:motion.path,pose:motion.poseAt(t)});
      near(goals.leftHand,[.198,1.19+h,.43]);
      near(goals.rightHand,[-.198,1.19+h,.43]);
      assert.ok(grips.leftHand&&grips.rightHand);
    }
    assert.deepEqual(orbitProblems(plan),[]);
    const one=actorTargets(plan.items,{x:0,z:0,targets:{rightHand:'rail'}});
    near(one.goals.rightHand,[0,1.19,.43]);
  }
});

test('a moving ring preserves its rest contact and the world vector through a mirrored, scaled copy',()=>{
  const plan=validate({
    items:[
      {kind:'ring',def:'unit',label:'rim',x:0,y:0,z:0,radius:.4,thickness:.026},
      {kind:'box',def:'unit',label:'frame',x:0,y:0,z:.6,fixed:true},
      {kind:'copy',of:'unit',label:'a',x:0,y:1.2,z:.4,scale:.82,mirror:true,yaw:25},
      {kind:'copy',of:'unit',label:'b',x:2,y:1.2,z:.4}
    ],
    slide:{part:'a',by:[.22,-.11,.05]},
  });
  const actor={x:0,z:0,scale:.9,yaw:18,targets:{rightHand:'a/rim',leftHand:'a/frame',rightFoot:'b/rim',leftFoot:[.1,0,0]}};
  const move=trajectory(plan);
  assert.deepEqual(move.limbs(actor),['rightHand']);
  assert.deepEqual(move.limbs({targets:{leftHand:'a'}}),['leftHand']);
  const at=t=>actorTargets(plan.items,actor,actor.scale,{path:move.path,pose:move.poseAt(t)});
  const a=at(0),b=at(.5),end=at(1);
  assert.deepEqual(a.grips,b.grips);
  assert.deepEqual(a,end);
  for(const k of ['leftHand','rightFoot','leftFoot'])near(a.goals[k],b.goals[k]);
  const delta=new Vector3(...b.goals.rightHand).sub(new Vector3(...a.goals.rightHand))
    .multiplyScalar(actor.scale).applyAxisAngle(new Vector3(0,1,0),actor.yaw*Math.PI/180);
  near(delta.toArray(),plan.slide.by);
});

test('world metres survive nested parent transforms, native save and a second open',async()=>{
  const plan=validate({items:[{...rail,def:'line'},{kind:'copy',of:'line',label:'inside',x:2,z:3}],
    slide:{...slide,part:'inside/rail',by:[-.5,.22,.07]}});
  const session=swingSession(plan);
  const pivot=new Group(),other=new Group(),assembly=new Group(),outer=new Group();
  outer.position.set(1,2,-3);
  outer.scale.set(-1.6,1.6,1.6);
  outer.rotation.set(.16,-.7,.3);
  assembly.position.set(.13,-.6,.01);
  assembly.rotation.set(-.84,.39,.2);
  assembly.add(pivot,other);
  outer.add(assembly);
  pivot.position.set(.25,.5,.75);
  const p=new Vector3(),world=node=>node.getWorldPosition(p).clone();
  const start=world(pivot),fixed=world(other);
  session.capture(pivot);
  const groups=[outer];
  assert.deepEqual(session.bake(groups),{...plan.slide,status:'ready',followers:0});
  let root=groups[0];
  for(let n=0;n<3;n++){
    const clip=root.userData.animationClips[0];
    const [part,support]=root.children[0].children[0].children;
    assert.equal(clip.tracks.length,1);
    assert.equal(clip.tracks[0].name,part.uuid+'.position');
    const mixer=new AnimationMixer(root);
    mixer.clipAction(clip).play();
    for(let i=0;i<=120;i++){
      mixer.setTime(i/120*slide.seconds);
      const delta=world(part).sub(start);
      const expected=(1-Math.cos(i*Math.PI/60))/2;
      assert.ok(delta.distanceTo(new Vector3(...plan.slide.by).multiplyScalar(expected))<.0005);
      near(world(support).toArray(),fixed.toArray());
    }
    mixer.stopAllAction();
    root=await deserializeNativeGltfGroup(JSON.parse(JSON.stringify(serializeNativeGltfGroup(root))));
  }
});

test('one MCP rejection identifies both unreachable participants before insertion, and a scalar patch suffices',async()=>{
  const actors=[-1,1].map(s=>({x:.68*s,z:0,yaw:-90*s,targets:{[s<0?'rightHand':'leftHand']:'knob'}}));
  const plan={items:[{kind:'sphere',x:0,y:1.35,z:.22,size:[.04,.04,.04],label:'knob'}],
    actors,slide:{part:'knob',by:[0,.21,0]}};
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  const {error}=await callSet(route,plan);
  assert.equal(calls.length,0);
  assert.deepEqual(error.details.map(p=>p.keyword),['slideReach','slideReach']);
  assert.ok(error.details.every(p=>p.gap>0&&p.progress>.4&&p.progress<.6));
  const changes=Object.assign({},...error.details.map(e=>e.changes));
  assert.ok(changes['/actors/0/x']&&changes['/actors/1/x']);
  const fixed=await callSet(route,{fix:{draft:error.draft,changes}});
  assert.equal(fixed.ok,true);
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].items,plan.items);
  assert.deepEqual(calls[0].slide,plan.slide);
});

test('the optional shot covers both ends and all participants without moving the live carrier',()=>{
  const rig=new Group(),moving=new Mesh(new BoxGeometry(.1,.24,.31)),root=new Group();
  moving.position.set(.19,1.4,.15);
  rig.add(moving);
  const scene=swingSession({items:[rail],slide:{...slide,by:[1.2,.37,0]}});
  const groups=[rig];
  scene.capture(moving);
  scene.bake(groups);
  const group=groups[0];
  const human=new Mesh(new BoxGeometry(.56,1.78,.44));
  human.position.set(-.6,.89,.45);
  group.add(human);
  root.add(group);
  const camera=new PerspectiveCamera(38,.65,.01,100);
  camera.position.set(1.7,1.2,3.8);
  assert.equal(slideTrack(group).node,moving);
  const before=moving.position.clone();
  const shot=slideCamera(root,group,camera);
  assert.ok(moving.position.equals(before));
  camera.position.fromArray(shot.camera.position);
  camera.lookAt(...shot.camera.target);
  camera.fov=shot.camera.fov;
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  for(const p of [[-.88,0,.67],[-.88,1.78,.67],[1.44,1.89,.305],[.14,1.28,-.005]]){
    const q=new Vector3(...p).project(camera);
    assert.ok(Math.max(Math.abs(q.x),Math.abs(q.y))<.91);
  }
});

test('a sleeve on a through-shaft wraps across the shaft, unlike a separate knob',()=>{
  const ball={kind:'sphere',def:'join',label:'sleeve',x:.3,y:1.26,z:0,radius:.075};
  const link={kind:'copy',of:'join',label:'inst',x:0,z:.28,mirror:true};
  const actor={x:0,z:0,targets:{leftHand:'inst/sleeve'}};
  const bar={kind:'beam',def:'join',x:.3,y:1.04,z:0,end:[.3,1.56,0],radius:.026};
  const pipe={kind:'cylinder',def:'join',x:.3,y:1.25,z:0,size:[.09,.38,.09]};
  const ring={kind:'ring',def:'join',x:0,y:1.26,z:0,radius:.3,thickness:.06};
  const grasp=(support,options={})=>actorTargets([ball,link,support],{...actor,...options}).grips.leftHand;
  for(const support of [bar,pipe,ring]){
    near(grasp(support).axis,[0,1,0]);
    assert.equal(grasp(support).radius,.075);
    assert.ok(grasp(support,{snap:false}).normal);
    assert.ok(grasp({...support,fixed:true}).normal);
    assert.ok(grasp({...support,fit:false}).normal);
    assert.ok(grasp({...support,x:support.x+.04}).normal);
  }
  assert.ok(grasp({...bar,end:[.3,1.26,0]}).normal);
  assert.ok(grasp({...ring,arc:90}).normal);
  assert.ok(actorTargets([ball,link,bar,pipe],actor).grips.leftHand.normal);
  const plan=validate({items:[ball,link,ring],actors:[actor],slide:{part:'inst',by:[-.2,.09,.07]}});
  const m=trajectory(plan);
  const at=t=>actorTargets(plan.items,actor,1,{path:m.path,pose:m.poseAt(t)});
  near(at(.5).goals.leftHand,[-.5,1.35,.35]);
  assert.deepEqual(at(.5).grips,at(0).grips);
});

test('a reachable sliding grip can still go through the torso. MCP suggests a verified step back and preserves the authored plan',async()=>{
  for(const yaw of [0,-90,90]){
    const s=Math.sin(yaw*Math.PI/180),c=Math.cos(yaw*Math.PI/180);
    const plan={items:[{kind:'sphere',label:'grip',size:[.062,.062,.062],x:.27*s,y:1.32,z:.27*c}],
      slide:{part:'grip',by:[-.29*s,0,-.29*c]},
      actors:[{x:0,z:0,yaw,targets:{leftHand:'grip'}}]};
    const before=structuredClone(plan);
    const calls=[];
    const route=async(name,args)=>{calls.push(args);return {ok:true};};
    const {error}=await callSet(route,plan);
    assert.deepEqual(plan,before);
    assert.equal(calls.length,0);
    const [diagnosis]=error.details;
    assert.equal(diagnosis.keyword,'slideClearance');
    assert.match(diagnosis.message,/torso/);
    assert.ok(diagnosis.progress>.34&&diagnosis.progress<.66);
    assert.ok(diagnosis.changes[yaw?'/actors/0/x':'/actors/0/z']);
    assert.equal((await callSet(route,{fix:{draft:error.draft,changes:diagnosis.changes}})).ok,true);
    assert.equal(calls.length,1);
    assert.deepEqual(calls[0].slide,plan.slide);
    assert.deepEqual(calls[0].items,plan.items);
    assert.deepEqual(orbitProblems(calls[0]),[]);
    assert.deepEqual(orbitProblems({...plan,snap:false}),[]);
  }
});

test('grips that travel beside or above the body are clear and planted feet block step suggestions',()=>{
  const actor={x:0,z:0,targets:{rightHand:'test'}};
  const item={kind:'beam',x:0,y:1.35,z:.29,end:[0,1.35,.31],radius:.014,label:'test'};
  const plan={actors:[actor],items:[item],slide:{part:'test',by:[0,0,-.32]}};
  assert.deepEqual(orbitProblems({...plan,items:[{...item,x:-.35,end:[-.35,1.35,.31]}]}),[]);
  assert.deepEqual(orbitProblems({...plan,items:[{...item,y:1.64,end:[0,1.64,.31]}]}),[]);
  const planted={...actor,targets:{...actor.targets,leftFoot:[.12,0,.03]}};
  const [issue]=orbitProblems({...plan,items:[{...item,z:.21,end:[0,1.35,.39]}],actors:[planted]});
  assert.equal(issue.keyword,'slideClearance');
  assert.equal(issue.changes,undefined);
});

test('a cylindrical sleeve fits the actual shaft even when it projects past the sleeve, without matching itself',()=>{
  const sleeve={kind:'cylinder',label:'sleeve',x:.51,y:1.28,z:.31,size:[.11,.22,.11]};
  const rim={kind:'ring',x:0,y:1.28,z:.31,radius:.51,thickness:.06};
  const actor={x:.94,z:.33,yaw:-90,era:'ps1',targets:{rightHand:'sleeve'}};
  const grasp=(support,barrel=sleeve)=>actorTargets([barrel,...support],actor).grips.rightHand;
  assert.equal(grasp([]),undefined);
  assert.equal(grasp([rim],{...sleeve,roll:30}),undefined);
  assert.equal(grasp([{...rim,x:.036}]),undefined);
  assert.equal(grasp([{...rim,fit:false}]),undefined);
  const grip=grasp([rim]);
  near(grip.axis,[0,1,0]);
  assert.equal(grip.sleeve.outer,.055);
  assert.ok(grip.radius>=.06&&grip.radius<.08);
  assert.equal(grip.sleeve.inner,.06);
  const straight={kind:'beam',x:.51,y:.85,z:.31,end:[.51,1.81,.31],radius:.024};
  assert.equal(grasp([straight]).radius,.055);
  assert.equal(grasp([straight,rim]),undefined);
});

test('contents shot follows the open side of a nested moving container in portrait and landscape',()=>{
  const rig=new Group(),node=new Group(),root=new Group();
  const tray=new Mesh(new BoxGeometry(.65,.34,.43));
  tray.rotation.y=.62;
  tray.position.set(-.3,.24,.1);
  node.add(tray);
  rig.add(node);
  const move=swingSession({items:[rail],slide});
  const groups=[rig];
  move.capture(node);
  move.bake(groups);
  const group=groups[0];
  root.add(group);
  assert.equal(openContainer(group),undefined);
  tray.userData.retroOpenFill=true;
  assert.equal(openContainer(group),tray);
  for(const aspect of [.52,1.9]){
    const camera=new PerspectiveCamera(38,aspect,.01,100);
    const bounds=contentCamera(root,group,camera);
    assert.ok(bounds.position[1]>bounds.target[1]+.5);
    camera.position.fromArray(bounds.position);camera.lookAt(...bounds.target);
    camera.fov=bounds.fov;
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    for(const x of [-.325,.325])for(const y of [-.17,.17])for(const z of [-.215,.215]){
      for(const lift of [0,.24]){
        const v=tray.localToWorld(new Vector3(x,y,z));
        v.y+=lift;
        v.project(camera);
        assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y))<.94);
      }
    }
  }
  assert.equal(node.position.length(),0);
});

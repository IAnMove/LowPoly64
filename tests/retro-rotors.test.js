import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { pivotCamera, pivotTrack } from '../src/modules/retro/pivot-camera.js';
import { trajectory } from '../src/modules/retro/trajectory.js';
import { swingSession } from '../src/modules/retro/turn-motion.js';
import { actorTargets } from '../src/modules/retro/targets.js';
import { radiusAt } from '../src/modules/retro/round-contact.js';
import { targetPath, swingPivots } from '../src/modules/retro/assembly.js';
import { innerBand } from '../src/modules/retro/vessel-finish.js';
import { callSet } from '../server/agent/set-drafts.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { rotationSummary } from '../scripts/flash-evidence.mjs';

const validate=args=>validateToolArguments('compose_set',args);
const ring={kind:'ring',label:'wheel',x:0,z:0,pitch:90};
const profile=[[0,0],[.1,0],[.18,.1],[.18,.25],[.1,.35]];
const shaped={kind:'lathe',label:'hull',x:0,y:.8,z:.5,profile,wall:.008,material:'ceramic'};

test('a named solid can be turned directly, in either direction, without reversing at the loop',()=>{
  assert.deepEqual(swingPivots([ring,shaped]),['wheel','hull']);
  for(const degrees of [360,-360,150]){
    const plan=validate({items:[ring],swing:{degrees,pivot:'wheel',axis:'yaw',seconds:2}});
    const session=swingSession(plan);
    const rotor=new Group(),other=new Group(),groups=[rotor,other];
    session.capture(rotor);
    const result=session.bake(groups);
    assert.equal(result.status,'ready');
    assert.equal(groups[1],other);
    const track=groups[0].userData.animationClips[0].tracks[0];
    const keys=Array.from(track.times,(_,i)=>Array.from(track.values.slice(i*4,i*4+4)));
    assert.deepEqual(keys[0].map(Math.abs),[0,0,0,1]);
    const stats=rotationSummary(keys);
    assert.equal(stats.fullTurn,Math.abs(degrees)===360);
    if(stats.fullTurn){
      assert.equal(stats.axis[1],Math.sign(degrees));
      assert.ok(stats.reverseDeg<1e-4);
      assert.ok(Math.abs(stats.netDeg-360)<.001);
    }else{
      assert.ok(stats.netDeg<.001);
      assert.ok(Math.abs(stats.travelDeg-600)<.001);
    }
    assert.ok(stats.closureDeg<.001);
  }
  for(const degrees of [0,270,359,-20,361])assert.throws(()=>validate({items:[ring],swing:{pivot:'wheel',degrees}}));
});

test('one label places opposed hands, invariant to the angle of a spinning surface',()=>{
  const item={...shaped,x:0,y:.01,z:0,def:'moving'};
  const root={kind:'copy',label:'rotor',of:'moving',x:0,y:.7,z:.64};
  for(const scale of [.68,1,1.3]){
    const subject={x:0,z:0,pose:'sit',frame:'regular',scale,targets:{rightHand:'rotor/hull',leftHand:'rotor/hull'}};
    const copy={...root,scale,z:root.z*scale,y:root.y*scale};
    const {items,actors}=validate({items:[item,copy],actors:[subject],swing:{degrees:360,pivot:'rotor'}});
    const path=targetPath(items,'rotor');
    const before=actorTargets(items,actors[0]);
    assert.ok(before.goals.rightHand[0]<-.1&&before.goals.leftHand[0]>.1);
    for(const angle of [1,69,143,181,207,359,360]){
      const after=actorTargets(items,actors[0],scale,{path,pose:{...copy,yaw:angle}});
      for(const limb of ['leftHand','rightHand']){
        const {curve:g}=after.grips[limb];
        assert.equal(g.radii.length,4);
        assert.ok(new Vector3(...g.normal).dot(new Vector3(...g.axis))<1e-6);
        assert.ok(new Vector3(...after.goals[limb]).distanceTo(new Vector3(...before.goals[limb]))<1e-8);
      }
    }
  }
  assert.ok(innerBand(shaped)>.4&&innerBand(shaped)<.8);
  assert.equal(innerBand({...shaped,wall:undefined}),undefined);
  assert.equal(radiusAt([[0,0],[.2,0],[.24,.15],[.21,.16],[0,.024]],.075),.22);
});

test('errors on independent solid rows come back in the same compact retry',async()=>{
  const route=async(name,args)=>({ok:true,args});
  const input={items:[{...shaped,wall:.25},{kind:'box',x:1,z:0,size:[1,.06,.5],bevel:.3}],
    actors:[{x:0,z:0,frame:'invalid',targets:{rightHand:'absent'}}]};
  const bad=await callSet(route,input);
  const paths=bad.error.details.map(d=>d.path);
  for(const path of ['/actors/0/frame','/items/0/wall','/items/1/bevel','/actors/0/targets/rightHand'])
    assert.ok(paths.includes(path),path);
  const repaired=await callSet(route,{fix:{draft:bad.error.draft,changes:{
    '/actors/0/frame':'regular','/items/0/wall':.01,'/items/1/bevel':.02,'/actors/0/targets/rightHand':'hull',
  }}});
  assert.equal(repaired.ok,true);
  assert.equal(input.items[1].bevel,.3);
});

test('a misplaced actor or path can be moved by reference with all its details intact',async()=>{
  const route=async(name,args)=>({ok:true,args});
  const person={x:1,z:0,name:'Guest',pose:'stand',targets:{rightHand:'wheel'},gear:['gloves']};
  const line={kind:'river',points:[[0,0],[1,1]],width:1};
  const input={items:[person,ring,line,{...person,x:-1}],actors:[{x:2,z:0}]};
  const bad=await callSet(route,input);
  assert.match(bad.error.message,/"\/items\/0":"actors"/);
  assert.match(bad.error.message,/"\/items\/2":"paths"/);
  const fixed=await callSet(route,{fix:{draft:bad.error.draft,changes:{
    '/items/0':'actors','/items/2':'paths','/items/3':'actors','/items/3/name':'Host',
  }}});
  assert.deepEqual(fixed.args.actors,[input.actors[0],person,{...person,x:-1,name:'Host'}]);
  assert.deepEqual(fixed.args.paths,[line]);
  assert.deepEqual(fixed.args.items,[ring]);
  assert.equal(input.items[3].name,'Guest');
  const sole=await callSet(route,{items:[person]});
  const missing=await callSet(route,{fix:{draft:sole.error.draft,changes:{'/items/0':'actors'}}});
  assert.equal(missing.ok,false);
  const valid=await callSet(route,{fix:{draft:missing.error.draft,changes:{'/actors/0/targets':null}}});
  assert.equal(valid.ok,true);
  assert.equal(valid.args.items,undefined);
  assert.deepEqual(valid.args.actors[0].gear,['gloves']);
});

test('opposing numeric targets adapt only to one close shell and preserve literal placement',()=>{
  const shell={...shaped,def:'shell',x:0,z:0};
  const copy={kind:'copy',of:'shell',x:0,z:.54,mirror:true,yaw:93};
  const targets={rightHand:[-.185,.96,.54],leftHand:[.185,.96,.54]};
  const a={x:0,z:0,targets};
  const {grips,goals}=actorTargets([copy,shell],a);
  assert.ok(Math.abs(goals.leftHand[0]-.20765)<.00001);
  assert.equal(grips.rightHand.curve.radii.length,4);
  assert.deepEqual(actorTargets([copy,shell],{...a,snap:false}).goals,targets);
  assert.deepEqual(actorTargets([{...copy,fit:false},shell],a).grips,{});
  assert.deepEqual(actorTargets([{...copy},copy,shell],a).grips,{});
  assert.deepEqual(actorTargets([copy,shell],{...a,targets:{...targets,leftHand:[.13,.96,.54]}}).grips,{});
  assert.deepEqual(actorTargets([copy,shell],{...a,targets:{rightHand:targets.rightHand}}).grips,{});
});

test('a narrow cylinder keeps the same grasp when its axis faces the shoulder',()=>{
  const handle={kind:'cylinder',label:'spoke',x:0,y:0,z:0,pitch:90,size:[.086,.16,.086],def:'axle'};
  const root={kind:'copy',x:-.23,y:1.35,z:.37,label:'spin',of:'axle'};
  const a={x:0,z:0,targets:{rightHand:'spin/spoke'}};
  const rows=[root,handle];
  for(let roll=0;roll<=360;roll+=15){
    const t=actorTargets(rows,a,1,{path:[root],pose:{...root,roll}});
    assert.deepEqual(t.goals.rightHand,[root.x,root.y,root.z]);
    assert.ok(Math.abs(t.grips.rightHand.radius-.043)<1e-8);
    assert.ok(Math.abs(t.grips.rightHand.axis[2]+1)<1e-8);
  }
  assert.deepEqual(actorTargets([root,{...handle,size:[.25,.25,.25]}],a).grips,{});
});

test('a late unreachable arc gets one checked alternative before the editor is touched',async()=>{
  const sent=[];
  const route=async(command,args)=>{sent.push(args);return {ok:true,args};};
  const subject={x:0,z:0,targets:{rightHand:'drive/pin'}};
  const pivot={kind:'copy',of:'parts',label:'drive',x:.21,y:1.32,z:.47};
  const pin={kind:'cylinder',x:-.25,y:0,z:0,size:[.064,.16,.064],pitch:90,def:'parts',label:'pin'};
  const input={items:[pin,pivot],actors:[subject],swing:{pivot:'drive',degrees:-360,axis:'roll'}};
  const before=structuredClone(input);
  const response=await callSet(route,input);
  assert.equal(sent.length,0);
  const [problem]=response.error.details;
  assert.equal(problem.keyword,'orbitReach');
  assert.ok(problem.gap>.05);
  assert.ok(problem.angle<0);
  assert.ok(problem.changes['/actors/0/x']>0);
  const fixed=await callSet(route,{fix:{draft:response.error.draft,changes:problem.changes}});
  assert.equal(fixed.ok,true);
  assert.equal(sent.length,1);
  assert.deepEqual(input,before);
  assert.deepEqual(sent[0].items,before.items);
  assert.deepEqual(sent[0].actors[0].targets,subject.targets);
  assert.equal((await callSet(route,{...input,snap:false})).ok,true);
});

test('one rejection explains bad actor fields, pivot placement, profile and path together',async()=>{
  const send=async(command,args)=>({ok:true,args});
  const data={actors:[{x:0,z:0,expression:'bad'}],items:[
    {kind:'box',def:'prop',x:.1,y:0,z:0},{...shaped,wall:.25},{kind:'copy',of:'prop',x:1,z:0}],
    paths:[{kind:'fence',width:.03,points:[[0,0],[1,1]]}],swing:{pivot:'prop',degrees:360}};
  const {error}=await callSet(send,data);
  assert.deepEqual(new Set(error.details.map(e=>e.path)),
    new Set(['/actors/0/expression','/items/1/wall','/swing/pivot','/paths/0/width']));
  const changes=error.details.find(e=>e.path==='/swing/pivot').changes;
  assert.deepEqual(changes,{'/items/2/label':'prop'});
  const next=await callSet(send,{fix:{draft:error.draft,changes:{
    ...changes,'/actors/0/expression':'focused','/items/1/wall':.01,'/paths/0/width':.12,
  }}});
  assert.equal(next.ok,true);
  const malformed=await callSet(send,{items:[{kind:'box',x:0,z:0,size:42,bevel:'bad'}],
    paths:[null],swing:{pivot:'wrong'}});
  assert.equal(malformed.error.code,'VALIDATION_ERROR');
});

test('a standalone turning solid has a clear optional shot of the swept volume',()=>{
  const plan=validate({items:[{...ring,pitch:0}],swing:{degrees:360,pivot:'wheel',axis:'roll'}});
  const session=swingSession(plan);
  const pivot=new Group(),groups=[pivot],root=new Group();
  pivot.position.set(1,2,-1);
  pivot.add(new Mesh(new BoxGeometry(3,.08,.08)));
  session.capture(pivot);
  session.bake(groups);
  const [g]=groups;
  const wall=new Mesh(new BoxGeometry(.45,4,.2));
  wall.position.set(1,2,.4);
  root.add(g,wall);
  const eye=new PerspectiveCamera(50,.68,.01,100);
  eye.position.set(1,2,8);
  const original=eye.position.clone();
  assert.equal(pivotTrack(g).node,pivot);
  assert.equal(pivotTrack(undefined),undefined);
  const shot=pivotCamera(root,g,eye);
  assert.ok(shot);
  assert.deepEqual(eye.position,original);
  assert.deepEqual(shot.camera.target,[1,2,-1]);
  assert.ok(Math.abs(shot.camera.position[0]-1)>1);
  assert.deepEqual(pivot.quaternion.toArray(),[0,0,0,1]);
  const view=new PerspectiveCamera(shot.camera.fov,eye.aspect,.01,100);
  view.position.fromArray(shot.camera.position);
  view.lookAt(...shot.camera.target);
  view.updateMatrixWorld(true);
  for(let i=0;i<80;i++){
    const angle=Math.PI*i/40,p=new Vector3(1.5*Math.cos(angle),1.5*Math.sin(angle),0);
    p.add(pivot.position).project(view);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.96);
  }
  assert.equal(pivotCamera(root,wall,eye),undefined);
});

test('a stationary support keeps its local frame for hand contacts under a mirrored spinning instance',()=>{
  const plan=validate({items:[
    {kind:'box',def:'rest',label:'pad',x:.1,y:0,z:.18,size:[.1,.1,.1]},
    {kind:'copy',def:'machine',of:'rest',label:'stop',fixed:true,x:-.28,y:.15,z:.03},
    {kind:'box',def:'machine',label:'handle',x:.18,y:.11,z:.23,size:[.05,.05,.05]},
    {kind:'copy',of:'machine',label:'rotor',x:.2,y:.95,z:.4,mirror:true,yaw:25,pitch:17,scale:.7},
    {kind:'copy',of:'machine',label:'neighbour',x:3,z:2},
  ],swing:{pivot:'rotor',axis:'roll',degrees:360}});
  const a={x:0,z:0,targets:{rightHand:'rotor/stop/pad',leftHand:'rotor/handle',leftFoot:'neighbour/handle'}};
  const motion=trajectory(plan);
  assert.deepEqual(motion.limbs(a),['leftHand']);
  const targets=t=>actorTargets(plan.items,a,1,{path:motion.path,pose:motion.poseAt(t)}).goals;
  const start=targets(0),later=targets(.25);
  assert.deepEqual(later.rightHand,start.rightHand);
  assert.deepEqual(later.leftFoot,start.leftFoot);
  assert.notDeepEqual(later.leftHand,start.leftHand);
  assert.throws(()=>validate({items:[{...ring,fixed:true}]}),/fixed/);
  const none=structuredClone(plan);
  none.items[2].fixed=true;
  assert.throws(()=>validate(none),/moving member/);
});

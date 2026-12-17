import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { withShot } from '../src/modules/agent/direct-appearance.js';
import { collectSurfaces, shotMeter } from '../src/modules/retro/shot-meter.js';
import { composeView, fitView } from '../src/modules/retro/compose-view.js';
import { setCamera } from '../src/modules/retro/build.js';

const pairs={era:'ps2',world:{theme:'gothic',art:'ps2'},framing:'wide',
  items:['counter 1 0 0 3 1 1 label=Desk','flower top:Desk -.68 .4 color=#AC4161'],
  actors:[{face:'custom',outfit:'tunic',spot:'back:Desk',u:-.45},
    {face:'custom',outfit:'overcoat',spot:'right:Desk'}]};

test('people stand in the local frame of a support and face their partner on a different side',()=>{
  const edit=[],copy=structuredClone(pairs);
  const p=prepareDirect('set',pairs,edit);
  assert.deepEqual(pairs,copy);
  const [host,guest]=p.args.actors;
  assert.ok(host.z<-.5&&host.x<1);
  assert.ok(guest.x>2.5);
  assert.equal(guest.z,0);
  assert.ok(edit.some(s=>s.startsWith('/actors/0/spot')));
  for(const [a,b] of [[host,guest],[guest,host]]){
    assert.ok(!('spot' in a)&&!('u' in a));
    const turn=(a.yaw+(a.look??0))*Math.PI/180;
    const dx=b.x-a.x,dz=b.z-a.z;
    assert.ok((dx*Math.sin(turn)+dz*Math.cos(turn))/Math.hypot(dx,dz)>.97);
  }
  assert.deepEqual(prepareDirect('set',JSON.parse(JSON.stringify(p))),p);
  const rotated=structuredClone(pairs);
  rotated.items[0]+=' yaw=90';
  const [a,b]=prepareDirect('set',rotated).args.actors;
  assert.ok(Math.abs(a.x-1-host.z)<.00001);
  assert.ok(Math.abs(a.z-1+host.x)<.00001);
  assert.ok(b.z<-1.5);
  const manual=prepareDirect('set',{items:[p.args.items[0]],actors:[{...pairs.actors[0],yaw:-45}]}).args;
  assert.equal(manual.actors[0].yaw,-45);
  assert.equal(manual.actors[0].look,undefined);
});

test('spots reject unknown or duplicated labels, unsafe text, ambiguous coordinates and out-of-range values',()=>{
  for(const patch of [{x:1},{z:2},{spot:'front:missing'},{spot:'front:../thing'},{spot:'__proto__'},
    {spot:'left:https://invalid.test'},{spot:'above:Desk'},{spot:'top:Desk'},{u:1.01},{u:'1.1'},{scale:-1},{repeat:2}]){
    const src=structuredClone(pairs);
    Object.assign(src.actors[0],patch);
    assert.throws(()=>prepareDirect('set',src),JSON.stringify(patch));
  }
  for(const items of [[...pairs.items,pairs.items[0]],[pairs.items[0]+' repeat=2 step=2,0'],['rock 0 0 0 label=Desk']]){
    assert.throws(()=>prepareDirect('set',{...pairs,items}));
  }
});

function inFrame(points,shot,aspect){
  const cam=new PerspectiveCamera(shot.fov,aspect,.01,1000);
  cam.position.fromArray(shot.position);cam.lookAt(...shot.target);cam.updateMatrixWorld();
  for(const p of points){
    const screen=p.clone().project(cam);
    assert.ok(Math.abs(screen.x)<=.91&&Math.abs(screen.y)<=.91&&screen.z<1&&screen.z>-1,'cropped '+screen.toArray());
  }
}
function model(place,dimensions,key,index){
  const group=new Group();
  group.position.fromArray(place);group.userData[key]=index;
  const mesh=new Mesh(new BoxGeometry(...dimensions),new MeshBasicMaterial());
  mesh.position.y=dimensions[1]*.5;mesh.rotation.y=.27;
  group.add(mesh);
  return group;
}
function vertices(groups){
  const points=[];
  for(const g of groups){
    g.updateWorldMatrix(true,true);
    const m=g.children[0],a=m.geometry.attributes.position;
    for(let i=0;i<a.count;i++)points.push(new Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld));
  }
  return points;
}

test('wide framing is perspective-correct on tall and narrow stages including a rotated, high silhouette',()=>{
  const groups=[model([-1,.5,-5],[2,9,1],'retroItemRow',1),model([2.5,0,1.3],[1.3,1.6,.7],'retroActorRow',0)];
  const floor=model([0,0,0],[400,.001,400],'backdrop',true);
  const points=vertices(groups);
  const camera=[1.8,1.8,5.6,0,1.35,0];
  const base={position:camera.slice(0,3),target:camera.slice(3),fov:44};
  for(const aspect of [.39,.71,1,16/9,2.4]){
    const view=setCamera({framing:'wide',camera,fov:44},[...groups,floor],null,aspect);
    inFrame(points,view,aspect);
    assert.deepEqual(view,composeView('wide',groups,base,aspect));
    assert.deepEqual(setCamera({camera,fov:44},groups,null,aspect),base);
    const people=composeView('cast',groups,base,aspect);
    inFrame(vertices([groups[1]]),people,aspect);
    const distance=s=>new Vector3(...s.position).distanceTo(new Vector3(...s.target));
    assert.ok(distance(people)<distance(view));
  }
  assert.equal(composeView('wide',[floor],base,1),undefined);
  assert.equal(fitView([],new Vector3(0,0,1),1,44),undefined);
});

test('local frame buttons keep an exact reversible camera, target and actor plan',()=>{
  const plan=prepareDirect('set',{...pairs,hero:'Desk',camera:[1,2,5,.3,.81,0]});
  const cast=withShot(plan,'cast');
  assert.equal(cast.args.framing,'cast');
  assert.equal(plan.args.framing,'wide');
  assert.equal(cast.args.hero,'Desk');
  assert.deepEqual(cast.args.camera,plan.args.camera);
  const baseline=withShot(cast,'plan');
  assert.ok(!('framing' in baseline.args));
  assert.deepEqual(withShot(baseline,'wide'),plan);
  assert.equal(withShot(baseline,'portrait'),baseline);
  const empty=prepareDirect('set',{items:[{kind:'rock',x:0,z:0}]});
  assert.equal(withShot(empty,'cast'),empty);
});

test('a sign hidden by a person can be framed together with both actors',()=>{
  const groups=[model([-.9,0,0],[.6,1.83,.39],'retroActorRow',0),
    model([.95,0,.15],[.65,1.84,.5],'retroActorRow',1),
    model([-2.1,1.15,-2.1],[2,.58,.13],'retroItemRow',0)];
  const base={position:[.9,1.65,4.6],target:[.1,1.35,-.4],fov:44};
  const items=[{kind:'sign',finish:{text:'TALLER'},yaw:8}];
  const meter=inputs=>{
    const shot=composeView('cast',groups,base,1.18,inputs);
    inFrame(vertices(groups.slice(0,2)),shot,1.18);
    // Keep an eye-level shot if a horizontal pan can separate the sign.
    const axis=new Vector3(...shot.position).sub(new Vector3(...shot.target)).normalize();
    assert.ok(axis.y<.2,'the actors should not be seen from above');
    return shotMeter(collectSurfaces(groups),shot,1.18,128).marks;
  };
  const without=meter([]),withSign=meter(items);
  assert.ok(withSign[2].fraction>without[2].fraction+.35);
  assert.ok(withSign[2].screen.every(n=>n>0&&n<1));
  assert.ok(withSign[0].fraction>.98&&withSign[1].fraction>.98);
  assert.deepEqual(meter([{kind:'sign'}]),without);
  assert.deepEqual(meter([{kind:'box',finish:{text:'TALLER'}}]),without);
  assert.deepEqual(composeView('wide',groups,base,1.18,items),composeView('wide',groups,base,1.18));
});

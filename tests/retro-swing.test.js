import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { serializeNativeGltfGroup, deserializeNativeGltfGroup } from '../src/modules/viewport/native-gltf.js';
import { swingPivots, targetPath } from '../src/modules/retro/assembly.js';
import { actorTargets } from '../src/modules/retro/targets.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const items=[
  {kind:'beam',def:'pole',label:'handle',x:-.1,y:.14,z:.1,end:[.1,.14,.1],radius:.023},
  {kind:'copy',def:'cart',label:'arm',of:'pole',x:0,y:.8,z:0},
  {kind:'copy',label:'red',of:'cart',x:-.26,z:.25},
  {kind:'copy',label:'green',of:'cart',x:.26,z:.25},
];
const actor={x:0,z:0,targets:{rightHand:'red/arm/handle',leftHand:'green/arm/handle'}};
const validate=(swing,rows=items)=>validateToolArguments('compose_set',{items:rows,actors:[actor],swing});

test('one shared handle moves in a single instance, keeping the sibling fixed',()=>{
  const plan=validate({pivot:'red/arm',degrees:90,axis:'yaw',seconds:5});
  const path=targetPath(plan.items,plan.swing.pivot);
  const a=actorTargets(plan.items,actor);
  const turn={path,pose:{...path.at(-1),yaw:90}};
  const b=actorTargets(plan.items,actor,1,turn);
  assert.deepEqual(b.goals.leftHand,a.goals.leftHand);
  assert.deepEqual(b.grips.leftHand,a.grips.leftHand);
  assert.deepEqual(b.goals.rightHand.map(v=>+v.toFixed(5)),[-.16,.94,.25]);
  assert.ok(Math.abs(b.grips.rightHand.axis[2]+1)<1e-8);
  assert.deepEqual(actorTargets(plan.items,actor),a);
});

test('only uniquely placed pivots are offered, and motion ranges stay bounded',()=>{
  assert.deepEqual(swingPivots(items),['red','red/arm','green','green/arm']);
  assert.deepEqual(swingPivots([...items,items[2]]),['green','green/arm']);
  assert.deepEqual(swingPivots([...items,items[1]]),['red','green']);
  assert.deepEqual(swingPivots([null]),[]);
  const swing={pivot:'red/arm'};
  assert.deepEqual(validate(swing).swing,swing);
  for(const entry of [{pivot:'red/arm/handle'},{pivot:'bad'},{pivot:'arm'},{degrees:0},
    {degrees:180},{seconds:0},{seconds:60},{axis:'flip'},{code:'bad'}]){
    assert.throws(()=>validate({...swing,...entry}),{code:'VALIDATION_ERROR'});
  }
});

test('native snapshots retain generated UVs and UUID clip targets even with duplicate names',async()=>{
  const root=new THREE.Group(),g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1],2));
  g.setIndex([0,1,2]);
  g.type='CustomGeometry';
  g.parameters={vertices:[[0,0,0],[1,0,0],[0,1,0]]};
  const first=new THREE.Mesh(g),second=new THREE.Mesh(g),named=new THREE.Group();
  named.name='cameraMount';
  first.name=second.name='wheel';
  root.add(first,second,named);
  const target=second.uuid+'.position';
  const clip=new THREE.AnimationClip('Arm',1,[
    new THREE.VectorKeyframeTrack(target,[0,1],[0,0,0,1,0,0]),
    new THREE.VectorKeyframeTrack('cameraMount.position',[0,1],[0,0,0,0,1,0]),
  ]);
  root.userData.animationClips=[clip];
  let obj=root;
  for(let i=0;i<2;i++){
    const snapshot=JSON.parse(JSON.stringify(serializeNativeGltfGroup(obj)));
    assert.equal(snapshot.object.geometries.length,1);
    assert.equal(snapshot.object.geometries[0].type,'BufferGeometry');
    obj=await deserializeNativeGltfGroup(snapshot);
    const [a,b,c]=obj.children;
    assert.equal(a.geometry,b.geometry);
    assert.deepEqual(a.geometry.attributes.uv.array,g.attributes.uv.array);
    assert.deepEqual(a.geometry.index.array,g.index.array);
    assert.equal(obj.userData.animationClips[0].tracks[0].name,b.uuid+'.position');
    assert.equal(obj.userData.animationClips[0].tracks[1].name,'cameraMount.position');
    const mixer=new THREE.AnimationMixer(obj);
    mixer.clipAction(obj.userData.animationClips[0]).play();
    mixer.setTime(.5);
    assert.equal(a.position.x,0);
    assert.equal(b.position.x,.5);
    assert.equal(c.position.y,.5);
    mixer.stopAllAction();
  }
  assert.equal(clip.tracks[0].name,target);
  assert.equal(g.type,'CustomGeometry');
  assert.equal(root.children[0].geometry,g);
});

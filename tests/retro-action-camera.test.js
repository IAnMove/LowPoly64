import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AnimationClip, BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, QuaternionKeyframeTrack,
  PerspectiveCamera, SphereGeometry, Vector3, VectorKeyframeTrack,
} from 'three';
import { actionCamera, actionSubject } from '../src/modules/retro/action-camera.js';

function setup(name='Palma_25'){
  const root=new Group(),group=new Group(),actor=new Group();
  const head=new Group(),hand=new Group(),other=new Group();
  head.name='Cabeza';head.position.set(0,1.51,0);
  hand.name=other.name=name;
  actor.add(head,other,hand);
  group.add(new Group(),actor);root.add(group);
  const values=[],times=[];
  for(let i=0;i<65;i++){
    const t=i/64;
    times.push(t*2.4);
    values.push(-.32+.19*Math.sin(t*2*Math.PI),name.startsWith('Palma')?1.18:.09,.39);
  }
  const track=new VectorKeyframeTrack(hand.uuid+'.position',times,values);
  group.userData.animationClips=[new AnimationClip('Giro',2.4,[track])];
  hand.position.fromArray(values);
  return {root,group,actor,hand,head,track};
}

test('camera fits the moving limb at every key, preserving the pose, for portraits and landscape',()=>{
  for(const name of ['Palma_25','Suela_18'])for(const aspect of [.44,1,1.78]){
    const {root,group,actor,head,hand,track}=setup(name);
    group.position.set(1.7,-.11,-3);
    group.rotation.y=.53;
    actor.rotation.y=1.5;
    actor.scale.setScalar(.68);
    const rest=hand.position.clone();
    const result=actionCamera(root,group,aspect);
    assert.deepEqual(hand.position,rest);
    assert.deepEqual(result,actionCamera(root,group,aspect));
    assert.equal(result.obscured,0);
    assert.equal(result.faceHidden,false);
    assert.equal(actionSubject(group).limb,hand);
    const {position,target,fov}=result.camera;
    const lens=new PerspectiveCamera(fov,aspect,.02,4000);
    lens.position.fromArray(position);lens.lookAt(...target);lens.updateMatrixWorld(true);
    function inside(p){
      const {x,y,z}=p.project(lens);
      assert.ok(Math.abs(x)<.87&&Math.abs(y)<.87&&z>-1&&z<1);
    }
    inside(new Vector3(0,.122,.066).applyMatrix4(head.matrixWorld));
    for(let i=0;i<track.values.length;i+=3)
      inside(new Vector3().fromArray(track.values,i).applyMatrix4(actor.matrixWorld));
  }
});

test('a post in front of the face triggers a new angle, transparent and hidden decor do not',()=>{
  const {root,group,head}=setup();
  const best=actionCamera(root,group);
  const face=new Vector3(0,.122,.066).applyMatrix4(head.matrixWorld);
  const post=new Mesh(new BoxGeometry(.22,2,.22),new MeshBasicMaterial());
  post.position.fromArray(best.camera.position).lerp(face,.43);
  group.children[0].add(post);
  const alternate=actionCamera(root,group);
  assert.notDeepEqual(alternate.camera,best.camera);
  assert.equal(alternate.faceHidden,false);
  assert.equal(alternate.obscured,0);
  post.visible=false;
  assert.deepEqual(actionCamera(root,group),best);
  post.visible=true;
  post.material.transparent=true;post.material.opacity=.25;
  assert.deepEqual(actionCamera(root,group),best);
});

test('a fully occluded action returns a warning and unlinked clips have no action view',()=>{
  const {root,group}=setup();
  const shell=new Mesh(new SphereGeometry(.73,16,16),new MeshBasicMaterial({side:DoubleSide}));
  shell.position.set(-.15,1.38,.22);root.add(shell);
  const {faceHidden,obscured}=actionCamera(root,group);
  assert.ok(faceHidden);
  assert.equal(obscured,3);
  assert.equal(actionCamera(root,new Group()),null);
  group.userData.animationClips[0].tracks=[];
  assert.equal(actionCamera(root,group),null);
});

test('the camera checks a moving obstruction at the peak without seeking the current pose',()=>{
  const {root,group,head}=setup();
  const best=actionCamera(root,group);
  const face=new Vector3(0,.122,.066).applyMatrix4(head.matrixWorld);
  const bearing=group.children[0];
  bearing.position.copy(face);
  const axis=new Vector3(0,1,0);
  const post=new Mesh(new BoxGeometry(.22,1,.22),new MeshBasicMaterial());
  post.position.fromArray(best.camera.position).sub(face).multiplyScalar(.56).applyAxisAngle(axis,-Math.PI/2);
  bearing.add(post);
  const values=[0,1,0,-1,0].flatMap(n=>new Quaternion().setFromAxisAngle(axis,n*Math.PI/2).toArray());
  const rotation=new QuaternionKeyframeTrack(bearing.uuid+'.quaternion',[0,.6,1.2,1.8,2.4],values);
  group.userData.animationClips[0].tracks.unshift(rotation);
  const clear=actionCamera(root,group);
  assert.notDeepEqual(clear.camera,best.camera);
  assert.equal(clear.faceHidden,false);
  assert.equal(clear.obscured,0);
  assert.ok(bearing.quaternion.equals(new Quaternion()));
  bearing.rotation.y=-.83;
  const before=bearing.quaternion.clone();
  assert.deepEqual(actionCamera(root,group),clear);
  assert.ok(bearing.quaternion.equals(before));
});

test('a forward motion shows the stroke and nearby bearing without moving the mechanism',()=>{
  const {root,group,track}=setup();
  const axis=new Vector3(1,0,0),lever=group.children[0];
  const values=[];
  lever.position.set(-.31,.91,.46);
  for(let i=0;i<track.times.length;i++){
    const angle=Math.sin(i/64*Math.PI*2)*.49;
    values.push(...new Quaternion().setFromAxisAngle(axis,angle).toArray());
    const p=new Vector3(0,.425,0).applyAxisAngle(axis,angle).add(lever.position);
    p.toArray(track.values,i*3);
  }
  const bearing=new QuaternionKeyframeTrack(lever.uuid+'.quaternion',track.times,values);
  group.userData.animationClips[0].tracks.unshift(bearing);
  for(const aspect of [.6,1,1.8]){
    const {position,target,fov}=actionCamera(root,group,aspect).camera;
    const lens=new PerspectiveCamera(fov,aspect,.02,500);
    lens.position.fromArray(position);lens.lookAt(...target);lens.updateMatrixWorld(true);
    const anchor=lever.position.clone().project(lens);
    assert.ok(Math.max(Math.abs(anchor.x),Math.abs(anchor.y))<.84);
    const points=[16,48].map(i=>new Vector3().fromArray(track.values,i*3).project(lens));
    assert.ok(Math.abs(points[0].x-points[1].x)*aspect>.28);
    assert.ok(lever.quaternion.equals(new Quaternion()));
  }
});

import {
  AnimationClip, Box3, Euler, Group, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack,
} from 'three';

import { headFactor } from './body-fit.js';

const rad=Math.PI/180;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const point=p=>new Vector3(p.x,p.y??0,p.z);
const eyeHeight=a=>((['sit','eat'].includes(a.pose)?1.147:1.507)+.128*headFactor({...a,speaking:true}))*(a.scale??1);
const eyes=a=>point(a).add(new Vector3(0,eyeHeight(a),0));

function axis(plan){
  const [a,b]=plan.dialogue.actors.map(i=>plan.actors[i]);
  const right=point(b).sub(point(a)).setY(0).normalize();
  const front=new Vector3(-right.z,0,right.x);
  const mid=eyes(a).lerp(eyes(b),.5);
  const side=plan.camera?new Vector3(...plan.camera.slice(0,3)).sub(mid):new Vector3(0,0,1);
  if(front.dot(side)<0)front.negate();
  return {a,b,right,front,mid};
}

// Keep both faces readable from the same side of the line of action.
// Only the resolved copy changes, so switching shots does not accumulate turns.
export function blockDialogue(plan){
  const {a,b,front}=axis(plan);
  const actors=plan.actors.slice();
  const normal=Math.atan2(front.x,front.z);
  for(const [k,person] of [a,b].entries()){
    const toward=eyes(k?a:b).sub(eyes(person));
    const yaw=Math.atan2(toward.x,toward.z);
    const delta=wrap(yaw-normal);
    const up=Math.atan2(-toward.y,Math.hypot(toward.x,toward.z));
    const face=wrap(yaw-delta*.35);
    const turn=(person.twist??0)*rad;
    actors[plan.dialogue.actors[k]]={...person,
      yaw:wrap(yaw-delta*.545-turn)/rad,look:wrap(face-yaw+delta*.545)/rad,
      nod:Math.max(-23,Math.min(27,up/rad-(person.lean??0))),
      ...(person.face==='custom'||person.visage?{visage:{...person.visage,
        gazeX:person.visage?.gazeX??Math.sign(delta)*.72}}:{})};
  }
  return {...plan,actors};
}

// Test the real head (including custom fittings) against the shot frustum.
// Pull straight back, preserving the axis and eyeline. A small margin keeps
// nods within the picture and applies equally to preview and movie frames.
function headroom(groups,rows,position,target,tangent,width){
  if(!groups?.length)return;
  const back=position.clone().sub(target).normalize();
  const over=new Vector3(0,1,0).cross(back).normalize();
  const up=back.clone().cross(over);
  let d=position.distanceTo(target);
  for(const row of rows){
    const actor=groups.find(g=>g.userData.retroActorRow===row);
    const head=actor?.getObjectByName('Cabeza');
    if(!head)continue;
    head.updateWorldMatrix(true,true);
    const bounds=new Box3().setFromObject(head,true);
    if(bounds.isEmpty())continue;
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])
      for(const z of [bounds.min.z,bounds.max.z]){
        const v=new Vector3(x,y,z).sub(target);
        const limit=Math.max(v.dot(up),Math.abs(v.dot(over))/width);
        d=Math.max(d,v.dot(back)+limit/(.91*tangent));
      }
  }
  position.copy(target).addScaledVector(back,d);
}

export function conversationView(plan,aspect=1.5,groups){
  const {a,b,right,front,mid}=axis(plan);
  const mode=plan.framing??'duo';
  const fov=plan.fov??(mode==='duo'?34:31);
  const length=Math.tan(fov*rad*.5);
  const width=Math.max(.2,aspect||1.5);
  let target=mid.clone(),position;
  if(mode==='first'||mode==='second'){
    const first=mode==='first',actor=first?a:b;
    target=eyes(actor);
    const scale=actor.scale??1;
    target.y-=.105*scale;
    target.addScaledVector(right,(first?1:-1)*.106*scale);
    const normal=front.clone().multiplyScalar(.69).addScaledVector(right,first?.724:-.724);
    const d=Math.max(.495,.46/width)*scale/length;
    position=target.clone().addScaledVector(normal,d);
    position.y+=.17*scale;
  }else{
    const gap=Math.hypot(a.x-b.x,a.z-b.z);
    const scale=Math.max(a.scale??1,b.scale??1);
    const wide=mode==='establish';
    const height=wide?1.18:.72;
    const d=Math.max(height*scale+Math.abs(eyes(a).y-eyes(b).y)*.55,(gap*.5+.52*scale)/width)/length;
    if(wide)target.y=(point(a).y+point(b).y)*.5+.96*scale;
    else target.y-=.155*scale;
    position=target.clone().addScaledVector(front,d+.08*scale);
    position.y+=(wide?.52:.22)*scale;
  }
  const rows=plan.dialogue.actors;
  headroom(groups,mode==='first'?[rows[0]]:mode==='second'?[rows[1]]:rows,position,target,length,width);
  return {position:position.toArray(),target:target.toArray(),fov};
}

// Each actor supplies real shoulder/elbow pivots in its own coordinates.
// This transient rig is needed only while baking. Playback needs plain glTF
// position, quaternion and scale tracks and no references to this module.
function joint(parent,pivot,label){
  const group=new Group();
  group.name=label;
  group.position.fromArray(pivot);
  parent.add(group);
  return group;
}
const rigs=new WeakMap();
export function bindSpeaker(actor,skull,mouth,arms,frame,pins){
  const original=actor.children.slice();
  const pieces=pins.map((pin,i)=>({pin,node:original[original.length-pins.length+i]}));
  for(const {pin,node} of pieces)if(pin.slot==='head')skull.attach(node);
  const movable=[];
  for(const {side,shoulder,elbow,start,lower,end,locked} of arms){
    if(locked)continue;
    const slot=side<0?'hand':'other';
    const arm=joint(actor,frame.upperPoint(shoulder),'Brazo · '+slot);
    const forearm=joint(actor,frame.upperPoint(elbow),'Codo · '+slot);
    for(let i=start;i<end;i++)(i<lower?arm:forearm).attach(original[i]);
    for(const {pin,node} of pieces){
      if(pin.slot===slot)forearm.attach(node);
      if(pin.slot===(side<0?'rightShoulder':'leftShoulder'))arm.attach(node);
    }
    arm.attach(forearm);
    movable.push({arm,forearm,side,near:side===-(Math.sign(skull.rotation.y)||1)});
  }
  rigs.set(actor,{skull,mouth,movable});
}

// Two complementary performances, returning exactly to rest at the cut.
const bell=(t,start,end)=>t<=start||t>=end?0:Math.sin(Math.PI*(t-start)/(end-start))**2;
function perform(tracks,actor,index,times,seconds){
  const {skull,mouth,movable}=rigs.get(actor);
  const phase=x=>index?(x+.5)%1:x;
  const rows=times.map((time,i)=>{
    const t=i===times.length-1||!i?0:phase(time/seconds);
    const voice=bell(t,.012,.196)+bell(t,.154,.315)+bell(t,.28,.476);
    const emphasis=bell(t,.008,.284)+.7*bell(t,.239,.487);
    const nod=bell(t,.558,.69)+.68*bell(t,.687,.797);
    const syllable=.48+.31*Math.sin(t*2*Math.PI*21)+.21*Math.sin(t*2*Math.PI*33);
    return {emphasis,nod,open:voice*syllable,listen:bell(t,.52,.976)};
  });
  const rotate=(node,angles)=>{
    const values=rows.flatMap(row=>node.quaternion.clone().multiply(
      new Quaternion().setFromEuler(new Euler(...angles(row)))).toArray());
    tracks.push(new QuaternionKeyframeTrack(node.uuid+'.quaternion',times,values));
  };
  const sign=index?-1:1;
  rotate(skull,({emphasis,nod,listen,open})=>[nod*.129-emphasis*.065+open*.044,
    sign*(emphasis*.117-listen*.063),sign*(listen*.068-emphasis*.059)]);
  if(mouth){
    const values=rows.flatMap(({open})=>[1,.035+open,1]);
    tracks.push(new VectorKeyframeTrack(mouth.uuid+'.scale',times,values));
  }
  for(const {arm,forearm,side,near} of movable){
    const strength=near?1:.26;
    rotate(arm,({emphasis,listen})=>[-strength*.158*emphasis-.03*listen,
      -side*.1*emphasis,side*.075*emphasis]);
    rotate(forearm,({emphasis,nod,open})=>[-strength*(.39*emphasis+.116*open+.08*nod),side*.11*emphasis,0]);
  }
}

export function bakeDialogue(groups,dialogue){
  const seconds=dialogue.seconds??6;
  const pair=dialogue.actors.map(index=>groups.find(g=>g.userData.retroActorRow===index));
  const tracks=[];
  const samples=Math.ceil(seconds*24);
  const times=Array.from({length:samples+1},(_,i)=>seconds*i/samples);
  pair.forEach((g,i)=>perform(tracks,g,i,times,seconds));
  const clip=new AnimationClip('Conversación',seconds,tracks);
  const root=new Group();
  root.name='Diálogo · '+pair.map(actor=>actor.name).join(' y ');
  root.userData={name:root.name,retroDialogue:true,nativeGltf:true,
    animationClips:[clip],gltfAnimations:[AnimationClip.toJSON(clip)],
    animations:[{name:clip.name,duration:seconds,loop:true,tracks:[]}]};
  const at=Math.min(...pair.map(g=>groups.indexOf(g)));
  for(const g of pair)groups.splice(groups.indexOf(g),1);
  root.add(...pair);
  groups.splice(at,0,root);
  return {status:'ready',actors:dialogue.actors,seconds};
}

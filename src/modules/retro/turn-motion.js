import {
  AnimationClip, Euler, Group, Matrix3, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack,
} from 'three';
import { actorTargets, copyAngles } from './targets.js';
import { trajectory, turnSteps } from './trajectory.js';

// Emit only transforms which actually change. UUIDs bind inside the new
// native group even when several copies have the same part names.
function channels(samples,duration,name){
  const values=new Map();
  const times=Array.from({length:samples+1},(_,i)=>duration*i/samples);
  function add(node,property,value,index){
    const key=node.uuid+'.'+property;
    const rotating=property==='quaternion';
    let track=values.get(key);
    if(!track){
      const initial=node[property];
      if(rotating?initial.angleTo(value)<1e-6:initial.distanceToSquared(value)<1e-16)return;
      track={rotating,data:[],before:initial};
      for(let i=0;i<index;i++)track.data.push(...initial.toArray());
      values.set(key,track);
    }
    if(rotating&&track.before.dot(value)<0)value.set(-value.x,-value.y,-value.z,-value.w);
    track.before=value;
    track.data.push(...value.toArray());
  }
  function clip(){
    const tracks=[];
    for(const [key,{rotating,data}] of values){
      const Track=rotating?QuaternionKeyframeTrack:VectorKeyframeTrack;
      tracks.push(new Track(key,times,data));
    }
    return new AnimationClip(name,duration,tracks);
  }
  return {add,clip};
}

function sampleFollower({actor,options,rest,keys,sampleBody},items,turn,index,tracks){
  const targets=actorTargets(items,options,options.scale,turn);
  const pose=sampleBody({...options,...targets});
  const unreachable=pose.contacts.find(c=>keys.includes(c.limb)&&c.gap>.0001);
  if(unreachable)return {reason:'reach',actor:actor.name,...unreachable};
  const {parts,frame,legs}=pose;
  if(parts.length!==rest.parts.length)return {reason:'grip',actor:actor.name};
  for(const [i,p] of parts.entries()){
    if(p.name!==rest.parts[i].name)return {reason:'grip',actor:actor.name};
    const node=actor.children[i];
    const position=new Vector3(...p.position);
    const quaternion=new Quaternion().setFromEuler(new Euler(...(p.rotation??[])));
    if(legs.has(i))position.y+=frame.low;
    else frame.poseUpper({position,quaternion});
    tracks.add(node,'position',position,index);
    tracks.add(node,'quaternion',quaternion,index);
    if(p.geometry.type==='cylinder'){
      // Long sleeve piping spans two endpoints; preserve its varying length.
      const length=rest.parts[i].geometry.params.height;
      if(length>1e-8){
        const scale=node.scale.clone();
        scale.y*=p.geometry.params.height/length;
        tracks.add(node,'scale',scale,index);
      }
    }
  }
  // An accessory held in a moving hand follows the same anchor translation.
  const pins=options.attach??[];
  for(const [i,pin] of pins.entries()){
    if(!['hand','other'].includes(pin.slot))continue;
    const node=actor.children[actor.children.length-pins.length+i];
    const moved=new Vector3(...frame.upperPoint(pose.anchors[pin.slot]));
    const original=new Vector3(...rest.frame.upperPoint(rest.anchors[pin.slot]));
    tracks.add(node,'position',moved.sub(original).add(node.position),index);
  }
}

// A swing affects one placed object, never the definition or its siblings.
// All moving components and followers share a clip so exporting an isolated
// set cannot desynchronise the hand and its support.
export function swingSession(plan,sampleBody){
  const {axis='yaw',degrees=25}=plan.swing??{};
  const {seconds=4}=plan.slide??plan.swing;
  const {path,pivot,spin,poseAt,limbs}=trajectory(plan);
  const title=plan.slide?'Desplazamiento':'Giro';
  let bearing;
  const followers=[];
  function follow(actor,options){
    const keys=limbs(options);
    if(keys.length)followers.push({actor,options,keys,sampleBody,rest:sampleBody(options)});
  }
  function capture(node){bearing=node;}
  function bake(groups){
    const samples=spin&&followers.length?turnSteps:64,tracks=channels(samples,seconds,title);
    // Convert world metres to the bearing's parent frame. Keep the scale
    // and mirror signs that transformDirection would lose by normalising.
    const toParent=new Matrix3();
    if(plan.slide&&bearing.parent){
      bearing.parent.updateWorldMatrix(true,false);
      toParent.setFromMatrix4(bearing.parent.matrixWorld.clone().invert());
    }
    for(let i=0;i<=samples;i++){
      const pose=poseAt(i/samples);
      if(plan.slide){
        const position=new Vector3(...pose.translation).applyMatrix3(toParent).add(bearing.position);
        tracks.add(bearing,'position',position,i);
      }else tracks.add(bearing,'quaternion',new Quaternion().setFromEuler(copyAngles(pose)),i);
      for(const follower of followers){
        const problem=sampleFollower(follower,plan.items,{path,pose},i,tracks);
        if(problem)return {status:'static',pivot,...problem};
      }
    }
    const clip=tracks.clip();
    const root=new Group();
    root.name=title+' · '+pivot;
    root.userData={name:root.name,...(plan.slide?{retroSlide:pivot}:{retroSwing:pivot}),nativeGltf:true,animationClips:[clip],
      gltfAnimations:[AnimationClip.toJSON(clip)],animations:[{name:clip.name,duration:seconds,loop:true,tracks:[]}]};
    let assembly=bearing;
    while(assembly.parent)assembly=assembly.parent;
    const members=new Set([assembly,...followers.map(f=>f.actor)]);
    const at=groups.indexOf(assembly);
    for(let i=groups.length-1;i>=0;i--)if(members.has(groups[i]))groups.splice(i,1);
    root.add(...members);
    groups.splice(at,0,root);
    if(plan.slide)return {status:'ready',part:pivot,by:[...plan.slide.by],seconds,followers:followers.length};
    return {status:'ready',pivot,axis,degrees,seconds,followers:followers.length,...(spin?{continuous:true}:{})};
  }
  return {path,capture,follow,bake};
}

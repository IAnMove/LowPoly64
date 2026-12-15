import { Vector3, Matrix4, Euler } from 'three';
import { followsPivot, partsByName, targetPath } from './assembly.js';
import { primitiveSize } from './solid-fields.js';
import { pipeCurve } from './solid-mesh.js';
import { curvedContact, opposedHands } from './round-contact.js';
import { poseFrame } from './limb-ik.js';
import { bodyFit } from './body-fit.js';

const rad=Math.PI/180;
const xAxis=new Vector3(1,0,0),yAxis=new Vector3(0,1,0);

// Match the pivot hierarchy in makeProp/makeSolid, including mirrors and
// partial arcs. For a ring, project the shoulder into the ring's own plane.
export function itemBasis(row){
  const tilt=new Euler(-(row.pitch??0)*rad,0,(row.roll??0)*rad);
  return new Matrix4().makeRotationY((row.yaw??0)*rad)
    .scale(new Vector3(row.mirror?-1:1,1,1))
    .multiply(new Matrix4().makeRotationFromEuler(tilt));
}

function origin(actor,key){
  const fit=bodyFit(actor),frame=poseFrame(actor,fit);
  const side=key.startsWith('right')?-1:1;
  const root=key.endsWith('Hand')?frame.upperPoint([side*.228*fit.shoulders,1.357,0]):
    [side*.117*fit.hips,.882+fit.length+frame.low,0];
  return new Vector3(...root).multiplyScalar(actor.scale??1)
    .applyAxisAngle(yAxis,(actor.yaw??0)*rad).add(new Vector3(actor.x,actor.y??0,actor.z));
}

// A copy tilts its whole subtree before applying yaw. Its mirror acts on
// the local X axis of the group, not on the already-tilted child geometry.
export function copyAngles(row){
  return new Euler(-(row.pitch??0)*rad,(row.yaw??0)*rad,(row.roll??0)*rad,'YXZ').reorder('XYZ');
}
function placement(path,turn){
  const matrix=new Matrix4();
  let scale=1;
  const follows=turn&&followsPivot(turn.path,path);
  for(const row of path.slice(0,-1)){
    const copy=follows&&row===turn.path.at(-1)?turn.pose:row;
    const s=copy.scale??1;
    scale*=s;
    matrix.multiply(new Matrix4().makeRotationFromEuler(copyAngles(copy))
      .scale(new Vector3(copy.mirror?-s:s,s,s)).setPosition(copy.x,copy.y??0,copy.z));
  }
  return {matrix,scale};
}

export function beam(row){
  const start=new Vector3(row.x,row.y??0,row.z);
  const delta=new Vector3(...row.end).sub(start);
  if(row.standoff){
    const offset=new Vector3(...row.standoff);
    if(row.mirror)offset.x*=-1;
    start.add(offset);
  }
  if(row.mirror)delta.x*=-1;
  return {start,delta};
}

// Project onto the same centre line sampled by the tube mesh. Clamp to
// each finite segment, including the closing edge of a closed handle.
function nearestPipe(row,local,era){
  const {curve,steps}=pipeCurve(row,era==='ps1');
  let nearest=Infinity,point,axis,span=0;
  let start=curve.getPointAt(0);
  for(let i=1;i<=steps;i++){
    const end=curve.getPointAt(i/steps);
    const delta=end.clone().sub(start);
    const length=delta.length();
    if(length>1e-10){
      const t=local.clone().sub(start).dot(delta)/(length*length);
      const clamped=Math.max(0,Math.min(1,t));
      const p=start.clone().addScaledVector(delta,clamped);
      const d=local.distanceToSquared(p);
      if(d<nearest){
        point=p;
        nearest=d;
        axis=curve.getTangentAt((i-1+clamped)/steps);
        if(axis.lengthSq()<1e-8)axis=delta.normalize();
      }
      span+=length;
    }
    start=end;
  }
  if(!point)throw Error('Pipe has no usable segments.');
  return {point,axis,span};
}

// A table's origin is on the floor. A named limb should instead contact
// the top near its own shoulder or hip, with room for fingers or a shoe.
// Compute in furniture space, including any number of parent copies.
function worktop(row,parent,actor,key){
  const [w,h,d]=primitiveSize(row),s=row.scale??1;
  const transform=parent.matrix.clone().multiply(new Matrix4()
    .makeRotationY((row.yaw??0)*rad).scale(new Vector3(row.mirror?-s:s,s,s))
    .setPosition(row.x,row.y??0,row.z));
  const local=origin(actor,key).applyMatrix4(transform.clone().invert());
  const hand=key.endsWith('Hand');
  const ratio=(actor.scale??1)/(s*parent.scale);
  const inset=(hand?.152:.172)*ratio;
  const limit=(v,span)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,span/2-inset));
  const depth=hand?.043:0;
  local.set(limit(local.x,w),h+depth*ratio,limit(local.z,d));
  const point=local.applyMatrix4(transform);
  if(!hand||Math.min(w,d)<2*inset)return {point};
  const up=yAxis.clone().transformDirection(transform);
  return {point,rest:{depth,up}};
}

// A named rail can serve as one two-handed grip. Project the shoulders
// onto the finite span and reserve enough room for both hands and caps.
// A single attachment retains the historical, unambiguous midpoint.
function gripAlong(p,axis,span,actor,key,goal){
  const scale=actor.scale??1;
  if(!key.endsWith('Hand')||actor.targets?.leftHand!==goal||actor.targets.rightHand!==goal||
     span<.24*scale)return p;
  const offset=origin(actor,key).sub(p).dot(axis);
  const max=span*.5-.062*scale;
  const sign=origin(actor,'leftHand').sub(origin(actor,'rightHand')).dot(axis)<0?-1:1;
  const direction=sign*(key==='rightHand'?-1:1);
  const distance=Math.min(max,Math.max(.055*scale,direction*offset));
  return p.addScaledVector(axis,direction*distance);
}

// A bulb threaded onto a shaft has less free space than an isolated
// knob. Detect a single through-axis in this instance's local frame.
// A tangential, ambiguous or separate support never changes the grip.
function throughAxis(items,row,center,radius,clearance,era){
  let match;
  for(const other of items){
    if(other===row||other.def!==row.def||other.repeat>1||other.fit===false||!!other.fixed!==!!row.fixed)continue;
    const {kind,scale=1}=other;
    if(!['beam','ring','cylinder'].includes(kind))continue;
    let axis,thickness,distance,available,slope=0;
    if(kind==='beam'){
      const {start,delta}=beam(other);
      const length=delta.length();
      axis=delta.normalize();
      const p=center.clone().sub(start),t=axis.dot(p);
      distance=p.addScaledVector(axis,-t).length();
      available=Math.min(t,length-t);
      thickness=(other.radius??.04)*scale;
    }else{
      const [w,h,d]=primitiveSize(other);
      const basis=itemBasis(other);
      const at=new Vector3(other.x,other.y??(kind==='cylinder'?h*scale/2:0),other.z);
      const p=center.clone().sub(at).applyMatrix4(basis.clone().invert());
      if(kind==='ring'){
        const r=(other.radius??.5)*scale;
        const arc=(other.arc??360)*rad;
        let angle=Math.atan2(p.y,p.x);
        if(angle<0)angle+=Math.PI*2;
        axis=new Vector3(-Math.sin(angle),Math.cos(angle),0);
        thickness=(other.thickness??(other.radius??.5)*.1)*scale;
        distance=Math.hypot(p.z,Math.hypot(p.x,p.y)-r);
        const steps=Math.max(2,Math.ceil((era==='ps1'?14:24)*arc/(2*Math.PI)));
        slope=Math.tan(arc/(2*steps));
        available=other.arc==null||other.arc===360?r:r*Math.min(angle,arc-angle);
      }else{
        if(Math.abs(w-d)>.0001)continue;
        axis=yAxis.clone();
        distance=Math.hypot(p.x,p.z);
        thickness=.5*w*scale;
        available=.5*h*scale-Math.abs(p.y);
      }
      axis.transformDirection(basis);
    }
    if(available<clearance||distance>radius*.1||thickness+distance>radius*1.04)continue;
    if(match)return;
    match={axis,inner:thickness+distance,slope};
  }
  return match;
}

function placedTarget(items,goal,actor,key,turn){
  const path=targetPath(items,goal);
  if(!path)throw Error('Missing or ambiguous target: '+goal);
  if(turn?.pose.translation){
    const target=placedTarget(items,goal,actor,key);
    if(followsPivot(turn.path,path))target.point.add(new Vector3(...turn.pose.translation));
    return target;
  }
  const row=path.at(-1),parent=placement(path,turn);
  const {kind,x,y,z,scale=1}=row;
  const worldScale=scale*parent.scale;
  if(kind==='table'||kind==='counter')return worktop(row,parent,actor,key);
  if(kind==='beam'){
    const {start,delta}=beam(row);
    const mid=start.addScaledVector(delta,.5).applyMatrix4(parent.matrix);
    const span=delta.length()*parent.scale,axis=delta.transformDirection(parent.matrix);
    return {point:gripAlong(mid,axis,span,actor,key,goal),axis,span,radius:(row.radius??.04)*worldScale};
  }
  const centered=['box','cylinder','sphere'].includes(kind);
  const [w,h,d]=primitiveSize(row);
  const center=new Vector3(x,y??(centered?h*scale/2:0),z);
  if(kind!=='ring'&&kind!=='pipe'&&kind!=='lathe'&&!centered)
    return {point:center.applyMatrix4(parent.matrix)};
  const direct=turn?.path.length===path.length&&turn.path.every((p,i)=>path[i]===p);
  const basis=direct?new Matrix4().makeRotationFromEuler(copyAngles(turn.pose))
    .multiply(itemBasis({...row,yaw:0})):itemBasis(row);
  const handScale=actor.scale??1;
  if(kind==='sphere'&&w===h&&h===d&&key.endsWith('Hand')&&row.fit!==false&&actor.snap!==false&&
     w*worldScale>=.094*handScale&&w*worldScale<=.19*handScale){
    const sleeve=throughAxis(items,row,center,w*scale/2,.062*handScale/parent.scale,actor.era);
    if(sleeve)return {point:center.applyMatrix4(parent.matrix),axis:sleeve.axis.transformDirection(parent.matrix),
      span:.124*handScale,radius:w*worldScale/2,wide:true,
      sleeve:{inner:sleeve.inner*parent.scale/handScale,slope:sleeve.slope}};
  }
  // A short round sleeve may be narrower than the tube that crosses
  // it. Wrap the union of both surfaces only when their axes coincide.
  if(kind==='cylinder'&&key.endsWith('Hand')&&Math.abs(w-d)<1e-6&&
     row.fit!==false&&actor.snap!==false&&w*worldScale<=.19*handScale&&h*worldScale>=.1*handScale){
    const support=throughAxis(items,row,center,w*scale*.58,.062*handScale/parent.scale,actor.era);
    const axis=yAxis.clone().transformDirection(basis);
    if(support&&Math.abs(axis.dot(support.axis))>.9999){
      const inner=support.inner*parent.scale/handScale,outer=w*worldScale/(2*handScale);
      const radius=Math.max(outer,inner+.05*support.slope);
      if(radius<=.095){
        const span=h*worldScale;
        const direction=axis.transformDirection(parent.matrix);
        const mid=center.applyMatrix4(parent.matrix);
        return {point:gripAlong(mid,direction,span,actor,key,goal),axis:direction,span,
          radius:radius*handScale,wide:true,sleeve:{inner,outer,slope:support.slope}};
      }
    }
  }
  const transform=parent.matrix.multiply(basis.scale(new Vector3(scale,scale,scale)).setPosition(center));
  if(kind==='lathe'){
    if(key.endsWith('Hand'))return curvedContact(row,actor,key,transform,worldScale,origin(actor,key));
    return {point:new Vector3(0,Math.max(...row.profile.map(p=>p[1])),0).applyMatrix4(transform)};
  }
  const local=origin(actor,key).applyMatrix4(transform.clone().invert());
  let axis,radius,span,normal;
  if(kind==='pipe'){
    const pipe=nearestPipe(row,local,actor.era);
    local.copy(pipe.point);
    axis=pipe.axis;
    radius=(row.radius??.04)*worldScale;
    span=pipe.span*worldScale;
  }else if(kind==='ring'){
    const end=(row.arc??360)*rad,r=row.radius??.5;
    let angle=Math.atan2(local.y,local.x);
    if(angle<0)angle+=Math.PI*2;
    if(angle>end)angle=angle-end<Math.PI*2-angle?end:0;
    local.copy(xAxis).applyAxisAngle(new Vector3(0,0,1),angle).multiplyScalar(r);
    axis=new Vector3(-Math.sin(angle),Math.cos(angle),0);
    radius=(row.thickness??r*.1)*worldScale;
    span=end*r*worldScale;
  }else if(kind==='cylinder'&&key.endsWith('Hand')&&Math.abs(w-d)<1e-6&&
    w*worldScale<=.098*(actor.scale??1)&&h*worldScale>=.085*(actor.scale??1)){
    // A slim round handle is held along its local Y axis. Projecting
    // towards the shoulder can instead jump between the cap and the rim.
    local.set(0,0,0);
    axis=yAxis.clone();
    radius=w*worldScale/2;
    span=h*worldScale;
  }else if(key.endsWith('Foot')){
    local.set(0,h/2,0);
  }else{
    // Intersect a ray toward the center with the support rather than
    // targeting the middle of a large solid. Wrap small grips in the palm.
    const u=2*local.x/w,v=2*local.y/h,t=2*local.z/d;
    const k=kind==='box'?Math.max(Math.abs(u),Math.abs(v),Math.abs(t)):
      kind==='cylinder'?Math.max(Math.abs(v),Math.hypot(u,t)):Math.hypot(u,v,t);
    if(k>0)local.divideScalar(k);
    // Use the declared radius at the size thresholds. The projected
    // length can fluctuate by one ULP as an animated knob turns.
    const ball=kind==='sphere'&&w===h&&h===d;
    const reach=(ball?w/2:local.length())*worldScale/(actor.scale??1);
    if(reach<.047)local.set(0,0,0);
    else if(ball&&k>0&&reach<=.115){
      normal=local.clone().transformDirection(transform);
      radius=w*worldScale/2;
    }
  }
  const point=local.applyMatrix4(transform);
  axis?.transformDirection(transform);
  if(kind==='cylinder'&&axis)gripAlong(point,axis,span,actor,key,goal);
  return {point,axis,radius,span,normal,wide:kind==='ring'&&(row.radius??.5)*worldScale>3*radius};
}

// A literal target may be at either end of a bar, not its midpoint. Only
// infer the grip when the palm is inside an actual, finite segment.
function nearRod(items,contact,scale,era){
  let closest=Infinity,grip;
  for(const row of items){
    if(!['beam','pipe'].includes(row.kind)||row.def||row.repeat>1||row.fit===false)continue;
    const s=row.scale??1,radius=(row.radius??.04)*s;
    if(radius>.049*scale)continue;
    let point,axis,span;
    if(row.kind==='beam'){
      const {start,delta}=beam(row);
      span=delta.length();
      axis=delta.normalize();
      const t=contact.clone().sub(start).dot(axis);
      if(t<0||t>span)continue;
      point=start.addScaledVector(axis,t);
    }else{
      const matrix=itemBasis(row).scale(new Vector3(s,s,s)).setPosition(row.x,row.y??0,row.z);
      const local=contact.clone().applyMatrix4(matrix.clone().invert());
      const pipe=nearestPipe(row,local,era);
      point=pipe.point.applyMatrix4(matrix);
      axis=pipe.axis.transformDirection(matrix);
      span=pipe.span*s;
      // Beyond an end cap the palm does not surround a finite tube.
      if(Math.abs(contact.clone().sub(point).dot(axis))>1e-5&&row.profile.length===2)continue;
    }
    const gap=point.distanceTo(contact);
    if(span<.085*scale||gap>Math.min(radius*.72,.018*scale)||gap>=closest)continue;
    closest=gap;
    grip={axis,radius,span};
  }
  return grip;
}

// A point just above a horizontal worktop can be the centre of a
// resting palm. Require room for the entire hand in every direction.
// Keep the original target, even on a counter at another angle or scale.
function tabletop(items,point,scale){
  let depth;
  for(const row of items){
    if(row.def||row.repeat>1||row.fit===false)continue;
    const box=row.kind==='box';
    if(box?(row.pitch||row.roll):!['counter','table'].includes(row.kind))continue;
    const [w,h,d]=primitiveSize(row).map(n=>n*(row.scale??1));
    const top=box?(row.y??h/2)+h/2:(row.y??0)+h;
    const gap=(point.y-top)/scale;
    if(gap<.025||gap>.068)continue;
    const p=point.clone().sub(new Vector3(row.x,0,row.z)).applyAxisAngle(yAxis,-(row.yaw??0)*rad);
    if(w/2-Math.abs(p.x)<.152*scale||d/2-Math.abs(p.z)<.152*scale)continue;
    if(depth!=null)return;
    depth=gap;
  }
  return depth;
}

// Physical contacts cannot rely on labels. Include unnamed descendants
// once in world space. An explicit fit:false protects the whole subtree.
export function solidPlacements(items,kinds){
  const defs=partsByName(items),out=[];
  let checks=0;
  function collect(rows,path){
    if(path.length>5)return;
    for(const row of rows){
      if(++checks>500)return;
      if(row.repeat>1||row.fit===false)continue;
      const chain=[...path,row];
      if(row.kind==='copy')collect(defs.get(row.of)??[],chain);
      if(!kinds.includes(row.kind))continue;
      const parent=placement(chain),s=row.scale??1;
      const centered=['sphere','cylinder','box'].includes(row.kind);
      const y=row.y??(centered?primitiveSize(row)[1]*s/2:0);
      const matrix=parent.matrix.multiply(itemBasis(row).scale(new Vector3(s,s,s))
        .setPosition(row.x,y,row.z));
      out.push({row,matrix,scale:parent.scale*s,chain});
    }
  }
  collect(items.filter(row=>!row.def),[]);
  return checks<=500?out:[];
}

function contactPair(items,actor){
  if(actor.snap===false||!Array.isArray(actor.targets.rightHand)||!Array.isArray(actor.targets.leftHand)||
    !items.some(row=>row.kind==='lathe'))return;
  let found;
  for(const {row,matrix,scale} of solidPlacements(items,['lathe'])){
    const hit=opposedHands(row,actor,matrix,scale);
    if(hit&&found)return;
    if(hit)found=hit;
  }
  return found;
}

// Resolve both the goal and its tangent once per limb. Undo the torso
// bend for finger geometry; the arm solver unbends its own world goal.
export function actorTargets(items,actor,scale=actor.scale??1,turn){
  if(!actor.targets)return {};
  const yaw=-(actor.yaw??0)*rad;
  const goals={},grips={},rests={};
  const pair=contactPair(items??[],actor);
  const base=new Vector3(actor.x??0,actor.y??0,actor.z??0);
  const unbend=poseFrame(actor,bodyFit(actor)).bend.clone().invert();
  for(const [key,goal] of Object.entries(actor.targets)){
    const named=typeof goal==='string';
    const target=named?placedTarget(items,goal,actor,key,turn):pair?.[key]??{point:new Vector3(...goal)};
    if(key.endsWith('Hand')){
      const grip=named||target.curve?target:nearRod(items??[],target.point,scale,actor.era);
      if(grip?.curve){
        const {axis,normal,forward,radii,palmRadius}=grip.curve;
        const toBody=v=>v.clone().applyAxisAngle(yAxis,yaw).applyQuaternion(unbend).toArray();
        grips[key]={curve:{axis:toBody(axis),normal:toBody(normal),forward:toBody(forward),radii,palmRadius}};
      }else if(grip?.normal){
        const normal=grip.normal.applyAxisAngle(yAxis,yaw).applyQuaternion(unbend);
        grips[key]={normal:normal.toArray(),radius:grip.radius/scale};
      }else if(grip?.axis&&grip.span>=.085*scale&&grip.radius<=(grip.wide ? .095 : .049)*scale){
        const local=grip.axis.applyAxisAngle(yAxis,yaw).applyQuaternion(unbend);
        grips[key]={axis:local.toArray(),radius:grip.radius/scale,...(grip.sleeve?{sleeve:grip.sleeve}:{})};
      }else if(target.rest){
        const up=target.rest.up.applyAxisAngle(yAxis,yaw).applyQuaternion(unbend);
        rests[key]={depth:target.rest.depth,up:up.toArray()};
      }else if(!named){
        const depth=tabletop(items??[],target.point,scale);
        if(depth!=null)rests[key]={depth,up:yAxis.clone().applyQuaternion(unbend).toArray()};
      }
    }
    goals[key]=target.point.sub(base).applyAxisAngle(yAxis,yaw).divideScalar(scale).toArray();
  }
  return Object.keys(rests).length?{goals,grips,rests}:{goals,grips};
}

// In isolation the actor is moved to the origin and faces +Z. Keep metres
// for that plan, as the actor's scale will be applied again on replay.
export function localTargets(items,actor,scale){
  return actorTargets(items,actor,scale).goals;
}

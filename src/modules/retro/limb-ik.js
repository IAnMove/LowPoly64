import { Quaternion, Vector3 } from 'three';

const point=p=>new Vector3(...p);
const unitX=new Vector3(1,0,0),unitY=new Vector3(0,1,0);

// Measured from the ankle pivot to the bottom centre of the sole. The
// original free stances keep their small ground clearance.
export const sole={height:.05,drop:.094,forward:.056};

// Intersection of two spheres, in the plane selected by the pole direction.
// Project unreachable goals onto the reach interval instead of stretching
// a limb. At the singularities pick a stable perpendicular.
export function solveLimb(root,goal,pole,upper,lower){
  const origin=point(root),direction=point(goal).sub(origin);
  const desired=direction.length();
  if(desired<1e-10)direction.set(0,-1,0);
  else direction.divideScalar(desired);
  const d=Math.min(upper+lower,Math.max(1e-9,Math.abs(upper-lower),desired));
  const across=point(pole);
  across.addScaledVector(direction,-across.dot(direction));
  if(across.lengthSq()<1e-12){
    across.set(Math.abs(direction.x)<.8?1:0,Math.abs(direction.x)<.8?0:1,0);
    across.addScaledVector(direction,-across.dot(direction));
  }
  const along=(upper*upper-lower*lower+d*d)/(2*d);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  return {
    joint:origin.clone().addScaledVector(direction,along).addScaledVector(across.normalize(),height).toArray(),
    end:origin.addScaledVector(direction,d).toArray(),
    gap:Math.abs(d-desired),
  };
}

// Angles and heights are relative to the actor before yaw and uniform scale.
// A torso bend changes the backpack and shoulders, never the planted feet.
export function poseFrame(a,fit){
  const {seated,length,hips}=fit;
  const hipY=.882+length;
  const hipX=.117*hips;
  const leg=a.legScale??1;
  const upper=(.385+.5*length)*leg,lower=(.403+.5*length)*leg;
  const stance=a.stance;
  const stride=stance?.stride!=null ? stance.stride/2 :
    a.pose==='walk'?.249:a.pose==='push'?.18:a.pose==='skate'?.29:0;
  let width=stance?.width!=null ? stance.width/2 : hipX*(a.pose==='skate'?2.22:1.28);
  let forward=stride;
  let low=fit.low;
  if(!seated && (stance || a.legScale!=null)){
    // Leave room to bend the knee even for a very wide step on short legs.
    const horizontal=Math.hypot(width-hipX,stride);
    const reach=upper+lower;
    const k=horizontal?Math.min(1,.86*reach/horizontal):1;
    width=hipX+(width-hipX)*k;
    forward*=k;
    low=Math.min(low+(leg-1)*(hipY-.122),
      .122-hipY+Math.sqrt((reach*.993)**2-(horizontal*k)**2));
  }
  const bend=new Quaternion().setFromAxisAngle(unitX,(a.lean??0)*Math.PI/180);
  if(a.twist)bend.premultiply(new Quaternion().setFromAxisAngle(unitY,a.twist*Math.PI/180));
  const pivot=new Vector3(0,hipY,0);
  const rise=new Vector3(0,low,0);
  const upperPoint=p=>point(p).sub(pivot).applyQuaternion(bend).add(pivot).add(rise).toArray();
  const preBend=p=>point(p).sub(rise).sub(pivot).applyQuaternion(bend.clone().invert()).add(pivot).toArray();
  const poseUpper=obj=>{
    obj.position.fromArray(upperPoint(obj.position.toArray()));
    obj.quaternion.premultiply(bend);
  };
  function legJoints(side){
    const x=side*hipX,hip=[x,hipY,0];
    const key=side<0?'rightFoot':'leftFoot';
    const target=a.goals?.[key];
    const tucked=seated&&!target&&stance?.tuck!=null;
    const foot=target?[target[0],target[1]+sole.drop+sole.height/2-low,target[2]-sole.forward]:
      [side*width,.122-low,seated ? .391-(stance?.tuck??0) : side*forward];
    if(!target && !stance && a.legScale==null){
      const knee=[x*1.16,seated?.871:.511-low*.56+length*.54,seated?.389:.048+side*stride*.48];
      return {hip,knee,foot};
    }
    // A seated knee turns out with the planted foot. Keep both bone
    // lengths, the seat height and the upper body's working pose fixed.
    const pole=tucked?[foot[0]-x,0,foot[2]]:[side*.16,0,1];
    const result=solveLimb(hip,foot,pole,upper,lower);
    return {hip,knee:result.joint,foot:result.end,key,gap:target?result.gap:0};
  }
  function armJoints(side,shoulder,elbow,wrist,grip){
    const key=side<0?'rightHand':'leftHand';
    const target=a.goals?.[key],factor=a.armScale??1;
    if(!target){
      const resize=p=>p.map((v,i)=>shoulder[i]+(v-shoulder[i])*factor);
      return factor===1?{elbow,wrist}:{elbow:resize(elbow),wrist:resize(wrist)};
    }
    const pole=[side*.58,-1,-.38],upper=.31*factor,lower=.348*factor;
    const center=preBend(target);
    let result;
    let handle;
    if(grip?.axis){
      // A rod passes through the *opening* of a fist. First estimate the
      // approach of the forearm, then solve for the actual palm, leaving
      // the named anchor on the centre line for attachments and playback.
      const axis=point(grip.axis);
      const offset=grip.radius+.024;
      // Use the effective reach only to estimate the approach. A close
      // handle can otherwise pull the wrist back through the bar.
      const estimate=solveLimb(shoulder,center,pole,upper,lower+offset);
      const n=point(estimate.joint).sub(point(center)).projectOnPlane(axis);
      if(n.lengthSq()<1e-8)n.set(0,1,0).projectOnPlane(axis);
      if(n.lengthSq()<1e-8)n.set(0,0,1).projectOnPlane(axis);
      n.normalize();
      const palm=point(center).addScaledVector(n,offset);
      const approach=point(estimate.joint).sub(point(shoulder)).toArray();
      result=solveLimb(shoulder,palm.toArray(),approach,upper,lower);
      if(result.gap>.0001){
        // No grip is drawn when the palm is out of reach. In that case
        // report the distance from the open hand to the requested point.
        const open=solveLimb(shoulder,center,pole,upper,lower);
        if(open.gap>.0001)result=open;
      }
      handle={center,normal:n.toArray()};
    }else result=solveLimb(shoulder,center,pole,upper,lower);
    // The existing hand mesh is centered 17% beyond the wrist.
    const joint=result.joint;
    return {key,gap:result.gap,handle,elbow:joint,wrist:joint.map((v,i)=>v+(result.end[i]-v)/1.17)};
  }
  return {low,stride:Math.abs(forward),bend,upperPoint,preBend,poseUpper,legJoints,armJoints};
}

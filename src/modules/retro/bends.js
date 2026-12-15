import { CatmullRomCurve3, LineCurve3, Quaternion, Vector3 } from 'three';

const down=new Vector3(0,-1,0),back=new Vector3(0,0,-1);
const tau=2*Math.PI;
function basis(center,axis,r,previous,initial){
  // Transport the first radial frame across bends instead of independently
  // projecting the up vector at each vertex. A vertical station has no seam
  // flip even when the path returns past the pole.
  const v=previous?previous.v.clone().applyQuaternion(
    new Quaternion().setFromUnitVectors(previous.axis,axis)):
    (initial??(Math.abs(axis.y)<.98?down:back)).clone();
  v.addScaledVector(axis,-v.dot(axis)).normalize();
  const u=new Vector3().crossVectors(v,axis).normalize();
  return {center,u,v,axis,r};
}
export function sweepFrames(profile,low){
  const n=profile.length-1,steps=n>1?low?2:4:1;
  const pts=profile.map(([x,y,z])=>new Vector3(x,y,z));
  const curve=n===1?new LineCurve3(...pts):new CatmullRomCurve3(pts);
  const frames=[];
  for(let i=0;i<=n*steps;i++){
    const j=Math.min(n-1,Math.floor(i/steps));
    const a=profile[j][3],b=profile[j+1][3];
    const t=i/(n*steps),s=i/steps-j;
    // getPoint (not arc length) hits every supplied control point exactly.
    const center=i%steps?curve.getPoint(t):pts[i/steps];
    frames.push(basis(center,curve.getTangent(t),a+(b-a)*s,frames.at(-1)));
  }
  return frames;
}

export function coilFrames(spec,low){
  const {size:[w,h,d],radius=.12,turns=1,taper=1}=spec;
  const count=Math.max(3,Math.ceil((low?11:15)*Math.abs(turns)));
  const frames=[];
  for(let i=0;i<=count;i++){
    const t=i/count,angle=t*tau*turns;
    const c=Math.cos(angle),s=Math.sin(angle);
    const center=new Vector3(w*s*.5,h*t,d*c*.5);
    const axis=new Vector3(w*turns*Math.PI*c,h,-d*turns*Math.PI*s).normalize();
    const q=Math.min(1,t/.42);
    const r=radius*(taper+(1-taper)*q*(2-q));
    // The local underside of the tube points towards the coil's base.
    const frame=basis(center,axis,r,null,down);
    frames.push(frame);
  }
  return frames;
}

export function spanRatio(spec){
  if(spec.kind==='coil'){
    const [w,h,d]=spec.size;
    return Math.hypot((w+d)*Math.PI*.5*(spec.turns??1),h)/(tau*(spec.radius??.12));
  }
  const p=spec.profile;
  let length=0,radii=0;
  for(const [i,[x,y,z,r]] of p.entries()){
    if(!i)continue;
    const [a,b,c,prev]=p[i-1];
    length+=Math.hypot(x-a,y-b,z-c);
    radii+=r+prev;
  }
  return length*(p.length-1)/(Math.PI*radii);
}

// In a long bend a rotation-minimizing frame can make a full roll. Keep the
// mesh and its UVs unchanged. Compute where gravity meets each radial section
// in texture space and unwrap the phase through u=0. Near a vertical tangent
// there is no unique underside, so transport the preceding direction.
export function surfaceDistance(frames){
  const stations=[0];
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i];
    stations.push(stations[i-1]+Math.hypot(a.center.distanceTo(b.center),a.r-b.r));
  }
  return stations;
}

export function undersideCurve(profile,low=false){
  const frames=sweepFrames(profile,low),offsets=surfaceDistance(frames);
  let prev=0;
  return frames.map(({u,v},i)=>{
    const phase=Math.atan2(u.y,-v.y)/tau;
    const strength=Math.min(1,Math.max(0,(Math.hypot(u.y,v.y)-.08)/.28));
    const delta=phase-prev;
    prev+=strength*(delta-Math.round(delta));
    return [offsets[i]/offsets.at(-1),prev];
  });
}

export function bandSample(stations,t){
  if(!stations)return 0;
  let j=1;
  while(j<stations.length-1&&t>stations[j][0])j++;
  const [lo,a]=stations[j-1],[hi,b]=stations[j];
  const phase=a+(b-a)*Math.max(0,Math.min(1,(t-lo)/(hi-lo||1)));
  return phase-Math.floor(phase);
}

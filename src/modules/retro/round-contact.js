import { Vector3 } from 'three';
import { latheProfile } from './solid-fields.js';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const up=new Vector3(0,1,0);

// Return the outside of a surface of revolution, including horizontal
// shoulders. A returning inner wall must never attract the hand.
export function radiusAt(profile,y){
  let r=0;
  for(let i=1;i<profile.length;i++){
    const [a,lo]=profile[i-1],[b,hi]=profile[i];
    if(hi<lo||lo>y+1e-8||hi<y-1e-8)continue;
    r=Math.max(r,hi===lo?Math.max(a,b):a+(b-a)*clamp((y-lo)/(hi-lo),0,1));
  }
  return r;
}

function sectionAt(rows,y,r){
  // A spherical fingertip can touch a sloping wall above or below its
  // centre. Sample its circular cross-section and keep the largest offset.
  const pad=.0108;
  const radii=[.0315,.0105,-.0105,-.0315].map(h=>{
    let radius=0;
    for(let i=-4;i<=4;i++){
      const d=pad*i/4;
      radius=Math.max(radius,radiusAt(rows,y+h+d)+Math.sqrt(pad*pad-d*d)-pad);
    }
    return radius+.00065;
  });
  const fits=r>.048&&radii.every(x=>x>.04&&Math.abs(x-r)<.041);
  const outer= Math.max(r,...radii,...rows.filter(p=>Math.abs(p[1]-y)<.036).map(p=>p[0]));
  return {radii,fits,outer};
}

// Hands on the same curved object take opposite sides. Work in metres
// relative to the actor's scale so narrow and wide builds share one grip.
// The support may turn under the fingers. Orient by axis, never by UV seam.
export function curvedContact(row,actor,key,transform,worldScale,shoulder){
  const s=actor.scale??1,ratio=worldScale/s;
  const rows=latheProfile(row.profile).map(p=>p.map(v=>v*ratio));
  const low=rows[0][1],high=Math.max(...rows.map(p=>p[1]));
  const axis=up.clone().transformDirection(transform);
  const c=new Vector3().setFromMatrixPosition(transform);
  const right=key==='rightHand',side=right?-1:1;
  const front=new Vector3(0,0,1).applyAxisAngle(up,(actor.yaw??0)*Math.PI/180);
  const lateral=new Vector3(front.z,0,-front.x);
  const near=new Vector3(actor.x,actor.y??0,actor.z).sub(c).projectOnPlane(axis);
  if(near.lengthSq()<1e-8)near.copy(front).negate().projectOnPlane(axis);
  if(near.lengthSq()<1e-8)near.copy(lateral).projectOnPlane(axis);
  near.normalize();
  const across=new Vector3().crossVectors(near,axis).normalize();
  if(across.dot(lateral)<0)across.negate();
  across.multiplyScalar(side);
  let best;
  // A broad, nearly vertical patch supports a palm and four fingertips.
  // Prefer it to a narrow neck, lip or the very bottom of a large object.
  for(let i=1;i<20;i++){
    const v=i/20,y=low+(high-low)*v;
    const r=radiusAt(rows,y);
    if(!r)continue;
    const {radii,fits,outer}=sectionAt(rows,y,r);
    for(const angle of [.36,.58,.82]){
      const normal=across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(near,Math.sin(angle));
      const forward=across.clone().multiplyScalar(Math.sin(angle)).addScaledVector(near,-Math.cos(angle));
      const palmRadius=fits?outer+.027:r;
      const point=c.clone().addScaledVector(axis,y*s).addScaledVector(normal,palmRadius*s);
      const gap=Math.max(0,shoulder.distanceTo(point)/s-.646*(actor.armScale??1));
      const score=gap*12+(fits?0:1)+Math.abs(v-.5)*.11+.029*angle+(outer-r)*1.6-.13*Math.min(.3,r);
      if(!best||score<best.score)best={score,point,curve:fits?{axis,normal,forward,radii,palmRadius}:null};
    }
  }
  return best??{point:c};
}

// Two opposing palm coordinates close to the same shell are an unambiguous
// surface constraint. Keep their height and azimuth. Only take up the small
// radial difference from the imagined contact to the physical palm centre.
export function opposedHands(row,actor,transform,worldScale){
  const s=actor.scale??1,ratio=worldScale/s;
  const rows=latheProfile(row.profile).map(p=>p.map(v=>v*ratio));
  const axis=up.clone().transformDirection(transform);
  const c=new Vector3().setFromMatrixPosition(transform);
  const from=new Vector3(actor.x,actor.y??0,actor.z);
  const contacts={};
  for(const key of ['rightHand','leftHand']){
    const goal=new Vector3(...actor.targets[key]);
    const y=goal.clone().sub(c).dot(axis)/s,r=radiusAt(rows,y);
    if(!r)return;
    const center=c.clone().addScaledVector(axis,y*s);
    const normal=goal.clone().sub(center);
    const distance=normal.length()/s;
    if(distance<.04||Math.abs(r-distance)>.038)return;
    const {radii,fits,outer}=sectionAt(rows,y,r);
    if(!fits)return;
    const palmRadius=outer+.027;
    if(Math.abs(palmRadius-distance)>.047)return;
    normal.normalize();
    const forward=center.clone().sub(from).projectOnPlane(axis);
    if(forward.length()<.05*s||forward.normalize().dot(normal)>.25)return;
    forward.projectOnPlane(normal);
    if(forward.lengthSq()<.25)return;
    forward.normalize();
    const point=center.addScaledVector(normal,palmRadius*s);
    contacts[key]={point,curve:{axis,normal,forward,radii,palmRadius}};
  }
  if(contacts.rightHand.curve.normal.dot(contacts.leftHand.curve.normal)<-.36)return contacts;
}

// Surface seen by a finger around a round knob or a straight sleeve.
// Along a faceted bend, keep enough clearance for the underlying tube.
export function gripSection(grip,u,pad){
  const r=grip.radius;
  if(!grip.sleeve)return r;
  const ball=Math.sqrt(Math.max(0,(r+pad)**2-u*u))-pad;
  const {inner,slope}=grip.sleeve;
  const core=inner+Math.abs(u)*slope+pad*(Math.hypot(1,slope)-1);
  return Math.min(r,Math.max(grip.sleeve.outer??ball,core));
}

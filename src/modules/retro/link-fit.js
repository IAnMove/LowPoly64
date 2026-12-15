import { Vector3 } from 'three';
import { itemBasis } from './targets.js';

const rad=Math.PI/180;
const up=new Vector3(0,1,0);
const trim=n=>+n.toFixed(7);

function part(row,i){
  if(!row.def||row.repeat>1||row.fit===false||row.fixed||!row.size||row.y==null||
     row.opening||row.wall||row.handle||row.panel||row.fill)return;
  const [w,h,d]=row.size.map(v=>v*(row.scale??1));
  const radius=Math.min(w,d)*.5;
  const center=new Vector3(row.x,row.y,row.z);
  const piece={row,i,w,h,d,radius,center};
  if(row.kind==='cylinder'&&h>=Math.max(w,d)*2.65&&Math.max(w,d)<2.3*radius&&!row.label){
    const axis=up.clone().transformDirection(itemBasis(row));
    if(Math.abs(axis.y)>.98||Math.abs(axis.y)<.12)return;
    return {...piece,axis};
  }
  if(['box','sphere'].includes(row.kind)&&Math.min(w,h,d)>.51*Math.max(w,h,d))
    return {...piece,radius:Math.min(w,h,d)*.5};
}

// A wrong sign in an Euler angle can leave both cylinders of a strut
// pointing away from their mounts. Only recognize an unambiguous chain
// between two chunky caps in the same static definition.
function mounts(rod,neighbor,all){
  const options=[];
  const inner=neighbor.center.clone().sub(rod.center).normalize();
  for(const cap of all){
    if(cap.axis||cap.row.def!==rod.row.def||cap.row.group!==rod.row.group||
       cap.radius<rod.radius*.92||cap.radius>rod.radius*2.7)continue;
    const toward=cap.center.clone().sub(rod.center),dist=toward.length();
    if(dist<rod.h*.3||dist>rod.h*.69||toward.normalize().dot(inner)>-.65)continue;
    // A chain that already touches at both ends is never realigned.
    const delta=rod.center.clone().sub(cap.center);
    const t=Math.max(-rod.h/2,Math.min(rod.h/2,-delta.dot(rod.axis)));
    const gap=delta.addScaledVector(rod.axis,t).length()-rod.radius-cap.radius;
    let score=-1,bend;
    for(const a of [-1,1])for(const b of [-1,1]){
      const normal=up.clone().transformDirection(itemBasis({...rod.row,
        roll:a*(rod.row.roll??0),pitch:b*(rod.row.pitch??0)}));
      const dot=normal.dot(toward);
      if(Math.abs(dot)<=score)continue;
      score=Math.abs(dot);
      bend=rod.center.clone().addScaledVector(normal,-Math.sign(dot)*rod.h/2);
    }
    if(score>.74)options.push({cap,gap,bend});
  }
  if(options.length===1)return options[0];
}

function mountedPose(rod,base,joint){
  const axis=joint.clone().sub(base).normalize();
  const center=joint.clone().addScaledVector(axis,-rod.h*.5+rod.radius*.14);
  if(center.distanceTo(rod.center)>.32*rod.h||center.toArray().some(v=>Math.abs(v)>180))return;
  if(axis.dot(rod.axis)<0)axis.negate();
  axis.applyAxisAngle(up,-(rod.row.yaw??0)*rad);
  if(rod.row.mirror)axis.x*=-1;
  const roll=Math.asin(Math.max(-1,Math.min(1,-axis.x)))/rad;
  const pitch=Math.atan2(-axis.z,axis.y)/rad;
  return {x:trim(center.x),y:trim(center.y),z:trim(center.z),pitch:trim(pitch),roll:trim(roll)};
}

// Solve the bend from the intersection of two spheres. Shorten each
// effective reach slightly so the rendered cylinders overlap their caps.
function connect(a,b,A,B){
  const start=A.cap.center,end=B.cap.center;
  const delta=end.clone().sub(start),d=delta.length();
  const reach=(part,cap)=>part.h-part.radius*.4-cap.radius*.2;
  const r=reach(a,A.cap),s=reach(b,B.cap);
  if(d<(r+s)*.71||d>(r+s)*.975)return;
  const axis=delta.normalize();
  const along=(r*r+d*d-s*s)/(2*d);
  const side=A.bend.clone().lerp(B.bend,.5).sub(start);
  side.addScaledVector(axis,-side.dot(axis));
  if(side.length()<Math.min(a.radius,b.radius)*.31)return;
  const joint=start.clone().addScaledVector(axis,along).addScaledVector(side.normalize(),Math.sqrt(Math.max(0,r*r-along*along)));
  const one=mountedPose(a,start,joint),two=mountedPose(b,end,joint);
  if(!one||!two)return;
  return {one,two};
}

export function fitLinks(plan){
  if(!plan.world||plan.snap===false||plan.slide||plan.swing||!plan.items?.length)return [];
  const all=plan.items.map(part).filter(Boolean);
  const rods=all.filter(p=>p.axis),pairs=[];
  for(const [i,a] of rods.entries())for(const b of rods.slice(i+1)){
    if(a.row.def!==b.row.def||a.row.group!==b.row.group)continue;
    const gap=a.center.distanceTo(b.center);
    if(Math.min(a.radius,b.radius)<.67*Math.max(a.radius,b.radius)||
      gap<.19*(a.h+b.h)||gap>.54*(a.h+b.h))continue;
    const A=mounts(a,b,all),B=mounts(b,a,all);
    if(!A||!B||A.cap===B.cap||Math.max(A.gap/a.radius,B.gap/b.radius)<.37)continue;
    const fit=connect(a,b,A,B);
    if(fit)pairs.push({a,b,A,B,fit});
  }
  const joins=[];
  for(const pair of pairs){
    const {a,b,A,B,fit}=pair;
    if(pairs.some(p=>p!==pair&&[p.a,p.b].some(rod=>rod===a||rod===b)))continue;
    Object.assign(a.row,fit.one);
    Object.assign(b.row,fit.two);
    joins.push({kind:'link',item:a.i,other:b.i,support:A.cap.i,end:B.cap.i,gap:trim(Math.max(A.gap,B.gap))});
  }
  return joins;
}

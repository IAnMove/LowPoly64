import { Matrix4, Vector3 } from 'three';
import { handsReach } from './orbit-reach.js';
import { bodyFit } from './body-fit.js';
import { poseFrame, sole } from './limb-ik.js';
import { solidPlacements, actorTargets } from './targets.js';
import { followsPivot, targetPath } from './assembly.js';
import { primitiveSize } from './solid-fields.js';

const up=new Vector3(0,1,0);
const sides=[-1,1];
const frameOf=a=>{
  const s=a.scale??1;
  return new Matrix4().makeRotationY((a.yaw??0)*Math.PI/180)
    .scale(new Vector3(s,s,s)).setPosition(a.x,a.y??0,a.z);
};

// Only simple, upright volumes. A centred round section around Y has the
// same envelope at every phase. Ignore eccentric, tilted and repeated parts.
function obstacles(plan){
  const label=plan.slide?.part??plan.swing?.pivot;
  const pivot=label?targetPath(plan.items,label):null;
  const list=[];
  for(const p of solidPlacements(plan.items,['box','cylinder','lathe','bridge','crag','slab'])){
    const {row,matrix,scale,chain}=p;
    if(Math.abs(up.clone().transformDirection(matrix).y)<.999999)continue;
    const bridge=row.kind==='bridge',crag=row.kind==='crag',slab=row.kind==='slab';
    if((bridge||crag||slab)&&(!plan.world||matrix.elements[5]<0))continue;
    if(bridge&&(row.pitch||row.roll))continue;
    const lathe=row.kind==='lathe';
    const width=lathe?Math.max(...row.profile.map(p=>p[0]))*2:null;
    const [w,h,d]=lathe?[width,0,width]:primitiveSize(row);
    const round=lathe||row.kind==='cylinder';
    if(round&&Math.abs(w-d)>.00001)continue;
    const turns=pivot&&followsPivot(pivot,chain);
    if(turns&&(plan.slide||!round||(plan.swing.axis??'yaw')!=='yaw'||
        chain.slice(pivot.length).some(r=>r.x||r.z||r.pitch||r.roll)))continue;
    const center=new Vector3().setFromMatrixPosition(matrix);
    const heights=lathe?row.profile.map(([_,y])=>center.y+matrix.elements[5]*y):[];
    const bottom=lathe?Math.min(...heights):center.y-h*scale*(crag?1:bridge||slab?0:.5);
    const top=lathe?Math.max(...heights):center.y+h*scale*(crag?0:slab?1:bridge?.227/1.14:.5);
    const radius=Math.hypot(w,d)*scale/2;
    const inverse=matrix.clone().invert();
    function edge(point){
      const {x,z}=point.clone().applyMatrix4(inverse);
      // Conservative interior of the irregular shelf, or between both rails.
      if(crag)return scale*Math.min(w,d)*(Math.hypot(x/w,z/d)-.36);
      if(bridge)return scale*Math.max(Math.abs(x)-w*.45,Math.abs(z)-d*.49);
      return scale*(round?Math.hypot(x,z)-w/2:Math.max(Math.abs(x)-w/2,Math.abs(z)-d/2));
    }
    const deck=bridge||crag||(slab||row.kind==='box')&&!row.opening&&!row.wall&&
      Math.min(w,d)*scale>=.8&&Math.max(w,d)>=h*1.65;
    const rim=crag?.14*scale*Math.min(w,d):0;
    const landing=bridge&&plan.ground==='water'&&bottom>=0&&bottom<.25&&top<=.6;
    list.push({turns,lathe,slab,top,bottom,center,radius,edge,deck,landing,rim,lip:(row.bevel??0)*scale});
  }
  return list;
}

// A conservative capsule chain is sufficient to choose between candidate
// stances. Never edit a seat, an attachment, the workpiece or an arm target.
function legClearance(actor,frame,blockers){
  const s=actor.scale??1,fit=bodyFit(actor),model=poseFrame(actor,fit);
  let nearest=Infinity;
  function sample(point,r){
    point.y+=model.low;
    point.applyMatrix4(frame);
    for(const o of blockers){
      const vertical=Math.max(point.y-o.top,o.bottom-point.y);
      if(vertical>r*s+.01)continue;
      const radial=o.edge(point);
      const gap=Math.min(0,Math.max(vertical,radial))+Math.hypot(Math.max(0,vertical),Math.max(0,radial));
      nearest=Math.min(nearest,gap-r*s);
    }
  }
  for(const side of sides){
    const {hip,knee,foot}=model.legJoints(side);
    if(Math.abs(foot[1]+model.low-.122)>.001)return -Infinity;
    for(const [a,b,r1,r2] of [[hip,knee,.119,.098],[knee,foot,.098,.081]]){
      const end=new Vector3(...b);
      for(let j=0;j<=8;j++)sample(new Vector3(...a).lerp(end,j/8),(r1+(r2-r1)*j/8)*fit.thickness);
    }
    for(const z of [-.04,.04,.12,.19])sample(new Vector3(foot[0],foot[1]-.038,foot[2]+z),.1);
  }
  return nearest;
}

// Pull the hips towards a nearby, unambiguous seat only when they sit on
// its front edge. Check the hands through the complete turn before moving.
function seatOptions(plan,a,inverse){
  const here={x:a.x,z:a.z,back:0};
  const candidates=[here];
  const seats=plan.items.filter(o=>o.kind==='chair'&&!o.def&&o.fit!==false&&!(o.repeat>1))
    .map(o=>new Vector3(o.x,o.y??0,o.z).applyMatrix4(inverse))
    .filter(p=>Math.abs(p.x)<.11&&Math.abs(p.y)<.045&&p.z<-.09&&p.z>-.34);
  if(seats.length!==1)return candidates;
  const yaw=(a.yaw??0)*Math.PI/180;
  for(let back=.04;back<=Math.min(-seats[0].z-.04,.20)+1e-8;back+=.04){
    const shift=back*(a.scale??1);
    const x=+(a.x-shift*Math.sin(yaw)).toFixed(6);
    const z=+(a.z-shift*Math.cos(yaw)).toFixed(6);
    if(Math.abs(x)>180||Math.abs(z)>180||!handsReach(plan,{...a,x,z}))continue;
    candidates.push({x,z,back:shift});
  }
  return candidates;
}

function seated(plan,a,frame,near){
  if(a.stance?.tuck!=null||a.bottom==='skirt')return;
  const inverse=frame.clone().invert();
  const objects=near.filter(o=>o.center.clone().applyMatrix4(inverse).z>.16);
  if(!objects.length||legClearance(a,frame,objects)>=-.003)return;
  const original=a.stance?.width??.30;
  let best;
  for(const seat of seatOptions(plan,a,inverse)){
    const shifted=frameOf({...a,...seat});
    for(let width=Math.ceil(original*25);width<=20;width++)for(let step=0;step<=8;step++){
      const stance={...a.stance,width:width/25,tuck:step*.04};
      const score=(stance.width-original)*.5+stance.tuck+stance.tuck**2+seat.back*.6;
      if(best&&score>=best.score)continue;
      if(legClearance({...a,stance},shifted,objects)<.009)continue;
      best={score,stance,seat};
    }
  }
  if(best){
    const {x,z,back}=best.seat;
    Object.assign(a,{x,z,stance:best.stance});
    return {kind:'legs',width:a.stance.width,tuck:a.stance.tuck,back};
  }
}

function footprint(a,frame){
  const s=a.scale??1;
  const pose=poseFrame(a,bodyFit(a));
  const feet=sides.map(side=>{
    const {foot}=pose.legJoints(side);
    return new Vector3(foot[0],0,foot[2]+sole.forward).applyMatrix4(frame);
  });
  // Keep the load-bearing rectangle of each sole within the same slab.
  // Use the shoe's actual toe-out, leaving a narrow lip beyond the tread.
  const tread=feet.flatMap((p,i)=>sides.flatMap(u=>sides.map(v=>{
    const point=new Vector3(.076*u,0,.126*v).applyAxisAngle(up,sides[i]*.106);
    return point.transformDirection(frame).multiplyScalar(Math.hypot(.076,.126)*s).add(p);
  })));
  return {feet,tread};
}

// An explicit sole elevation above ground and outside the largest possible
// rim distinguish a missed landing from a deliberate position near an edge.
// Try short inward steps. Require BOTH shoes inside the smallest possible cap.
function stepIn(plan,a,frame,blocks){
  const s=a.scale??1;
  if(!plan.world||!(a.y>.25*s)||a.pose&&a.pose!=='stand'||
    Object.keys(a.targets??{}).length||a.attach?.length)return;
  const foot=new Vector3(a.x,a.y,a.z);
  const choices=blocks.filter(o=>Math.abs(o.top-a.y)<.002*s&&o.edge(foot)<1.65*s);
  if(choices.length!==1)return;
  const [cap]=choices;
  if(!cap.rim||cap.turns||cap.edge(foot)<cap.rim+.01*s)return;
  const {tread}=footprint(a,frame);
  const test=new Vector3();
  const towards=Math.atan2(cap.center.z-a.z,cap.center.x-a.x);
  let move,best=1.65*s;
  for(let i=-16;i<=16;i++){
    const angle=towards+i*Math.PI/32,dx=Math.cos(angle),dz=Math.sin(angle);
    const inside=d=>tread.every(p=>cap.edge(test.set(p.x+d*dx,p.y,p.z+d*dz))<=-.01*s);
    // Sampling the interval first handles a narrow island on which a
    // maximum-length step would already overshoot the opposite bank.
    let hi=best/5;
    while(hi<=best+.00001&&!inside(hi))hi+=best/5;
    if(hi>best+.00001)continue;
    let lo=hi-best/5;
    for(let n=0;n<12;n++){
      const d=(lo+hi)*.5;
      if(inside(d))hi=d;
      else lo=d;
    }
    const p=test.set(a.x+hi*dx,a.y,a.z+hi*dz);
    if(Math.max(Math.abs(p.x),Math.abs(p.z))>180||
      blocks.some(o=>o!==cap&&o.top>p.y+.01&&o.bottom<p.y+1.85*s&&o.edge(p)<.33*s)||
      plan.actors.some(b=>a!==b&&Math.hypot(p.x-b.x,p.z-b.z)<.34*(s+(b.scale??1))))continue;
    best=hi;
    move={x:+p.x.toFixed(7),z:+p.z.toFixed(7)};
  }
  if(!move)return;
  Object.assign(a,move);
  return {kind:'ledge',distance:+best.toFixed(6)};
}

// A low, ground-based slab entirely under both heels and toes. Use explicit
// world-space foot targets so saving the fitted plan preserves both contacts.
function footing(plan,a,frame,near){
  const s=a.scale??1,y=a.y??0;
  const {feet,tread}=footprint(a,frame);
  // Tall ledges can swallow a standing character placed at their base.
  // Never infer that a wall, hollow shell or moving object is a platform.
  const unbound=!Object.keys(a.targets??{}).length;
  const tall=o=>plan.world&&o.deck&&unbound&&o.top-y<=1.28*s&&(o.bottom<=y+.01*s||
    o.landing&&Math.abs(y)<.005&&o.bottom<.2*s);
  const slabs=near.filter(o=>!o.turns&&!o.lathe&&o.top-y>=.025*s&&
    ((Math.abs(o.bottom-y)<.018*s&&o.top-y<=.19*s)||tall(o))&&
    tread.every(p=>o.edge(p)<=-o.lip));
  if(slabs.length!==1)return;
  const top=slabs[0].top;
  // Prefer an upright stance. If raising the shoulders would break a
  // grip, use a small bend at the knees and keep the original hip height.
  const height=+(top-.0025*s).toFixed(6);
  const lift=height<=180&&handsReach(plan,{...a,y:height});
  if(top-y>.19*s&&!lift)return;
  const targets={...a.targets};
  for(const [i,key] of ['rightFoot','leftFoot'].entries()){
    feet[i].y=top+.0005*s;
    targets[key]=feet[i].toArray().map(n=>+n.toFixed(6));
    if(targets[key].some(n=>Math.abs(n)>180))return;
  }
  const probe={...a,y:lift?height:y,targets};
  const solved=poseFrame({...probe,...actorTargets(plan.items,probe)},bodyFit(a));
  if(sides.some(side=>solved.legJoints(side).gap>.0001))return;
  if(lift)a.y=height;
  a.targets=targets;
  return {kind:'footing',rise:+(top-y).toFixed(5),lift};
}

export function fitLegs(plan){
  const fits=[];
  if(plan.snap===false||!plan.items?.length||!plan.actors?.length)return fits;
  const blocks=obstacles(plan);
  for(const [actor,a] of plan.actors.entries()){
    if(a.repeat>1||a.targets?.rightFoot||a.targets?.leftFoot)continue;
    const s=a.scale??1,y=a.y??0,frame=frameOf(a);
    const step=stepIn(plan,a,frame,blocks);
    if(step){fits.push({actor,...step});continue;}
    const near=blocks.filter(o=>o.top>y+.02*s&&o.bottom<y+.7*s&&
      Math.hypot(o.center.x-a.x,o.center.z-a.z)<o.radius+.97*s);
    if(!near.length)continue;
    const fit=bodyFit(a).seated?seated(plan,a,frame,near):
      (!a.pose||a.pose==='stand'||(near.some(o=>o.slab)&&['offer','read','carry'].includes(a.pose)))&&
        footing(plan,a,frame,near);
    if(fit)fits.push({actor,...fit});
  }
  return fits;
}

import { realmOf } from './realms.js';
import { primitiveSize } from './solid-fields.js';

const rad=Math.PI/180;
const size=p=>primitiveSize(p).map(n=>n*(p.scale??1));
const free=o=>!o.def&&!o.fixed&&!o.group&&o.fit!==false&&!o.mirror&&!o.pitch&&!o.roll&&!o.around&&!o.scatter&&!(o.repeat>1);
function local(p,base){
  const turn=(base.yaw??0)*rad,c=Math.cos(turn),s=Math.sin(turn);
  const x=p.x-base.x,z=p.z-base.z;
  return [x*c-z*s,x*s+z*c];
}
function move(p,along,distance){
  const angle=(along.yaw??0)*rad;
  return {x:p.x+distance*Math.sin(angle),z:p.z+distance*Math.cos(angle)};
}
function closeAngle(a,b){
  return Math.cos(((a.yaw??0)-(b.yaw??0))*rad)>.999;
}

// A rose intersecting the crown of ONE matching arch is a facade insert.
// Do not pull distant windows, off-axis panes or artwork behind a gap through it.
function glazing(items,fits){
  const frames=items.filter(o=>o.kind==='arch'&&free(o));
  for(const [item,rose] of items.entries()){
    if(rose.kind!=='rosette'||!free(rose))continue;
    const [w,h,d]=size(rose);
    const candidates=[];
    for(const frame of frames){
      if(!closeAngle(rose,frame))continue;
      const [x,z]=local(rose,frame),[fw,fh,fd]=size(frame);
      const top=(rose.y??0)+h*.5-(frame.y??0);
      if(Math.abs(x)+w*.5>fw*.477||top<fh*.602||top>fh*1.03||
         Math.abs(z)>(fd+d)*.5-.003||h>fh*.78)continue;
      const distance=(fd+d)*.5-z;
      const at=move(rose,frame,distance);
      if(Math.max(Math.abs(at.x),Math.abs(at.z))<=180)candidates.push({at,distance,support:items.indexOf(frame)});
    }
    if(candidates.length!==1)continue;
    const {at,distance,support}=candidates[0];
    Object.assign(rose,at);
    fits.push({kind:'glazing',item,support,distance});
  }
}

// Free a standing figure when both shins go straight through a bench.
// Preserve the pose, facing direction and every authored contact.
function clearSeat(plan,fits){
  const {actors=[],items}=plan;
  const benches=items.filter(o=>o.kind==='bench'&&free(o));
  for(const [actor,p] of actors.entries()){
    if(!['stand','read'].includes(p.pose??'stand')||!free(p)||p.targets||p.attach||p.stance||p.lean)continue;
    const radius=.245*(p.scale??1);
    const blocked=benches.filter(o=>{
      const [x,z]=local(p,o),[w,h,d]=size(o);
      return closeAngle(p,o)&&Math.abs(x)<=w*.5-radius&&Math.abs(z)<d*.4&&d<.76&&h<.66&&
        Math.abs((o.y??0)-(p.y??0))<.035;
    });
    if(blocked.length!==1)continue;
    const seat=blocked[0],distance=size(seat)[2]*.5+radius-local(p,seat)[1];
    const at=move(p,seat,distance);
    if(distance>.72||Math.max(Math.abs(at.x),Math.abs(at.z))>180||
      actors.some(a=>a!==p&&Math.hypot(at.x-a.x,at.z-a.z)<radius+.33))continue;
    const obstacle=items.some(o=>{
      if(o===seat||o.def||o.kind==='patch')return false;
      const [x,z]=local(at,o),[w,h,d]=size(o);
      if((o.y??0)-(p.y??0)>1.9+h*.5||o.kind==='slab'&&(o.y??0)+h<=(p.y??0)+.12)return false;
      return Math.abs(x)<w*.5+radius&&Math.abs(z)<d*.5+radius;
    });
    if(obstacle)continue;
    Object.assign(p,at);
    fits.push({kind:'clearSeat',actor,support:items.indexOf(seat),distance});
  }
}

// Two vertical posts are much more credible than a detached cantilever.
// Compute this on the instance only so re-opening a plan is idempotent.
export function canopyDrop(src,items){
  if(src.kind!=='awning'||!src.size||!(src.y>1.5)||src.def||src.fit===false||src.fixed||src.repeat>1||src.roll||src.pitch)return;
  const [width,,depth]=size(src);
  const bases=[];
  for(const o of items){
    if(o.kind!=='apartment'||!o.size||!o.roofShape||o.def||o.repeat>1||o.fit===false||!closeAngle(src,o))continue;
    const [x,z]=local(src,o),[w,h,d]=size(o);
    if(Math.abs(x)+width*.426>w*.49||Math.abs(z-d*.48)>depth*.48)continue;
    const spire=o.roofShape==='spire';
    const top=(o.y??0)+h-Math.min(h*(spire?.44:.25),Math.min(w,d)*(spire?.94:.42));
    const gap=src.y-top;
    if(gap>.055&&gap<1.6&&gap<h*.36)bases.push({drop:gap/(src.scale??1),back:(d*.462-z)/(src.scale??1)});
  }
  if(bases.length===1)return bases[0];
}

export function fitRealm(plan){
  const fits=[];
  if(!realmOf(plan.world)||!plan.items?.length||plan.snap===false||plan.slide||plan.swing)return fits;
  glazing(plan.items,fits);
  clearSeat(plan,fits);
  return fits;
}

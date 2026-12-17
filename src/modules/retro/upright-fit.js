import { instance } from './assembly.js';
import { primitiveSize } from './solid-fields.js';

// A centre declared as ground level can bury half a post. Only lift it
// when the opposite end has independent evidence of the intended height.
// Never move the cap, another assembly, a named anchor or a moving part.
const clear=o=>!o.def&&!o.label&&!o.group&&o.fit!==false&&!o.opening&&!o.wall&&
  !o.handle&&!o.panel&&!o.fill&&!o.pitch&&!o.roll&&!o.fixed&&!o.scatter;
const dims=o=>primitiveSize(o).map(v=>v*(o.scale??1));
function underside(post,r,cap){
  const [w,h,d]=dims(cap),dx=post.x-cap.x,dz=post.z-cap.z;
  if(cap.kind==='sphere'){
    if(Math.hypot(dx,dz)>Math.min(.06,r*.17)||Math.min(w,d)<r*.7||Math.max(w,d)>r*3.1)return;
  }else{
    const a=-(cap.yaw??0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    if(Math.max(w,d)<r*5||Math.min(w,d)<r*1.35||h>Math.max(w,d)*.13)return;
    if(Math.abs(dx*c+dz*s)+r*.73>w/2||Math.abs(dz*c-dx*s)+r*.73>d/2)return;
  }
  return cap.y-h/2;
}

// A thin illuminated post can be stacked on a broader upright. Require
// two independent, coaxial contacts. Keep the lamp and its base exactly
// where they were authored, and fit only the overlapping middle section.
function fitBeacons(items,fits) {
  const posts=items.filter(o=>o.kind==='pole' && clear(o) && !o.around &&
    o.radius && o.height && !o.size && !o.end && !o.standoff);
  const mid=posts.filter(p=>p.glow>0 && p.y==null && !p.repeat);
  if(!mid.length)return;
  const caps=items.filter(o=>clear(o) && !o.repeat && !o.around && o.y>0 &&
    o.glow>0 && (o.kind==='box' || o.kind==='sphere'));
  if(!caps.length)return;
  const bases=posts.filter(p=>!(p.glow>0) && (!p.repeat || p.step))
    .flatMap(p=>Array.from({length:p.repeat??1},(_,i)=>instance(p,i)));
  for(const p of mid){
    const [w,h]=dims(p);
    const aligned=o=>Math.hypot(p.x-o.x,p.z-o.z)<Math.min(.018,w*.12);
    if(mid.filter(aligned).length!==1 || h<w*4)continue;
    const supports=bases.filter(aligned);
    const tips=caps.filter(aligned);
    if(supports.length!==1 || tips.length!==1)continue;
    const [base]=supports,[cap]=tips;
    const [b,bh]=dims(base),[x,y,z]=dims(cap);
    if(b<w*1.12 || b>4*w || Math.min(x,z)<.84*w || Math.max(x,y,z)>w*4)continue;
    const start=(base.y??0)+bh,end=cap.y-y/2;
    const height=(end-start)/(p.scale??1);
    if(start<.03 || start>180 || (base.y??0)>h || height<.001 || height>110 ||
       Math.abs(end-start-h)>h*.2 || end-h<.03)continue;
    p.y=start;
    p.height=height;
    fits.push({kind:'beacon',item:items.indexOf(p),support:items.indexOf(cap),gap:end-h});
  }
}

export function fitUprights(plan){
  const fits=[];
  if(!plan.world||plan.snap===false||plan.slide||plan.swing||plan.ground==='none')return fits;
  const items=plan.items??[];
  fitBeacons(items,fits);
  if(plan.ground==='water')return fits;
  const caps=items.filter(o=>clear(o)&&o.y!=null&&!(o.repeat>1)&&['box','sphere'].includes(o.kind));
  if(!caps.length)return fits;
  for(const [item,o] of items.entries()){
    if(o.kind!=='cylinder'||!clear(o)||o.y==null||o.y<0||o.step?.length===3&&o.step[1])continue;
    const [w,h,d]=dims(o),r=w/2;
    if(Math.abs(w-d)>.0001||h<Math.max(.15,w*1.7)||o.y>Math.min(.08,h*.082))continue;
    const near=caps.filter(cap=>{
      const b=underside(o,r,cap);
      if(b==null||Math.abs(b-(h+o.y))>Math.min(.14,h*.099))return false;
      for(let j=1;j<(o.repeat??1);j++){
        if(underside(instance(o,j),r,cap)!==b)return false;
      }
      return true;
    });
    if(near.length!==1)continue;
    const cap=near[0],top=underside(o,r,cap),height=top/(o.scale??1);
    // Keep an object inside the same limits as its source JSON. Reopening
    // an already supported post cannot move it a second time.
    if(top>360||height>110||height<.001||Math.abs(top-h)>h*.14)continue;
    const gap=top-(o.y+h*.5);
    o.y=top*.5;
    if(o.size)o.size[1]=height;
    else o.height=height;
    fits.push({kind:'upright',item,support:items.indexOf(cap),gap,count:o.repeat??1});
  }
  return fits;
}

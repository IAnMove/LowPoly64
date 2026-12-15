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

export function fitUprights(plan){
  const fits=[];
  if(!plan.world||plan.snap===false||plan.slide||plan.swing||['water','none'].includes(plan.ground))return fits;
  const items=plan.items??[];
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

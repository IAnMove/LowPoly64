import { canopyDrop } from './realm-fit.js';
import { realmOf } from './realms.js';
import { canopy } from './awning.js';
import { primitiveSize } from './solid-fields.js';

const rad=Math.PI/180;
const fixed=p=>p.def || p.group || p.repeat>1 || p.scatter || p.around || p.fixed ||
  p.fit===false || p.pitch || p.roll || p.mirror;
const parallel=(a,b)=>Math.cos(((a.yaw??0)-(b.yaw??0))*rad)>.997;
const size=p=>primitiveSize(p).map(v=>v*(p.scale??1));
function local(p,base){
  const turn=(base.yaw??0)*rad,c=Math.cos(turn),s=Math.sin(turn);
  const x=p.x-base.x,z=p.z-base.z;
  return {x:x*c-z*s,z:x*s+z*c};
}
function push(p,d) {
  const turn=(p.yaw??0)*rad;
  return {x:p.x+d*Math.sin(turn),z:p.z+d*Math.cos(turn)};
}

// A shop window AND a canopy inside an unsized house are independent
// evidence that the author used its facade as the origin. Allow the shift
// only if it resolves penetration of another building and is free behind.
function fronts(items,people,fits){
  const houses=items.filter(o=>!o.def&&['kiosk','cabin','apartment'].includes(o.kind));
  for(const house of houses){
    if(house.kind!=='cabin'||house.size||fixed(house)||house.y||house.scale)continue;
    const inset=items.filter(o=>{
      if(!['window','awning'].includes(o.kind)||fixed(o)||!parallel(o,house)||!(o.y>.5))return false;
      const {x,z}=local(o,house);
      return Math.abs(x)<1.9&&Math.abs(z)<.42;
    });
    const pane=inset.filter(o=>o.kind==='window');
    if(pane.length!==1||!inset.some(o=>o.kind==='awning'))continue;
    const window=pane[0];
    const distance=2.4+size(window)[2]/2-local(window,house).z;
    const dest={...house,...push(house,-distance)};
    if(Math.max(Math.abs(dest.x),Math.abs(dest.z))>180)continue;
    const touch=(p,at)=>{
      const {x,z}=local(p,at);
      return Math.abs(x)<3&&Math.abs(z)<2.4;
    };
    if(people.some(p=>touch(p,dest))||items.some(p=>!p.def&&p!==house&&touch(p,dest)&&!touch(p,house)))continue;
    const overlap=(p,at)=>{
      const {x,z}=local(p,at);
      const r=p.size?Math.min(...[size(p)[0],size(p)[2]])*.45:p.kind==='kiosk'?1.45:2.4;
      return Math.abs(x)<3+r&&Math.abs(z)<2.4+r;
    };
    if(!houses.some(p=>p!==house&&overlap(p,house))||houses.some(p=>p!==house&&overlap(p,dest)))continue;
    Object.assign(house,dest);
    fits.push({kind:'front',item:items.indexOf(house),support:items.indexOf(window),distance});
  }
}

// A high printed panel embedded in a parallel canopy cannot be read. Raise
// its bottom only to the actual slope at its back edge. The front opening,
// clear stand-offs and signs already below the cloth are intentional.
function signs(items,fits){
  const covers=items.filter(o=>o.kind==='awning'&&o.y>1.5&&!fixed(o));
  for(const [item,p] of items.entries()){
    if(p.kind!=='sign'||fixed(p)||!p.y||!(p.finish?.text||p.label))continue;
    const [width,height,depth]=size(p);
    const candidates=[];
    for(const roof of covers){
      if(!parallel(p,roof))continue;
      const {x,z}=local(p,roof),s=roof.scale??1,m=canopy(roof);
      if(Math.abs(x)+width/2>m.w*s*.57 || Math.abs(z)+depth/2>m.d*s*.5)continue;
      const edge=roof.y+s*m.underside((z-depth/2)/s);
      const rise=edge+s*m.t/Math.cos(m.tilt)-p.y;
      if(rise<.001||rise>height*.7||rise>.45||p.y+rise>180)continue;
      candidates.push({kind:'canopy',item,support:items.indexOf(roof),gap:rise});
    }
    if(candidates.length!==1)continue;
    p.y+=candidates[0].gap;
    fits.push(candidates[0]);
  }
}

// Stack a centered roof and its small coaxial ornaments as one unit. Never
// drag a bridge or a second floor with it. An explicit size on BOTH volumes
// and a common axis are required, so detached arches keep their clearance.
function caps(items,fits){
  for(const [item,top] of items.entries()){
    if(top.kind!=='roof'||!top.size||!top.y||fixed(top))continue;
    const [w,h,d]=size(top);
    const centered=o=>Math.hypot(o.x-top.x,o.z-top.z)<.002;
    const bases=items.filter(o=>{
      if(fixed(o)||o.kind!=='cabin'||!o.size||!centered(o))return false;
      const [x,y,z]=size(o),gap=top.y-(o.y??0)-y;
      return y>Math.max(x,z)*1.25 && gap>.012 && gap<Math.min(.72,y*.26) &&
        w>=x*.96 && w<=x*1.35 && d>=z*.96 && d<=z*1.35;
    });
    if(bases.length!==1)continue;
    const base=bases[0],distance=top.y-((base.y??0)+size(base)[1]);
    let ceiling=top.y+h;
    const stack=[top];
    const above=items.filter(o=>o!==top&&o!==base&&!o.def&&o.y>=top.y&&
      Math.hypot(o.x-top.x,o.z-top.z)<Math.min(w,d)*.5).sort((a,b)=>a.y-b.y);
    for(const o of above){
      const [x,y,z]=size(o);
      if(!centered(o)||fixed(o)||!['cylinder','sphere','cone','box'].includes(o.kind)||
        x>w || z>d || o.y-y/2>ceiling+.04 || stack.length>5)break;
      ceiling=Math.max(ceiling,o.y+y/2);
      stack.push(o);
    }
    if(stack.length!==above.length+1)continue;
    for(const o of stack)o.y-=distance;
    fits.push({kind:'cap',item,support:items.indexOf(base),distance,count:stack.length});
  }
}

// Boards are rink walls. A wide, unstyled two-point path straight through
// the middle of two pieces of furniture instead describes a floor strip.
function floorPaths(plan,fits) {
  if(!['paving','wood','concrete','tile'].includes(plan.ground))return;
  const furniture=plan.items.filter(o=>!fixed(o)&&!o.y&&['table','counter'].includes(o.kind));
  if(furniture.length<2)return;
  for(const [path,p] of (plan.paths??[]).entries()){
    if(p.kind!=='boards'||p.color||p.height!=null||!(p.width>.53)||p.points.length!==2)continue;
    const [[ax,az],[bx,bz]]=p.points;
    const length=Math.hypot(bx-ax,bz-az);
    if(length<.1||length>p.width*4)continue;
    const across=furniture.filter(o=>{
      const a=local({x:ax,z:az},o),b=local({x:bx,z:bz},o),[w,,d]=size(o);
      let lo=0,hi=1;
      for(const [from,to,span] of [[a.x,b.x,w],[a.z,b.z,d]]){
        if(Math.abs(to-from)<.00001){if(Math.abs(from)>.42*span)return false;continue;}
        const t=(-.42*span-from)/(to-from),u=(.42*span-from)/(to-from);
        lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
      }
      return (hi-lo)*length>.08;
    });
    if(across.length<2)continue;
    p.kind='walk';
    fits.push({kind:'floorPath',path});
  }
}

// In a two-person exchange, an unposed guest and host face each other.
// Split the turn across feet, shoulders and neck. Do not disturb targets,
// gestures aimed at the viewer, or an authored zero-degree facing.
function exchange(plan,fits) {
  const people=plan.actors;
  if(people?.length!==2||!people.some(p=>p.pose==='offer'||p.pose==='toast'))return;
  const [a,b]=people,span=Math.hypot(a.x-b.x,a.z-b.z);
  if(span<.94||span>2.86||Math.abs((a.y??0)-(b.y??0))>.21)return;
  if(people.some(p=>p.yaw!=null||p.look!=null||p.twist!=null||p.lean!=null||p.attach||
     p.repeat>1||p.targets||p.gesture&&!['reach','hip'].includes(p.gesture)||
     !['offer','stand','carry','toast'].includes(p.pose??'stand')))return;
  if(!plan.items.some(p=>!p.def&&['kiosk','counter','table'].includes(p.kind)&&
    Math.hypot(p.x-(a.x+b.x)/2,p.z-(a.z+b.z)/2)<2.2))return;
  for(const [actor,p] of people.entries()){
    const other=people[1-actor],turn=Math.atan2(other.x-p.x,other.z-p.z)/rad;
    p.look=Math.round(turn*.14);
    p.twist=Math.round(turn*.18);
    p.yaw=Math.round(turn)-p.look-p.twist;
  }
  fits.push({kind:'exchange'});
}

export function fitStores(plan){
  const fits=[];
  if(!plan.world||plan.snap===false||plan.slide||plan.swing||!plan.items?.length)return fits;
  fronts(plan.items,plan.actors??[],fits);
  signs(plan.items,fits);
  caps(plan.items,fits);
  floorPaths(plan,fits);
  exchange(plan,fits);
  return fits;
}

const canCut=o=>!o.def&&o.fit!==false&&!o.fixed&&!o.mirror&&!o.pitch&&!o.roll&&!o.around&&!o.scatter&&!(o.repeat>1);
// A partly buried sales counter, with merchandise or a person behind it,
// implies an open shop bay. Derive a cutout on the disposable instance,
// never move the actor, its hand props or the user's original building.
function shopOpening(plan,house){
  if(!realmOf(plan.world)||!house.size||!canCut(house)||house.y||
    plan.snap===false||plan.slide||plan.swing||plan.items.some(o=>o.kind==='room'))return;
  const [w,h,d]=size(house);
  if(w<2.1||d<1.38||h<2.22)return;
  const slots=[];
  for(const counter of plan.items){
    if(counter.kind!=='counter'||!canCut(counter)||counter.y||!parallel(counter,house))continue;
    const {x,z}=local(counter,house),[width,height,depth]=size(counter);
    if(z<0||z-depth*.5>=d*.457||height>1.5||Math.abs(x)+width*.5>w*.427)continue;
    const occupied=plan.actors?.some(o=>{
      const {x:u,z:v}=local(o,house);
      return !o.y&&Math.abs(u-x)<width*.6&&v<d*.465&&v>z-depth-.59;
    });
    const display=plan.items.filter(o=>{
      if(!['vial','candle','tome','lantern','shard','bottle'].includes(o.kind)||o.def)return false;
      const {x:u,z:v}=local(o,counter);
      return Math.abs(u)<=width*.5&&Math.abs(v)<=depth*.5&&Math.abs(height-o.y)<.06;
    });
    if(!occupied&&display.length<2)continue;
    const s=house.scale??1;
    const span=Math.min(width+.9,w*.865-2*Math.abs(x));
    const stock=['vial','tome','candle'].find(kind=>display.filter(o=>o.kind===kind).length>=2);
    slots.push({x:x/s,width:span/s,back:Math.max(-d*.31,z-depth*.5-1.05)/s,
      stock:stock&&({vial:'vials',tome:'books',candle:'candles'})[stock]});
  }
  if(slots.length===1)return slots[0];
}

// Decoration hints are derived on a throwaway instance. They never add
// fields to the authored JSON, or make manual plans depend on a scene ID.
export function storeDetails(plan){
  const items=plan.items??[];
  if(!plan.world||plan.snap===false||plan.slide||plan.swing)return ()=>{};
  const signs=items.filter(r=>r.kind==='sign'&&!fixed(r)&&r.finish?.text);
  const covers=items.filter(r=>r.kind==='awning'&&!fixed(r)&&r.y>1.5);
  return (obj,src)=>{
    if(src.kind==='bouquet'&&!src.def&&canCut(src)){
      // A vase or narrow bottle is already the stem holder. Drop only
      // the display pot, keeping full flower height and authored pigment.
      const vessels=items.filter(o=>o.kind==='vial'&&canCut(o)&&
        Math.abs((o.y??0)+size(o)[1]-(src.y??0))<.002&&
        Math.hypot(src.x-o.x,src.z-o.z)<Math.min(size(o)[0],size(o)[2])*.27);
      if(vessels.length===1)obj.cutStems=true;
    }
    if(src.kind==='awning'&&realmOf(plan.world)){
      const brace=canopyDrop(src,items);
      if(brace)obj.brace=brace;
    }
    if(src.kind==='arch'&&realmOf(plan.world)&&!src.surround&&src.size&&canCut(src)){
      // Joint between the point and a wider roof. Fill only its shoulders.
      const [w,h,d]=size(src);
      if(items.some(p=>p.kind==='roof'&&p.size&&parallel(src,p)&&canCut(p)&&
         Math.abs(p.y-(src.y??0)-h)<.04&&Math.hypot(src.x-p.x,src.z-p.z)<w*.1&&
         size(p)[0]>=w*.96&&size(p)[2]>=d*.9))obj.spandrel='wall';
    }
    if(src.kind==='apartment'){
      const opening=shopOpening(plan,src);
      if(opening)obj.bay=opening;
    }
    if(fixed(src))return;
    if(src.kind==='signal' && src.glow>0 && src.y>=1.9 && src.y<5 && !src.scale &&
       ['paving','concrete'].includes(plan.ground) && !plan.paths?.some(p=>p.kind==='rail') &&
       !items.some(p=>p!==src&&!p.def&&Math.hypot(p.x-src.x,p.z-src.z)<.55)){
      obj.streetSignal=true;
    }
    if(src.kind==='cabin'&&src.size){
      const [w,h,d]=size(src);
      obj.separateRoof=h>Math.max(w,d)*1.25&&items.some(o=>o.kind==='roof'&&o.size&&!fixed(o)&&
        Math.abs(o.y-(src.y??0)-h)<.002 && Math.hypot(o.x-src.x,o.z-src.z)<.002 &&
        size(o)[0]>=w*.96 && size(o)[2]>=d*.96);
    }
    if(src.kind==='kiosk'&&!src.finish?.text){
      const [w,h,d]=src.size?size(src):[3.75,2.5,2.9].map(n=>n*(src.scale??1));
      obj.separateSign=signs.some(p=>{
        const {x,z}=local(p,src),y=(p.y??0)-(src.y??0);
        return Math.abs(x)<w*.41&&z>d*.42&&z<d*1.1&&parallel(p,src)&&y>h*.64&&y<h*1.58;
      });
    }
    if(src.kind==='lamp' && src.y>1.8 && !src.height && !src.size && !src.radius) {
      const heights=[];
      for(const cover of covers){
        const {x,z}=local(src,cover),s=cover.scale??1,m=canopy(cover);
        if(Math.abs(x)>m.w*s/2 || Math.abs(z)>m.d*s/2)continue;
        const run=(cover.y+s*m.underside(z/s)-src.y)/(src.scale??1);
        if(run>.25 && run<1.6)heights.push(run);
      }
      if(heights.length===1)obj.dropLength=heights[0];
    }
  };
}

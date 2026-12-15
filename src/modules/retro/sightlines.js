const turn=Math.PI/180;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const round=v=>+v.toFixed(5);

// Intersect the rays to both edges of an upright sign with a parallel
// plane through the foreground lamp. Camera pitch, roll of the viewer
// and lens width do not change whether a ray crosses a vertical post.
function occlusion(eye,sign,post){
  const yaw=(sign.yaw??0)*turn,dx=Math.cos(yaw),dz=-Math.sin(yaw);
  const [w,h,d]=sign.size.map(v=>v*(sign.scale??1));
  const ax=sign.x-dz*d/2-eye.x,az=sign.z+dx*d/2-eye.z;
  const px=post.x-eye.x,pz=post.z-eye.z;
  const normal=az*dx-ax*dz;
  if(normal>-.55||-normal<.6*Math.hypot(ax,az))return;
  const t=(pz*dx-px*dz)/normal;
  if(t<.12||t>=.97)return;
  const base=(sign.y??0)-eye.y;
  const bottom=eye.y+t*base,top=bottom+t*h;
  const size=post.scale??1,y=post.y??0;
  if(bottom>y+size*(post.size?.[1]??post.height??5.25)||top<y+.05)return;
  const x=(px-t*ax)*dx+(pz-t*az)*dz;
  const span=t*w*.5+size*.09;
  if(Math.abs(x)>=span)return;
  return {x,span,dx,dz};
}

function clearance(plan,post,candidate){
  if(Math.abs(candidate.x)>180||Math.abs(candidate.z)>180)return false;
  const radius=.12*(post.scale??1);
  for(const a of plan.actors??[]){
    if(dist(candidate,a)<radius+.53*(a.scale??1))return false;
  }
  for(const obj of plan.items){
    if(obj===post||obj.def)continue;
    const footprint=obj.size?Math.hypot(obj.size[0],obj.size[2])/2:obj.radius??.61;
    for(let i=0;i<(obj.repeat??1);i++){
      const anchor=i?{x:obj.x+i*(obj.step?.[0]??0),z:obj.z+i*(obj.step?.[2]??0)}:obj;
      const after=dist(candidate,anchor);
      if(after<radius+footprint*(obj.scale??1)&&after<dist(post,anchor)-.005)return false;
    }
  }
  return true;
}

export function fitSightlines(plan){
  if(!plan.world||plan.snap===false||plan.hero!=null||plan.camera?.length!==6||
    plan.slide||plan.swing||!plan.items?.length||plan.items.some(p=>p.kind==='room'))return [];
  const [x,y,z,tx,,tz]=plan.camera,eye={x,y,z};
  const fixed=row=>row.def||row.repeat>1||row.pitch||row.roll||row.group||row.fixed||row.fit===false;
  const signs=plan.items.filter(s=>s.kind==='sign'&&s.size&&!fixed(s)&&(s.finish?.text||s.label)&&
    (tx-x)*(s.x-x)+(tz-z)*(s.z-z)>0);
  if(!signs.length)return [];
  const changes=[];
  for(const [item,post] of plan.items.entries()){
    if(post.kind!=='lamp'||fixed(post)||post.label||post.y>1.8||post.indoor)continue;
    for(const s of signs){
      const o=occlusion(eye,s,post);
      if(!o)continue;
      const moves=[o.span+.06-o.x,-o.span-.06-o.x].sort((a,b)=>Math.abs(a)-Math.abs(b));
      for(const delta of moves){
        if(Math.abs(delta)>Math.min(.67,.63*(post.scale??1)))break;
        const p={...post,x:round(post.x+o.dx*delta),z:round(post.z+o.dz*delta)};
        if(!clearance(plan,post,p)||signs.some(sign=>occlusion(eye,sign,p)))continue;
        changes.push({kind:'sightline',item,support:plan.items.indexOf(s),distance:round(dist(post,p))});
        Object.assign(post,p);
        break;
      }
    }
  }
  return changes;
}

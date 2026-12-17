import { primitiveSize } from '../retro/solid-fields.js';
import { validatedPlan } from '../retro/plan-file.js';

// Dimensions are in metres. Only make a proposal for ground-based structures
// on dry, flat terrain. A submerged ruin and a floating island can be deliberate.
const floorKinds=new Set(['arch','column','shelf','table','bench','chair','counter','plinth','steps','brazier','candelabra','apartment','cylinder']);
const centered=new Set(['box','cylinder','sphere','cone','cloth']);
const free=o=>!o.def&&!o.group&&!o.fixed&&o.fit!==false&&!o.around&&!o.mirror&&!o.pitch&&!o.roll&&!o.scatter&&!(o.repeat>1);
function extent(o,i){
  let dimensions=primitiveSize(o);
  if(o.kind==='lathe'&&o.profile?.length){
    const d=2*Math.max(...o.profile.map(p=>p[0]));
    dimensions=[d,Math.max(...o.profile.map(p=>p[1])),d];
  }
  const [w,h,d]=dimensions.map(n=>n*(o.scale??1));
  const y=(o.y??0)-(centered.has(o.kind)?h*.5:0);
  const a=(o.yaw??0)*Math.PI/180;
  const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  return {o,i,y,top:y+h,h,w:(w*c+d*s)/2,d:(d*c+w*s)/2};
}
function overlaps(a,b,extra=0){
  return Math.abs(a.o.x-b.o.x)<a.w+b.w+extra && Math.abs(a.o.z-b.o.z)<a.d+b.d+extra;
}
const touching=(a,b)=>a!==b&&Math.abs(a.top-b.y)<.002&&overlaps(a,b);

export function footingProposal(plan){
  const args=plan?.args;
  if(plan?.command!=='compose_set'||!args?.items?.length||args.snap===false||
    ['water','none'].includes(args.ground)||args.swing||args.slide||args.paths?.length||args.defs)return;
  const rows=args.items.map(extent);
  const shifts=new Map();
  let buried=0,floating=0;
  for(const a of rows){
    if(!free(a.o)||!floorKinds.has(a.o.kind)||(a.o.kind==='apartment'&&!a.o.size))continue;
    const below=a.y<-.12&&a.y<-.46*a.h;
    const above=a.y>.33&&a.y<=Math.min(a.h*(a.o.kind==='shelf'?1.5:.62),3.8)&&a.o.kind!=='cylinder';
    if(!below&&!above)continue;
    if(rows.some(b=>touching(b,a)))continue;
    if(above&&rows.some(b=>b!==a&&!['banner','cloth','patch'].includes(b.o.kind)&&b.y<a.y&&b.top>.11&&overlaps(a,b,.055)))continue;
    // Keep objects stacked on the moving support together. An object touching
    // two independent surfaces, or a locked group, is too ambiguous.
    const stack=new Set([a]);
    let safe=true;
    for(const base of stack)for(const child of rows){
      if(!touching(base,child)||stack.has(child))continue;
      if(!free(child.o)||rows.some(other=>other!==base&&touching(other,child))){
        safe=false;break;
      }
      stack.add(child);
    }
    if(!safe)continue;
    for(const b of stack)shifts.set(b.i,-a.y);
    if(below)buried++;else floating++;
  }
  if(!shifts.size)return;
  const items=args.items.map((row,i)=>shifts.has(i)?{...row,y:Math.round(((row.y??0)+shifts.get(i))*1e7)/1e7}:row);
  const labels=[buried&&(buried===1?'1 base enterrada':buried+' bases enterradas'),
    floating&&(floating===1?'1 base sin apoyo':floating+' bases sin apoyo')].filter(Boolean);
  const ids=[...shifts.keys()].map(i=>i+1).sort((a,b)=>a-b);
  try{
    const result=validatedPlan({command:plan.command,args:{...args,items}});
    return {plan:result,ids,description:labels.join(' y ')+'. Solo cambia la altura de '+(ids.length===1?'la pieza '+ids[0]:
      'las piezas '+ids.join(', '))+'.'};
  }catch{return;}
}

// A suspended lamp or a sign can be intentional. Only offer a separate
// reversible edit, never a rewrite during import. The new turned posts
// are ordinary scene rows, with all original indices and positions intact.
function freestandingRows(items){
  const rows=[];
  for(const [i,o] of items.entries()){
    if(o.def||o.group||o.kind==='copy'||o.around||o.pitch||o.roll||o.scatter||o.mirror)return;
    const count=o.repeat??1;
    if(count>1&&!o.step)return;
    const stride=o.step??[0,0];
    for(let n=0;n<count;n++){
      if(rows.length>=240)return;
      const obj=!n?o:{...o,x:o.x+n*stride[0],z:o.z+n*stride.at(-1),
        y:(o.y??0)+(stride.length===3?n*stride[1]:0)};
      rows.push(extent(obj,i));
    }
  }
  return rows;
}

function pedestal(a,x,z,r){
  const h=a.y,lip=Math.min(.115,h*.18);
  const wood=a.o.kind==='sign';
  const shaft=wood?.55:.35;
  const profile=[[1,0],[1,.28*lip],[.78,.41*lip],[.78,lip],[.58,lip*1.35],
    [shaft,lip*1.6],[shaft,h-lip*1.63],[.62,h-lip*1.2],[.62,h-lip*.7],[1,h-lip*.3],[1,h]]
    .map(([k,y])=>[+(k*r).toFixed(6),+y.toFixed(7)]);
  return {kind:'lathe',material:wood?'timber':'patina',x:+x.toFixed(7),z:+z.toFixed(7),profile};
}

export function postProposal(plan){
  const args=plan?.args;
  if(plan?.command!=='compose_set'||!args?.items?.length||args.snap===false||
      ['none','water'].includes(args.ground)||args.world?.horizon==='clouds'||
      args.slide||args.swing||args.paths?.length||args.defs)return;
  const actors=args.actors??[];
  if(actors.some(a=>a.scatter||a.around||a.repeat>1))return;
  const rows=freestandingRows(args.items);
  if(!rows)return;
  const ids=[],posts=[];
  for(const a of rows){
    const o=a.o;
    if(!free(o)||!['sign','lantern'].includes(o.kind)||a.y<.32||a.y>4.5)continue;
    const lamp=o.kind==='lantern';
    const [w,,d]=primitiveSize(o).map(n=>n*(o.scale??1));
    if(w>4.5||d>1.5||w<.085||d<.04)continue;
    // Leave wall fixtures, hanging lanterns, near contacts and any
    // supported board alone. A low obstacle can still leave room beside it.
    if(rows.some(b=>a!==b&&overlaps(a,b,.085)&&b.top>=a.y-.09&&
        b.y<=a.top+(lamp?1.1:.12)))continue;
    const r=Math.min(lamp?.143:.127,w*.48,a.y*.17,lamp?d*.48:d);
    const yaw=(o.yaw??0)*Math.PI/180;
    for(const t of lamp?[0]:[0,.13,-.13,.24,-.24]){
      const x=o.x+w*t*Math.cos(yaw),z=o.z-w*t*Math.sin(yaw);
      const column={o:{x,z},w:r,d:r};
      if(rows.some(b=>a!==b&&b.top>.035&&b.y<a.y&&overlaps(column,b,.06))||
          posts.some(p=>overlaps(column,extent(p,0),.06))||
          actors.some(p=>Math.hypot((p.x??0)-x,(p.z??0)-z)<.46*(p.scale??1)+r))continue;
      posts.push(pedestal(a,x,z,r));
      ids.push(a.i+1);
      break;
    }
    if(posts.length===6)break;
  }
  if(!posts.length)return;
  try{
    const result=validatedPlan({command:plan.command,args:{...args,items:[...args.items,...posts]}});
    return {type:'posts',plan:result,ids,description:(posts.length===1?'Posible pieza sin soporte · ':'Posibles piezas sin soporte · ')+
      ids.join(', ')+'. Se conservan las posiciones.'};
  }catch{return;}
}

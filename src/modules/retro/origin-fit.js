import { partsByName, targetPath } from './assembly.js';

const axes=['x','y','z'];
const single=row=>row.fit!==false&&!row.fixed&&!row.fill&&!row.scatter&&!row.step&&!row.around&&
  (row.repeat??1)===1&&row.y!=null;
const vector=p=>axes.map(axis=>p[axis]);
const minus=(p,i,base)=>+(p-base[i]).toFixed(8);

// Some plans specify the same translation on the assembly and its members.
// An exact coincidence on all three axes and a tight cluster far from local
// zero are required. No inference for shared definitions, joints or grips.
export function fitOrigins(plan){
  const fits=[];
  if(!plan.world||plan.snap===false||!plan.items?.length||plan.swing)return fits;
  const rows=plan.items,defs=partsByName(rows);
  const copies=rows.filter(row=>row.kind==='copy');
  if(!copies.length||(plan.slide&&typeof plan.slide.part!=='string'))return fits;
  const held=new Set(plan.actors?.flatMap(a=>a.attach?.map(pin=>pin.of)??[]));
  for(const row of rows)if(row.fill)held.add(row.fill.of);
  const targets=plan.actors?.flatMap(a=>Object.values(a.targets??{}))??[];
  const linked=new Set(targets.filter(t=>typeof t==='string').map(t=>targetPath(rows,t)?.[0]));
  const slide=plan.slide&&targetPath(rows,plan.slide.part);
  for(const copy of copies){
    if(copy.def||!single(copy)||copy.yaw||copy.pitch||copy.roll||copy.mirror||(copy.scale??1)!==1||
       held.has(copy.of)||linked.has(copy)||copies.some(o=>o!==copy&&o.of===copy.of)||
       (slide?.[0]===copy&&slide.length>1))continue;
    const source=defs.get(copy.of);
    if(!source||source.length<2||source.some(o=>!single(o)||o.kind==='copy'))continue;
    const base=vector(copy);
    const horizontal=Math.hypot(copy.x,copy.z);
    if(Math.abs(copy.y)<.8||horizontal<(source.length>=3?.25:.8)||
       !source.some(o=>axes.every(axis=>o[axis]===copy[axis])))continue;
    const limit=Math.min(3,Math.hypot(...base)*.46);
    const local=point=>point.map((p,i)=>minus(p,i,base));
    if(source.some(o=>Math.hypot(...local(vector(o)))>limit||
       (o.end&&Math.hypot(...local(o.end))>limit)))continue;
    for(const o of source){
      [o.x,o.y,o.z]=local(vector(o));
      if(o.end)o.end=local(o.end);
    }
    fits.push({kind:'origin',item:rows.indexOf(copy),count:source.length});
  }
  return fits;
}

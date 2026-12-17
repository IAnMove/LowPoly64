import { pivotContact } from '../objects/object-clearance.js';
import { withObject } from '../objects/object-report.js';
import { compileObject } from '../objects/object-design.js';
import { assembleDirect } from './direct-program.js';
import { regression } from './direct-fit.js';

const single=p=>p?.size && !p.mirror && !p.repeat && !p.radial;
const byName=parts=>new Map(parts.map(p=>[p.name,p]));
const sides=[['left','right'],['bottom','top'],['back','front']];
const plane=[[2,1],[0,2],[0,1]];

// A revision can replace a mounted part with an absolute position, leaving
// a small gap. Use its previous support only. Project onto its actual mesh
// from the one unambiguous side, keeping both coordinates in the face plane.
function projectedMount(child,support) {
  const offset=child.center.map((v,i)=>v-support.center[i]);
  const outside=offset.map((v,i)=>Math.abs(v)>support.size[i]/2?i:-1).filter(i=>i>=0);
  if (outside.length!==1) return;
  const axis=outside[0], side=sides[axis][offset[axis]>0?1:0];
  const align=[];
  for (const i of plane[axis]) {
    const free=(support.size[i]-child.size[i])/2;
    if (free<=0 || Math.abs(offset[i])>free) return;
    align.push(+(offset[i]/free).toFixed(6));
  }
  return side+'('+support.name+','+align.join(',')+') | surface()';
}

// When both copies used to be mounted on a pair, the revision may have
// placed them just outside it. Require two independently measured,
// reflected gaps to the same previous support. This works even if a link
// or other descendants make the detached cluster much larger than the cap.
function pairedContacts(previous,plan,earlier,now) {
  const contacts=new Map();
  if (previous.design.motion || plan.design.motion) return contacts;
  const pair=p=>p?.size && p.mirror==='x' && !p.radial && !p.repeat;
  const free=p=>pair(p) && p.at && !p.attach && !p.mirrorAbout && p.at[0];
  const candidates=[];
  for (const {part:id,code,count} of plan.warnings) {
    if (code!=='DISCONNECTED' || count!==2 || previous.warnings?.some(q=>q.part===id)) continue;
    const before=earlier.get(id), ref=before?.attach, part=now.get(id);
    if (!ref || ref.gap || ref.pin || ref.self || !pair(before) || !free(part) ||
        before.shape!==part.shape || before.mirrorAbout!==ref.to) continue;
    const parent=now.get(ref.to), old=earlier.get(ref.to);
    if (!free(parent) || !pair(old) || old.shape!==parent.shape) continue;
    candidates.push([part,parent]);
  }
  if (!candidates.length || candidates.length>8) return contacts;
  withObject(plan.design,'compile',({rows})=>{
    const budget={pairs:120000}, byID=new Map(rows.map(row=>[row.part.name,row.children]));
    for (const [part,parent] of candidates) {
      const pair=byID.get(part.name), support=byID.get(parent.name);
      if (pair.length!==2 || support.length!==2) continue;
      const i=part.at[0]*parent.at[0]>0?0:1;
      const limit=Math.min(.025,.15*Math.min(...part.size,...parent.size));
      const shifts=pair.map((child,j)=>{
        const hit=pivotContact(child,support[j===0?i:1-i],budget);
        if (!hit || hit.gap>limit) return;
        return hit.direction.multiplyScalar(Math.min(limit,hit.gap+Math.min(.0004,hit.inside*.03)));
      });
      const [a,b]=shifts;
      if (!a || !b || Math.hypot(a.x+b.x,a.y-b.y,a.z-b.z)>.0001) continue;
      contacts.set(part.name,{parent:parent.name,shift:a.toArray().map(n=>+n.toFixed(6))});
    }
  });
  return contacts;
}

export function reconnectReview(previous,plan,adjustments=[]) {
  if (!previous?.design || !plan.design || !plan.unattached?.meshes || plan.design.modules?.length) return plan;
  const loose=new Set(plan.warnings.filter(({code,offset})=>
    code==='MESH_GAP' && offset && Math.hypot(...offset)<=.08).map(i=>i.part));
  const earlier=byName(previous.design.parts), now=byName(plan.design.parts);
  const pairs=pairedContacts(previous,plan,earlier,now);
  if (!loose.size && !pairs.size) return plan;
  const layout=byName(compileObject(plan.design).layout), candidates=[];
  const edited=plan.program.split('\n').map(line=>{
    const id=line.match(/^\s*([a-zA-Z][\w-]{0,47})\s*=/)?.[1];
    if (/\bmove\s*\(|\/\//.test(line) || line.match(/\|\s*at\s*\(/g)?.length!==1) return line;
    if (pairs.has(id)) {
      const {parent,shift}=pairs.get(id);
      candidates.push([id,parent,2]);
      return line+' | move('+shift.join(',')+')';
    }
    if (!loose.has(id)) return line;
    const before=earlier.get(id), part=now.get(id), ref=before?.attach;
    if (!ref || ref.gap || ref.pin || ref.self || ref.tip || !single(part) || !part.at || part.attach ||
        part.shape!==before.shape || !part.shape || layout.get(id).pieces!==1) return line;
    const parent=now.get(ref.to);
    if (!single(parent) || layout.get(ref.to).pieces!==1 ||
        JSON.stringify(earlier.get(ref.to))!==JSON.stringify(parent)) return line;
    const mount=projectedMount(layout.get(id),layout.get(ref.to));
    if (!mount) return line;
    candidates.push([id,ref.to]);
    return line.replace(/\|\s*at\s*\([^()]*\)/,'| '+mount);
  });
  if (!candidates.length || candidates.length>8) return plan;
  const changes=[];
  let next;
  try {
    next=assembleDirect({name:plan.design.name,program:edited.join('\n')},plan.figure,changes);
  } catch (error) {
    if (error.cause?.code==='INVALID_OBJECT_RECIPE' || error.code==='INVALID_OBJECT_RECIPE') return plan;
    throw error;
  }
  if ((next.unattached?.meshes ?? 0)>=plan.unattached.meshes || regression(plan,next)) return plan;
  const fitted=byName(compileObject(next.design).layout);
  for (const [id,,count=1] of candidates) {
    const before=layout.get(id), after=fitted.get(id);
    if (!after || after.pieces!==count || next.warnings.some(w=>w.part===id)) return plan;
    const distance=Math.hypot(...before.center.map((v,i)=>v-after.center[i]))+
      (count===2?Math.hypot(...before.size.map((v,i)=>(v-after.size[i])/2)):0);
    if (distance>Math.min(.12,.5*Math.min(...before.size))) return plan;
  }
  adjustments.push(...candidates.map(([id,parent,count])=>id+' · recuperado el contacto con '+parent+
    (count?' en ambas copias':'')),...changes);
  return {...next,changes:[...new Set([...plan.changes,...next.changes,...candidates.map(([id])=>id)])],
    original:plan.design,originalProgram:plan.program,appliedOnInsert:true};
}

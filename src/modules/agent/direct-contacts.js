import { pivotContact } from '../objects/object-clearance.js';
import { unchangedOutside } from '../objects/object-fix.js';
import { withObject } from '../objects/object-report.js';
import { supportRefs } from './direct-support.js';
import { workshopVector } from './direct-appearance.js';

const normal={left:[0,-1],right:[0,1],bottom:[1,-1],top:[1,1],back:[2,-1],front:[2,1]};
const gapOp=/\s*\|\s*gap\s*\(\s*([+\d.]+)\s*\)/;

// A deliberate gap is a constraint, never an automatic repair. Only offer
// this operation inside the local join tool, and only for an isolated leaf.
// Removing gap() alone does not seat a rotated part on a curved surface.
export function contactOptions({design},lines) {
  const options=new Map();
  if(design.modules?.length || !design.parts.some(p=>p.attach?.gap>0))return options;
  const linesFor=new Map(),fixed=new Set();
  for(const line of lines) {
    const eq=line.indexOf('=');
    if(eq<0)continue;
    linesFor.set(line.slice(0,eq).trim(),line);
    for(const ref of supportRefs(line.slice(eq+1))??[])fixed.add(ref.name);
  }
  const driven=new Set();
  for(const drive of [design.motion,...(design.motion?.followers??[])]) {
    if(drive){driven.add(drive.target);fixed.add(drive.pivot);}
  }
  withObject(design,'inspect',({rows,baseCenter})=>{
    const budget={pairs:160000};
    for(const {part,children} of rows) {
      const {name,attach:ref}=part;
      if(options.size>=8 || budget.pairs<=0)break;
      if(!(ref?.gap>0) || !part.size || fixed.has(name) || driven.has(name) || driven.has(ref.to) ||
          part.at || part.repeat || part.radial ||
          (part.mirror && (part.mirror!=='x'||part.mirrorAbout!==ref.to)) ||
          Object.keys(ref).some(k=>!['face','to','align','gap','surface'].includes(k)))continue;
      const parent=rows.find(row=>row.part.name===ref.to),line=linesFor.get(name);
      if(!parent?.part.size || parent.children.length!==1 || !normal[ref.face] ||
          !line || Number(line.match(gapOp)?.[1])!==ref.gap)continue;
      const [axis,sign]=normal[ref.face];
      const hits=children.map(c=>pivotContact(c,parent.children[0],budget));
      if(!hits.length || hits.length>2 || hits.some(hit=>!hit || hit.gap>ref.gap+.08) ||
         hits[0].direction.getComponent(axis)*sign>-.65)continue;
      // The least translation is the measured segment between the nearest
      // triangles. Both copies must independently corroborate a reflection.
      const shifts=hits.map(hit=>hit.direction.clone().multiplyScalar(hit.gap).toArray());
      const [a,b]=shifts;
      if(b && Math.hypot(a[0]+b[0],a[1]-b[1],a[2]-b[2])>.00001)continue;
      const extra=a.slice();
      extra[axis]+=sign*ref.gap;
      const op=extra.some(x=>Math.abs(x)>1e-6)?' | move('+workshopVector(extra.map(v=>+v.toFixed(7)))+')':'';
      const next=line.replace(gapOp,'').trimEnd()+op;
      options.set(name,{name,line:next,shifts,origin:baseCenter,declared:ref.gap,measured:hits[0].gap,
        a:b?name+'@1':name,b:ref.to});
    }
  });
  return options;
}

// Validate the final positions after recompilation, including world-space
// transforms of all other meshes and animation pivots. A failed measurement
// must never be treated as a successful contact.
export function seated(before,after,{name,shifts}) {
  return withObject(before,'inspect',old=>withObject(after,'inspect',current=>{
    if(!unchangedOutside(old,current,new Set([name])))return false;
    const find=ctx=>ctx.rows.find(r=>r.part.name===name);
    const a=find(old),b=find(current);
    if(!a || !b || b.part.attach?.gap || b.children.length!==shifts.length)return false;
    return a.children.every((node,i)=>{
      const x=node.children[0],y=b.children[i].children[0];
      return JSON.stringify(x.userData.geometryParams)===JSON.stringify(y.userData.geometryParams) &&
        x.matrixWorld.elements.every((v,k)=>Math.abs(y.matrixWorld.elements[k]-v-(shifts[i][k-12]??0))<.00002);
    });
  }))===true;
}

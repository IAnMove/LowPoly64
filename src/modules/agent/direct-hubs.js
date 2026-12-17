import { copyCount } from '../objects/object-schema.js';

// Reuse only a single explicit rim placement. More complex constructions
// (e.g. intentional offsets or a second mirror) require the full statement.
const circle=/^around\(\s*([a-zA-Z][\w-]{0,47})\s*,\s*(\d+)\s*(?:,\s*([xyz])\s*)?\)$/;
const short=/^\|\s*around\(\s*([a-zA-Z][\w-]{0,47})\s*\)$/;
const assignment=/^\s*([a-zA-Z][\w-]{0,47})\s*=/;

function series(line) {
  const ops=line.split('|').map(op=>op.trim());
  const i=ops.findIndex(op=>circle.test(op));
  if (i<1 || ops.some((op,j)=>j>0 && j!==i && !/^(?:paint|rotate|scale|print)\([^()|]+\)$/.test(op))) return;
  const [,pivot,count,axis='z']=circle.exec(ops[i]);
  return {ops,i,pivot,count:+count,axis};
}

// This shorthand exists only for a patch. The editor always receives
// an ordinary around(parent,count,axis) instruction, with no new format.
export function reanchorSeries(line,modifier) {
  const target=short.exec(modifier)?.[1];
  if (!target) return;
  const entry=series(line);
  if (!entry) throw Error('Para cambiar de centro elige una serie simple con around.');
  const {ops,i,count,axis}=entry;
  ops[i]='around('+target+','+count+','+axis+')';
  return ops.join(' | ');
}

export function radialOptions(plan,source) {
  const groups=new Map(), tips=[];
  if (!plan?.design || !source?.program || !source.program.includes('around(')) return {groups,tips};
  const parts=new Map(plan.design.parts.map(p=>[p.name,p]));
  for (const line of source.program.split('\n')) {
    if (!line.includes('around(')) continue;
    const name=assignment.exec(line)?.[1], part=parts.get(name);
    const group=series(line);
    if (!group || !part?.radial || group.pivot!==part.attach?.to || group.pivot!==part.radial.pivot ||
        group.axis!==part.radial.axis || group.count!==copyCount(part)) continue;
    groups.set(name,line);
    // A long axle with a cap offers a second useful mount. This is an
    // option, never evidence that a mid-shaft ring is an error.
    const parent=parts.get(group.pivot);
    if (tips.length>=4 || !parent?.size || copyCount(parent)!==1 ||
        parent.size[1]<2.5*Math.max(parent.size[0],parent.size[2])) continue;
    for (const end of parts.values()) {
      if (end.attach?.to!==parent.name || !end.attach.tip || !end.size || end.at ||
          end.attach.gap || copyCount(end)!==1 || Math.max(...end.size)>parent.size[1]*.5) continue;
      tips.push({name,center:parent.name,target:end.name,end:end.attach.face,
        edit:name+' | around('+end.name+')'});
      if (tips.length===4) break;
    }
  }
  return {groups,tips};
}

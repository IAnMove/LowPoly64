import { padDepth } from './drawing-rows.js';
import { withObject } from './object-report.js';

// A repeated ambiguity in XY drawings is to put the vertical position
// of the silhouette where its thickness should be. An isolated deep
// object is valid. Only consider several coplanar, painted outlines with
// distinct heights, anomalous depths and an invisible decorated layer.
export function depthTrial(original,hidden) {
  if(!hidden?.length||original.motion||original.modules)return;
  const rows=original.parts.filter(p=>p.inflate&&p.at&&p.marks?.length&&!p.rotation&&!p.attach);
  if(rows.length<4||new Set(rows.map(p=>p.at[2])).size!==1)return;
  const suspect=rows.filter(({at,size})=>Math.abs(size[2]-at[1])<=size[1]*.25);
  if(suspect.length<rows.length*.75)return;
  const deep=suspect.filter(({size:[x,y,d]})=>d>=Math.max(x,y));
  if(deep.length<4||new Set(deep.map(p=>p.size[2])).size<3||
      !deep.some(p=>hidden.includes(p.name)))return;
  const corrected=new Set(deep);
  const changes=[];
  const parts=original.parts.map(p=>{
    if(!corrected.has(p))return p;
    const cm=padDepth(p.outline.map(q=>q.map(v=>v*100)));
    changes.push({piece:p.name,fromCm:+(p.size[2]*100).toFixed(3),toCm:cm});
    return {...p,size:[p.size[0],p.size[1],cm/100]};
  });
  return {design:{...original,parts},changes};
}

// Compare complete assemblies, after all ordinary contact adjustments.
// A guess may only restore hidden paint. It may never hide a new piece,
// break an existing group, or trade the problem for a new overlap.
export function betterDepth(before,after,changes) {
  const prior=before.light?.report,next=after.light?.report;
  if(!prior||!next||!changes.some(c=>prior.hidden.includes(c.piece)&&
      !next.hidden.includes(c.piece)&&!next.partial.includes(c.piece)))return false;
  if(next.hidden.some(p=>!prior.hidden.includes(p)))return false;
  const groups=design=>withObject(design,'drawing',ctx=>ctx.report);
  const a=groups(before.design),b=groups(after.design);
  if(!a.islands||!b.islands)return false;
  const owner=[];
  b.islands.forEach((g,k)=>g.forEach(i=>{owner[i]=k;}));
  if(a.islands.some(g=>g.some(i=>owner[i]!==owner[g[0]])))return false;
  for(const id of ['coincident','enclosed','disconnected']){
    const count=r=>r.issues.find(i=>i.id===id)?.count??0;
    if(count(b)>count(a))return false;
  }
  return true;
}

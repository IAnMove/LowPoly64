// A named stroke may stand for several meshes. On an asymmetric revision
// keep each reflected half, even when the author reused the original ID.
// The only inferred edit is a rigid cap whose centre and attachment can
// both be located at the same end of a path. No part names are interpreted.
import { copyCount } from '../objects/object-schema.js';

function row(line) {
  if(typeof line!=='string'||line.length>1024)return;
  const [head,pattern]=line.split('|');
  const [name,color,kind,...points]=head.trim().split(/\s+/);
  if(!name||!color||!kind||!points.length)return;
  const mirror=name.endsWith('*'), id=mirror?name.slice(0,-1):name;
  const data=points.map(point=>point.split(',').map(Number));
  return {id,mirror,kind,color,data,pattern};
}
const flip=([x,y,z])=>[-x,y,z];
const dot=(a,b)=>a.slice(0,3).reduce((s,v,i)=>s+(v-b[i])**2,0);
const valid=(part,kind)=>part?.kind===kind && part.pattern===undefined &&
  part.data.length>=2 && part.data.every(n=>n.length===4 && n.every(Number.isFinite) && n[3]>0);
function solid(part) {
  if(!['box','ball','cyl'].includes(part?.kind)||part.pattern!==undefined)return;
  const n=part.data.flat();
  if(n.length!==6||!n.every(Number.isFinite)||n.slice(3).some(x=>x<=0))return;
  return {center:n.slice(0,3),size:n.slice(3)};
}
function holds(cap,point) {
  // Inscribed ellipsoid, also safe for a bevelled block.
  return cap.center.reduce((s,n,i)=>s+(2*(n-point[i])/cap.size[i])**2,0)<=1;
}
function pairedCap(old,part,links){
  const before=solid(old), after=solid(part);
  if(!before||!after||before.center[0]*after.center[0]<=0)return;
  const options=[];
  for(const [a,b,c] of links){
    if(![a,b,c].every(path=>valid(path,'path')))continue;
    for(const k of [0,-1]){
      const p=a.data.at(k), q=b.data.at(k), r=c.data.at(k);
      if(!holds(before,p)||!holds(after,q)||q[0]*r[0]>=0)continue;
      // Preserve the offset from the old mirrored endpoint.
      const offset=flip(before.center).map((v,i)=>v-flip(p)[i]);
      const center=offset.map((v,i)=>+(r[i]+v).toFixed(4));
      if(holds({center,size:before.size},r))options.push({center,size:before.size,path:c.id});
    }
  }
  if(options.length===1)return options[0];
}
function counterpart(old,part,fresh) {
  const matches=fresh.filter(q=>!q.mirror && q.kind===part.kind && q.color===part.color);
  if(!matches.length)return;
  if(!valid(old,'path')||!valid(part,'path'))return matches.length===1?matches[0]:undefined;
  const near=matches.filter(q=>valid(q,'path') && [0,-1].some(k=>{
    const ref=old.data.at(k),joint=part.data.at(k),peer=q.data.at(k);
    return dot(joint,ref)<=ref[3]**2 && dot(peer,flip(ref))<=ref[3]**2;
  }));
  return near.length===1?near[0]:undefined;
}
export function preservePairs(source,next,changes){
  const originals=source.draw.map(row).filter(Boolean);
  if(!originals.some(p=>p.mirror))return next;
  if(!Array.isArray(next.draw)||next.draw.length>96)throw Error('Revisa el número de trazos.');
  const drawn=next.draw.map(row).filter(Boolean);
  const oldNames=new Set(originals.map(p=>p.id));
  const parts=new Map(drawn.map(p=>[p.id,p]));
  const fresh=new Set(drawn.filter(p=>!oldNames.has(p.id)));
  const waiting=[],links=[];
  for(const old of originals){
    const part=parts.get(old.id);
    if(!old.mirror||!part||part.mirror)continue;
    const peer=counterpart(old,part,[...fresh]);
    if(peer){
      fresh.delete(peer);
      links.push([old,part,peer]);
    }else waiting.push([old,part]);
  }
  const lines=[...next.draw];
  for(const [old,part] of waiting){
    const cap=pairedCap(old,part,links);
    if(!cap)throw Error('La revisión retira una copia de «'+old.id+'». Mantén el asterisco o dibuja las dos mitades.');
    let n=1,name;
    do {name=old.id.slice(0,38)+'_copy'+n++;}while(parts.has(name)||oldNames.has(name));
    lines.push([name,old.color,old.kind,cap.center.join(','),cap.size.join(',')].join(' '));
    parts.set(name,old);
    changes.push('Copia conservada · '+old.id+' → '+name+' en el extremo de '+cap.path);
  }
  return waiting.length?{...next,draw:lines}:next;
}

// Check actual multiplicity after de-duplication, not just syntax.
export function checkDrawingCopies(before,after){
  const count=parts=>parts.reduce((n,p)=>n+copyCount(p),0);
  const kept=new Map(after.map(p=>[p.name,p]));
  const smaller=before.find(p=>{
    const q=kept.get(p.name);
    if(!q)return true;
    const repeat=s=>copyCount(s)/(s.mirror?2:1);
    return repeat(q)<repeat(p);
  });
  if(smaller||count(after)<count(before))throw Error('Se perderían copias protegidas'+
    (smaller?' de «'+smaller.name+'»':'')+'. Revisa las repeticiones antes de aplicar el cambio.');
}

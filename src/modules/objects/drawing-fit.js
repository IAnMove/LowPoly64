import { Vector3 } from 'three';
import { islandDistance, lowerBound } from './object-clearance.js';
import { unchangedOutside } from './object-fix.js';
import { withObject } from './object-report.js';

// Only used for a single free drawing. The ordinary workshop, sets and
// intentional clearances retain the author's layout. Geometry alone drives
// the fit: the name and material of a part never select an operation.
function clusters({rows,report,baseCenter}) {
  const members=rows.flatMap(row=>row.children.map((node,k)=>({
    node,row,box:row.boxes[k],sign:Math.sign(row.boxes[k].getCenter(new Vector3()).x+baseCenter[0]),
  })));
  const parent=rows.map((_,i)=>i);
  const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]));
  const join=(i,j)=>{parent[root(i)]=root(j);};
  // Both halves of a mirrored part and all their connected decoration
  // have to move as one. A relief inherits its support's translation.
  for(const [first,...rest] of report.islands)
    for(const i of rest)join(members[i].row.i,members[first].row.i);
  const byName=new Map(rows.map(({part,i})=>[part.name,i]));
  for(const {part,i} of rows){
    const support=byName.get(part.on??part.attach?.to);
    if(support!=null)join(i,support);
    if(part.radial?.pivot)join(i,byName.get(part.radial.pivot));
  }
  const groups=new Map();
  for(const item of members){
    const index=root(item.row.i);
    if(!groups.has(index))groups.set(index,{members:[],rows:new Set(),weight:0});
    const group=groups.get(index);
    group.members.push(item);
    group.rows.add(item.row);
    const {x,y,z}=item.box.getSize(new Vector3());
    group.weight+=x*y*z;
  }
  return [...groups.values()].sort((a,b)=>b.weight-a.weight);
}

function proposals(ctx,limit,budget,travel) {
  const groups=clusters(ctx), distance=islandDistance(budget);
  const candidates=[];
  // Prefer joining a lightweight group to a heavier one. No group can
  // serve as a stationary target and also move in the same pass.
  for(const [i,group] of groups.entries()){
    if(!i || budget.pairs<=0 || group.members.some(m=>m.row.part.radial))continue;
    const pairs=[];
    for(const target of groups.slice(0,i))
      for(const a of group.members)for(const b of target.members){
        const min=lowerBound(a.box,b.box);
        if(min<limit*limit)pairs.push({a,b,target,min});
      }
    pairs.sort((a,b)=>a.min-b.min);
    let chosen, best=limit;
    for(const {a,b,target,min} of pairs){
      if(min>=best*best)break;
      const shift=distance(a.node,b.node,best);
      if(budget.pairs<=0)break;
      if(!shift)continue;
      best=shift.length();
      chosen={a,b,target,shift,group};
    }
    if(!chosen||budget.pairs<=0||best<1e-5)continue;
    const {shift,a}=chosen;
    const dual=group.members.every(m=>m.row.part.mirror==='x' && m.sign);
    // A centred mixed group must remain on the symmetry plane.
    if(!dual && group.members.some(m=>m.row.part.mirror)){
      if(Math.abs(shift.x)>1e-5)continue;
      shift.x=0;
    }
    const moves=new Map();
    shift.setLength(best+Math.min(.002,best*.05));
    for(const row of group.rows){
      const delta=shift.clone();
      if(dual)delta.x*=a.sign*group.members.find(m=>m.row===row).sign;
      moves.set(row,delta.toArray());
    }
    if([...moves].some(([{part},delta])=>(travel.get(part.name)??0)+Math.hypot(...delta)>limit))continue;
    candidates.push({...chosen,moves,best});
  }
  const active=new Set(),fixed=new Set(),batch=[];
  for(const item of candidates.sort((a,b)=>a.best-b.best)){
    if(active.has(item.target)||fixed.has(item.group))continue;
    active.add(item.group);
    fixed.add(item.target);
    batch.push(item);
  }
  return batch;
}

// A mirrored pair can straddle a slightly asymmetric support. Sliding both
// copies to the nearer surface may leave the opposite side hanging in air.
// Project a shared displacement onto the two measured contact planes, then
// subject it to the same full mesh and connectivity checks as any other fit.
function pairedFit(ctx,item,limit,budget,travel){
  const {group,target,a,shift}=item;
  if(!group.members.every(m=>m.row.part.mirror==='x'&&m.sign))return;
  const byNode=new Map(group.members.map(m=>[m.node,m]));
  const halves=ctx.report.islands.map(ids=>ids.map(i=>byNode.get(ctx.group.children[i])).filter(Boolean)).filter(g=>g.length);
  if(halves.length!==2)return;
  const other=halves.find(half=>!half.includes(a));
  if(!other||other.some(m=>m.sign===a.sign))return;
  const candidates=[];
  for(const from of other)for(const to of target.members){
    const lower=lowerBound(from.box,to.box);
    if(lower<limit*limit)candidates.push({from,to,lower});
  }
  const distance=islandDistance(budget);
  let nearest=limit,opposite;
  for(const {from,to,lower} of candidates.sort((a,b)=>a.lower-b.lower)){
    if(lower>=nearest*nearest)break;
    const d=distance(from.node,to.node,nearest);
    if(budget.pairs<=0)return;
    if(d){nearest=d.length();opposite=d;}
  }
  if(!opposite||nearest<1e-5)return;
  opposite.x*=-1;
  opposite.setLength(nearest+Math.min(.002,nearest*.05));
  const delta=shift.clone();
  for(let i=0;i<4;i++)for(const required of [opposite,shift]){
    const missing=1-delta.dot(required)/required.lengthSq();
    if(missing>0)delta.addScaledVector(required,missing);
  }
  const best=delta.length(),moves=new Map();
  if(best>limit||delta.distanceToSquared(shift)<1e-12)return;
  for(const row of group.rows){
    if(best+(travel.get(row.part.name)??0)>limit)return;
    const d=delta.clone();
    d.x*=a.sign*group.members.find(m=>m.row===row).sign;
    moves.set(row,d.toArray());
  }
  return apply(ctx,[{...item,moves,best}]);
}

function apply(ctx,batch) {
  const design=structuredClone(ctx.design),edited=new Set(),changes=[];
  design.origin??=[...ctx.baseCenter];
  for(const {moves,b,best} of batch){
    for(const [row,delta] of moves){
      const part=design.parts[row.i];
      edited.add(part.name);
      if(part.on||part.attach)continue;
      const move=p=>p.map((x,k)=>k<3?+(x+delta[k]).toFixed(7):x);
      if(part.path)part.path=part.path.map(move);
      else part.at=move(part.at??[0,0,0]);
      changes.push({piece:part.name,related:b.row.part.name,centimeters:+(best*100).toFixed(2),delta:move([0,0,0])});
    }
  }
  const check=withObject(design,'drawing',after=>{
    const islands=after.report.islands;
    if(!islands||islands.length>=ctx.report.islands.length||!unchangedOutside(ctx,after,edited))return;
    const owner=[];
    islands.forEach((nodes,i)=>nodes.forEach(n=>{owner[n]=i;}));
    if(ctx.report.islands.some(([first,...rest])=>rest.some(n=>owner[n]!==owner[first])))return;
    // Every proposed contact must be real after rebuilding, including the
    // far side of a pair. Never accept a newly buried or coincident detail.
    const index=node=>ctx.group.children.indexOf(node);
    for(const {group,target} of batch){
      const supports=new Set(target.members.map(m=>owner[index(m.node)]));
      if(group.members.some(m=>!supports.has(owner[index(m.node)])))return;
    }
    for(const id of ['coincident','enclosed','disconnected']){
      const count=r=>r.issues.find(i=>i.id===id)?.count??0;
      if(count(after.report)>count(ctx.report))return;
    }
    return {design,changes,remaining:islands.length};
  });
  return check?.design?check:undefined;
}

export function fitDrawing(design) {
  if(design.modules || design.motion || design.parts.some(p=>p.mirrorAbout||
    p.mirror&&p.mirror!=='x'||p.attach?.gap||p.use||p.from||p.shape==='band'))return;
  const travel=new Map(),changes=[],budget={pairs:1200000};
  let limit;
  for(let pass=0;pass<5&&budget.pairs>0;pass++){
    const fit=withObject(design,'drawing',ctx=>{
      if(!ctx.report.islands||ctx.report.islands.length<2)return;
      // Only a badly fragmented single prop gets a larger allowance.
      // Separate sets and declared clearances skip this pass entirely.
      const fragmented=ctx.report.islands.length>=6&&ctx.report.islands.length>ctx.rows.length*.2;
      limit??=Math.min(fragmented ? .24 : .16,(fragmented ? .16 : .075)*Math.max(...ctx.report.size));
      const batch=proposals(ctx,limit,budget,travel);
      if(!batch.length)return;
      const fitted=apply(ctx,batch);
      if(fitted)return fitted;
      // A failed asymmetric edit must not block an independent safe one.
      const attempts=batch.slice(0,3);
      if(batch.length>1)for(const item of attempts){
        const single=apply(ctx,[item]);
        if(single)return single;
      }
      for(const item of attempts){
        if(budget.pairs<=0)break;
        const paired=pairedFit(ctx,item,limit,budget,travel);
        if(paired)return paired;
      }
    });
    if(!fit?.design)break;
    design=fit.design;
    for(const c of fit.changes){
      travel.set(c.piece,(travel.get(c.piece)??0)+Math.hypot(...c.delta));
      changes.push(c);
    }
    if(fit.remaining===1)break;
  }
  if(changes.length)return {design,changes};
}

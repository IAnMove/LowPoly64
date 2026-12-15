import { Vector3 } from 'three';
import { beam, itemBasis } from './targets.js';
import { targetPath } from './assembly.js';
import { checkSolid } from './solid-fields.js';

const axes=['x','y','z'];
const xyz=row=>new Vector3(row.x,row.y??0,row.z);
const round=n=>+n.toFixed(7);

function plate(row,index){
  if(!['box','cylinder'].includes(row.kind)||!row.size||row.repeat>1||row.opening||row.wall)return;
  const half=row.size.map(n=>n*(row.scale??1)/2);
  const normal=row.kind==='cylinder'?1:half.indexOf(Math.min(...half));
  const others=[(normal+1)%3,(normal+2)%3];
  const width=Math.min(...others.map(i=>half[i]));
  if(half[normal]>width)return;
  const center=xyz(row);
  if(row.y==null)center.y=half[1];
  return {row,index,half,normal,others,width,center,inverse:itemBasis(row).invert()};
}

function match(plate,tip,direction,length,radius){
  const {center,inverse,half,normal,others,width}=plate;
  if(width<radius*1.35||width>radius*15)return;
  const dir=direction.clone().transformDirection(inverse);
  const rate=dir.getComponent(normal);
  if(Math.abs(rate)<.85)return;
  const local=tip.clone().sub(center).applyMatrix4(inverse);
  const travel=(-Math.sign(rate)*half[normal]-local.getComponent(normal))/rate;
  if(travel<0||travel>Math.min(.102,radius*3.1,length*.3))return;
  const hit=local.addScaledVector(dir,travel);
  const offset=Math.hypot(...others.map(i=>hit.getComponent(i)));
  if(offset>Math.min(width*.52,radius*1.48)||offset+radius/Math.abs(rate)>width)return;
  // Account for the tilted end rim. Do not advance a rod already touching
  // a plate. Stop just inside the face to avoid coincident triangles.
  const gap=travel*Math.abs(rate)-radius*Math.sqrt(Math.max(0,1-rate*rate));
  return {plate,gap,distance:travel+Math.min(radius*.14,half[normal]*.32)};
}

// Extend only the free end. Never lower the plate, move an assembly,
// deform a curved profile, or change the midpoint of a named grip.
export function fitRods(plan){
  const changes=[],rows=plan.items??[];
  if(plan.snap===false||!rows.length)return changes;
  const plates=rows.map(plate).filter(Boolean);
  if(!plates.length)return changes;
  const grips=new Set();
  for(const a of plan.actors??[])for(const goal of Object.values(a.targets??{})){
    if(typeof goal==='string')grips.add(targetPath(rows,goal)?.at(-1));
  }
  for(const [index,row] of rows.entries()){
    if(row.fit===false||row.repeat>1||grips.has(row)||((plan.swing||plan.slide)&&row.def))continue;
    const pipe=row.kind==='pipe';
    if(row.standoff||(pipe?row.profile?.length!==2:row.kind!=='beam'))continue;
    const scale=row.scale??1,radius=(row.radius??.04)*scale;
    const matrix=itemBasis(row).scale(new Vector3(scale,scale,scale)).setPosition(xyz(row));
    let ends;
    if(pipe)ends=row.profile.map(p=>new Vector3(...p).applyMatrix4(matrix));
    else{
      const {start,delta}=beam(row);
      ends=[start,start.clone().add(delta)];
    }
    const length=ends[0].distanceTo(ends[1]);
    if(length<radius*3)continue;
    const candidates=plates.filter(c=>c.row.def===row.def&&c.row.group===row.group);
    const next=ends.map(p=>p.clone()),edits=[];
    for(const [end,tip] of ends.entries()){
      const dir=tip.clone().sub(ends[1-end]).normalize();
      const hits=candidates.map(p=>match(p,tip,dir,length,radius)).filter(Boolean);
      if(hits.length!==1)continue;
      const {plate:cap,gap,distance}=hits[0];
      if(cap.row.fit===false||gap<.001||gap>.08)continue;
      next[end].addScaledVector(dir,distance);
      edits.push({kind:'joint',item:index,support:cap.index,end,gap:+gap.toFixed(5),distance:+distance.toFixed(5)});
    }
    if(!edits.length)continue;
    if(pipe){
      const inverse=matrix.invert();
      const profile=next.map((p,i)=>p.equals(ends[i])?row.profile[i]:p.applyMatrix4(inverse).toArray().map(round));
      if(profile.some(p=>p.some(n=>Math.abs(n)>55))||checkSolid({...row,profile}))continue;
      row.profile=profile;
    }else{
      const [a,b]=next;
      if(row.mirror)b.x=2*a.x-b.x;
      if([...a.toArray(),...b.toArray()].some(n=>Math.abs(n)>180))continue;
      if(!a.equals(ends[0]))for(const key of axes)row[key]=round(a[key]);
      if(row.mirror||!b.equals(ends[1]))row.end=b.toArray().map(round);
    }
    changes.push(...edits);
  }
  return changes;
}

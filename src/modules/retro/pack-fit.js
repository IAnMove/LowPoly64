import { Box3, Matrix4, Vector3 } from 'three';
import { instance, partsByName } from './assembly.js';
import { bodyFit, packSize } from './body-fit.js';
import { copyAngles, itemBasis } from './targets.js';
import { blockMesh } from './block-mesh.js';
import { primitiveSize } from './solid-fields.js';
import { solidMesh } from './solid-mesh.js';

function copyFrame(row,at){
  const s=row.scale??1;
  return new Matrix4().makeRotationFromEuler(copyAngles(row))
    .scale(new Vector3(row.mirror?-s:s,s,s)).setPosition(...at);
}

function vertices(row,era){
  const {kind}=row;
  if(['lathe','extrude','ring','pipe'].includes(kind))return solidMesh(row,era).vertices;
  if(!['box','sphere','cylinder'].includes(kind))return;
  const [x,y,z]=primitiveSize(row).map(n=>n/2);
  if(kind==='box'){
    const mesh=blockMesh(row);
    if(mesh)return mesh.vertices;
    const corners=[];
    for(const a of [-x,x])for(const b of [-y,y])for(const c of [-z,z])corners.push([a,b,c]);
    return corners;
  }
  const sphere=kind==='sphere';
  const low=era==='ps1';
  const n=sphere?(low?7:10):Math.abs(row.roll??0)%180===90?12:10;
  const m=sphere?(low?4:7):1;
  const out=[];
  for(let i=0;i<n;i++)for(let j=0;j<=m;j++){
    const a=2*Math.PI*i/n,b=Math.PI*j/m;
    out.push(sphere?[-x*Math.cos(a)*Math.sin(b),y*Math.cos(b),z*Math.sin(a)*Math.sin(b)]:
      [x*Math.sin(a),j?y:-y,z*Math.cos(a)]);
  }
  return out;
}

// Express the whole carried definition in shoulder space, relative to the
// opening. Changes to scale, body shape, pose or heading do not move a
// shared definition. Unsupported or scattered groups keep their offsets.
function measure(defs,pin,era,size){
  const pieces=[],bounds=new Box3();
  let budget=320;
  function collect(name,parent,depth){
    const rows=defs.get(name);
    if(!rows||depth>5)return false;
    for(const source of rows){
      if(source.scatter||source.fit===false)return false;
      for(let i=0;i<(source.repeat??1);i++){
        if(--budget<0)return false;
        const row=instance(source,i);
        const {x,z,scale=1}=row;
        if(row.kind==='copy'){
          const m=parent.clone().multiply(copyFrame(row,[x,row.y??0,z]));
          if(!collect(row.of,m,depth+1))return false;
          continue;
        }
        const points=vertices(row,era);
        if(!points)return false;
        const centered=['box','sphere','cylinder'].includes(row.kind);
        const y=row.y??(centered?primitiveSize(row)[1]*scale/2:0);
        const m=parent.clone().multiply(itemBasis(row).scale(new Vector3(scale,scale,scale)).setPosition(x,y,z));
        let bottom=Infinity,top=-Infinity;
        for(const v of points){
          const p=new Vector3(...v).applyMatrix4(m);
          bounds.expandByPoint(p);
          // A low corner outside the opening cannot support a bundle.
          if(Math.abs(p.x)<size[0]*.5&&Math.abs(p.z)<size[2]*.5)bottom=Math.min(bottom,p.y);
          top=Math.max(top,p.y);
        }
        if(Number.isFinite(bottom))pieces.push({bottom,top});
      }
    }
    return true;
  }
  if(!collect(pin.of,copyFrame(pin,pin.offset??[0,0,0]),1)||!pieces.length)return;
  return {pieces,bounds};
}

export function fitPacks(plan){
  const changes=[];
  if(plan.snap===false||!plan.items?.length)return changes;
  const defs=partsByName(plan.items);
  for(const [index,actor] of (plan.actors??[]).entries()){
    const size=packSize(bodyFit(actor)),s=actor.scale??1;
    for(const [slot,pin] of (actor.attach??[]).entries()){
      if(pin.slot!=='pack'||pin.fit===false)continue;
      const bundle=measure(defs,pin,plan.era,size);
      if(!bundle)continue;
      const {pieces,bounds}=bundle,span=bounds.getSize(new Vector3());
      const gap=Math.min(...pieces.map(p=>p.bottom));
      if(gap<.002||gap>size[1]*.26||bounds.min.y<0||span.x>size[0]*1.48||
         span.z>size[2]*1.62||span.y>size[1]*1.25)continue;
      // Seat the bottom row together. A stacked decoration or a seal
      // does not pull the entire bundle down into the backpack.
      const bases=pieces.filter(p=>p.bottom-gap<=Math.min(span.y*.45,size[1]*.225)
        &&p.top-p.bottom>span.y*.26);
      const seat=Math.max(gap,...bases.map(p=>p.bottom));
      const distance=Math.min(seat+Math.min(.016,span.y*.18),gap+span.y*.49,
        gap+size[1]*.25,...bases.map(p=>p.top-(p.top-p.bottom)*.18));
      const [x,y,z]=pin.offset??[0,0,0];
      if(distance<gap||y-distance< -3)continue;
      actor.attach=actor.attach.slice();
      actor.attach[slot]={...pin,offset:[x,+(y-distance).toFixed(7),z]};
      changes.push({kind:'pack',actor:index,pin:slot,gap:+(gap*s).toFixed(5),distance:+(distance*s).toFixed(5)});
    }
  }
  return changes;
}

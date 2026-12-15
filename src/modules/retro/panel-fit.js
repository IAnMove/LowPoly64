import { Box3, Vector3 } from 'three';
import { separatedContact } from '../objects/object-clearance.js';
import { partsByName } from './assembly.js';
import { primitiveSize, solidKinds, checkSolid } from './solid-fields.js';
import { solidMesh } from './solid-mesh.js';
import { itemBasis, copyAngles } from './targets.js';

const position=r=>new Vector3(r.x,r.y??0,r.z);
const single=r=>r.fit!==false&&!r.fixed&&!r.handle&&!r.fill&&!r.panel&&(r.repeat??1)===1&&!r.scatter&&!r.step&&!r.around;
const matrix=r=>itemBasis(r).setPosition(position(r));
const round=v=>+v.toFixed(7);

function mesh(row,era){
  const {vertices,faces}=solidMesh(row,era);
  const transform=matrix(row);
  const points=vertices.map(p=>new Vector3(...p).multiplyScalar(row.scale??1).applyMatrix4(transform));
  const box=new Box3().setFromPoints(points);
  return {vertices:points,faces,box};
}

function envelope(row,era){
  if(solidKinds.includes(row.kind)){
    if(checkSolid(row))return;
    return mesh(row,era).box;
  }
  if(!['box','sphere','cylinder','cone'].includes(row.kind))return;
  const half=new Vector3(...primitiveSize(row)).multiplyScalar((row.scale??1)/2);
  const frame=matrix(row);
  if(row.y==null)frame.elements[13]=half.y;
  return new Box3(half.clone().negate(),half).applyMatrix4(frame);
}

// Find two essentially flat, mirrored parts in a single local coordinate
// system. Both must extend away from opposite sides of one loft. Existing
// contact with another piece makes the intended attachment ambiguous.
function join(rows,era,budget){
  if(!rows.every(single))return;
  const hulls=rows.filter(r=>r.kind==='loft'),panels=rows.filter(r=>r.kind==='extrude');
  if(hulls.length!==1||panels.length!==2)return;
  const [hull]=hulls,[a,b]=panels;
  if(!!a.mirror===!!b.mirror||a.label||b.label||a.group!==b.group||a.group!==hull.group||
     panels.some(row=>row.y==null||checkSolid(row))||checkSolid(hull)||
     JSON.stringify(a.profile)!==JSON.stringify(b.profile))return;
  const body=mesh(hull,era),inverse=matrix(hull).invert();
  const radius=Math.max(...hull.profile.map(p=>Math.min(p[1],p[2])))*(hull.scale??1);
  const sides=panels.map(row=>({row,shape:mesh(row,era)}));
  const [left,right]=sides.map(o=>o.shape.box.getCenter(new Vector3()).applyMatrix4(inverse).x);
  if(left*right>=0||Math.min(Math.abs(left),Math.abs(right))<.55*radius)return;
  const other=rows.filter(r=>r!==hull&&!panels.includes(r)).map(r=>envelope(r,era));
  if(other.some(box=>!box))return;
  const moves=[];
  for(const {row,shape} of sides){
    const span=shape.box.getSize(new Vector3()).length();
    const depth=(row.depth??.2)*(row.scale??1);
    if(depth>span*.16||span<radius*.72||other.some(box=>box.intersectsBox(shape.box)))return;
    const hit=separatedContact(shape,body,budget);
    if(!hit||hit.gap<.012*radius||hit.gap>Math.min(radius*.5,span*.19,.45))return;
    // Push into the shell by a fraction of the plate thickness. The ray
    // through the closest point bounds this by the actual shell depth.
    const inset=Math.min(depth*.27,hit.inside*.18,radius*.095);
    if(inset<.00001)return;
    const delta=hit.direction.clone().multiplyScalar(hit.gap+inset);
    const p=position(row).add(delta);
    if(p.toArray().some(v=>!Number.isFinite(v)||Math.abs(v)>180))return;
    const box=shape.box.clone().translate(delta);
    if(other.some(o=>o.intersectsBox(box)))return;
    moves.push({row,box,hit,p});
  }
  if(moves[0].box.intersectsBox(moves[1].box))return;
  return {moves,hull,radius};
}

export function fitPanels(plan){
  const fits=[],items=plan.items??[];
  if(!plan.world||plan.snap===false||plan.slide||plan.swing||!items.length)return fits;
  const budget={pairs:140000};
  for(const [name,rows] of partsByName(items)){
    const copies=items.filter(o=>o.of===name);
    if(copies.length!==1||copies[0].def||!single(copies[0])||items.some(o=>o.fill?.of===name)||
       plan.actors?.some(a=>a.attach?.some(pin=>pin.of===name)))continue;
    const result=join(rows,plan.era??'ps2',budget);
    if(!result)continue;
    const {moves,hull,radius}=result;
    const [a,b]=moves;
    const scale=copies[0].scale??1;
    const lateral=new Vector3(1,0,0).transformDirection(itemBasis(hull));
    const across=moves.some(m=>Math.abs(m.hit.direction.dot(lateral))>.71);
    for(const {row,p} of moves)[row.x,row.y,row.z]=p.toArray().map(round);
    fits.push({kind:'panels',item:items.indexOf(a.row),other:items.indexOf(b.row),support:items.indexOf(hull),
      copy:items.indexOf(copies[0]),across,gaps:moves.map(m=>round(m.hit.gap*scale)),
      center:a.hit.to.clone().lerp(b.hit.to,.5).toArray().map(round),radius:round(radius*scale)});
  }
  return fits;
}

export function panelCamera(plan,fit){
  const copy=plan.items[fit.copy],hull=plan.items[fit.support];
  const turn=copyAngles(copy);
  const rotate=v=>{if(copy.mirror)v.x*=-1;return v.applyEuler(turn);};
  const aim=rotate(new Vector3(...fit.center).multiplyScalar(copy.scale??1)).add(position(copy));
  // Look across the original gaps, so a separated panel does not simply
  // project on top of its support. Both views keep the exact same camera.
  const axis=fit.across?new Vector3(.21,.14,1):new Vector3(1,.02,.46);
  const side=rotate(axis.transformDirection(itemBasis(hull)));
  const eye=aim.clone().addScaledVector(side,Math.max(.24,fit.radius*7.2));
  return {camera:[...eye.toArray(),...aim.toArray()],fov:36};
}

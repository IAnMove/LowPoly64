import { Vector3 } from 'three';
import { paintDepth } from './mesh-depth.js';

// Inset paint follows the projection of the actual mesh, including cutouts.
// Compute once per marked surface, independently of camera and placement.
// Distances use the shorter physical dimension, so trim is equally wide
// on the long and short sides of a rectangular panel.
export function inkOutline(geometry,mid,size,scale,tile,budget) {
  const pos=geometry.attributes.position;
  const w=size.x*scale.x,h=size.y*scale.y,unit=Math.min(w,h);
  if (!(unit>0)||budget.pixels<=0)return;
  const side=Math.max(48,Math.min(224,tile*2)),span=side-4;
  const field=new Float32Array(side*side).fill(-Infinity);
  const world=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i));
  const frame={side,center:mid,scale:1,
    u:new Vector3(span/size.x,0,0),v:new Vector3(0,span/size.y,0),w:new Vector3(0,0,1)};
  if(!paintDepth({world,index:geometry.index?.array},frame,field,budget))return;
  for(let i=0;i<field.length;i++)field[i]=field[i]===-Infinity?0:Infinity;
  // Two chamfer passes. The two-pixel empty margin is intentional.
  const dx=w/unit/span,dy=h/unit/span,dc=Math.hypot(dx,dy);
  for(const s of [1,-1]){
    for(let i=s>0?side+1:field.length-side-2;i>side&&i<field.length-side-1;i+=s){
      if(!field[i])continue;
      const row=i-side*s;
      field[i]=Math.min(field[i],field[i-s]+dx,field[row]+dy,
        field[row-1]+dc,field[row+1]+dc);
    }
  }
  return (a,b)=>{
    const x=(side+span*a)/2,y=(side+span*b)/2;
    const i=Math.floor(x),j=Math.floor(y),k=i+j*side;
    const t=x-i,u=y-j;
    const top=field[k]*(1-t)+field[k+1]*t;
    const bottom=field[k+side]*(1-t)+field[k+side+1]*t;
    return Math.max(0,top*(1-u)+bottom*u-.5*Math.min(dx,dy));
  };
}

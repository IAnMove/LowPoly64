import { BufferAttribute, Float32BufferAttribute, Vector3 } from 'three';

// Three columns and two rows in BoxGeometry order. A gutter at each
// edge leaves room for the nearest-texel bleed on low-resolution maps.
const inset=1/16;
export const paintTiles=Array.from({length:6},(_,i)=>({
  ou:(i%3+inset)/3, ov:(Math.floor(i/3)+inset)/2,
  su:(1-inset*2)/3, sv:(1-inset*2)/2, rot:0,
}));

// Project each triangle along its strongest normal in a unit box. A bevel,
// a thin coat or a bent loft therefore keeps its proportions. Only split a
// vertex on UV seams. Positions, winding, triangle IDs and pivots survive.
// Recreate from the original parameters when a saved mesh is reopened.
export function paintUVs(geometry) {
  if (geometry.parameters?.uvLayout==='atlas6') return geometry;
  const { position }=geometry.attributes;
  const n=position.count, index=geometry.index?.array;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box=geometry.boundingBox, size=box.getSize(new Vector3());
  const points=Array.from({length:n},(_,i)=>{
    const v=new Vector3().fromBufferAttribute(position,i).sub(box.min);
    return v.set(size.x?v.x/size.x:.5,size.y?v.y/size.y:.5,size.z?v.z/size.z:.5);
  });
  const a=new Vector3(),b=new Vector3();
  const remap=new Map(), copies=[], faces=[], uv=new Array(2*n).fill(.5);
  const used=new Uint8Array(n);
  function vertex(i,face) {
    const key=6*i+face;
    if (remap.has(key)) return remap.get(key);
    const out=used[i] ? n+copies.push(i)-1 : i;
    used[i]=1;
    remap.set(key,out);
    const {x,y,z}=points[i];
    const u=face===0 ? 1-z : face===1 ? z : face===5 ? 1-x : x;
    const v=face===2 ? 1-z : face===3 ? z : y;
    const t=paintTiles[face];
    uv[2*out]=t.ou+u*t.su;
    uv[2*out+1]=t.ov+v*t.sv;
    return out;
  }
  for (let k=0;k<(index?.length ?? n);k+=3) {
    const i=index?index[k]:k,j=index?index[k+1]:k+1,h=index?index[k+2]:k+2;
    const normal=a.subVectors(points[j],points[i]).cross(b.subVectors(points[h],points[i]));
    const x=Math.abs(normal.x),y=Math.abs(normal.y),z=Math.abs(normal.z);
    const face=z>=x && z>=y ? (normal.z>=0?4:5) : x>=y ? (normal.x>=0?0:1) : (normal.y>=0?2:3);
    faces.push(vertex(i,face),vertex(j,face),vertex(h,face));
  }
  if (copies.length) {
    for (const [name,attr] of Object.entries(geometry.attributes)) {
      if (name==='uv') continue;
      const {itemSize:w,array}=attr;
      const data=new array.constructor((n+copies.length)*w);
      data.set(array);
      copies.forEach((v,i)=>data.set(array.subarray(v*w,(v+1)*w),(n+i)*w));
      geometry.setAttribute(name,new BufferAttribute(data,w,attr.normalized));
    }
    geometry.setIndex(faces);
  }
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.parameters={...geometry.parameters,uvLayout:'atlas6'};
  return geometry;
}

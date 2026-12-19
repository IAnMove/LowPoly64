import { Vector3 } from 'three';

// Project the authored triangles in an orthographic frame in pixel units.
// Callers fit the full bounding box inside the image. No camera, lights,
// thumbnails or WebGL context participate in geometry decisions.
export function worldMesh(mesh) {
  const {index,attributes:{position:p}}=mesh.geometry;
  const world=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
  return {world,index:index?.array};
}

export function paintDepth({world,index},{u,v,w,center,scale,side},depth,budget) {
  const projected=world.map(p=>{
    const q=p.clone().sub(center);
    return new Vector3(q.dot(u)+side/2,q.dot(v)+side/2,q.dot(w)*scale);
  });
  const get=i=>projected[index?index[i]:i];
  for(let k=0;k<(index?.length??projected.length);k+=3){
    triangle(get(k),get(k+1),get(k+2),depth,budget,side);
    if(budget.pixels<0)return false;
  }
  return true;
}

function triangle(a,b,c,depth,budget,side) {
  const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
  const det=bx*cy-cx*by;
  if(Math.abs(det)<1e-7)return;
  const x0=Math.ceil(Math.min(a.x,b.x,c.x)),x1=Math.floor(Math.max(a.x,b.x,c.x));
  const y0=Math.ceil(Math.min(a.y,b.y,c.y)),y1=Math.floor(Math.max(a.y,b.y,c.y));
  budget.pixels-=(x1-x0+1)*(y1-y0+1);
  if(budget.pixels<0)return;
  const bz=b.z-a.z,cz=c.z-a.z;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const u=((x-a.x)*cy-(y-a.y)*cx)/det;
    const v=((y-a.y)*bx-(x-a.x)*by)/det;
    if(u<0||v<0||u+v>1)continue;
    const i=y*side+x;
    depth[i]=Math.max(depth[i],a.z+bz*u+cz*v);
  }
}

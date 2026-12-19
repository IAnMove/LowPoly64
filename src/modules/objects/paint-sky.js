import { Box3, Vector3 } from 'three';
import { paintDepth, worldMesh } from './mesh-depth.js';

// Bake a small set of orthographic depth maps from the authored triangles.
// This works identically in Node and in the editor. It never uses the
// viewer camera, the part names or the generated images of other objects.
const side=144;
const directions=[
  [0,1,0],[-1,1.7,.8],[1,1.7,-.8],[-.8,1.7,-1],[.8,1.7,1],
  [-1,.44,.2],[1,.44,-.2],[.2,.44,1],[-.2,.44,-1],
  [-1,-.28,1],[1,-.28,-1],[-1,-.28,-1],[1,-.28,1],
];

export function paintSky(rows) {
  const bounds=new Box3();
  const solids=[];
  for(const {box,mesh,kind} of rows){
    bounds.union(box);
    if(kind==='glass'||kind==='light')continue;
    solids.push(worldMesh(mesh));
  }
  if(!solids.length)return;
  const center=bounds.getCenter(new Vector3());
  const scale=(side-4)/bounds.getSize(new Vector3()).length();
  if(!Number.isFinite(scale))return;
  const budget={pixels:18000000},maps=[];
  for(const values of directions){
    const w=new Vector3(...values).normalize();
    const u=new Vector3().crossVectors(w,new Vector3(0,0,1)).normalize().multiplyScalar(scale);
    const v=new Vector3().crossVectors(w,u);
    const depth=new Float32Array(side*side).fill(-Infinity);
    const frame={u,v,w,center,scale,side};
    for(const solid of solids)
      if(!paintDepth(solid,frame,depth,budget))return; // contact shader only on extreme meshes
    maps.push({u,v,w,depth});
  }
  return (x,y,z,normal)=>{
    x-=center.x; y-=center.y; z-=center.z;
    let shadow=0,total=0;
    for(const {u,v,w,depth} of maps){
      const dot=normal.dot(w);
      if(dot<.08)continue;
      const weight=dot*(1+.58*w.y);
      total+=weight;
      const a=Math.round(x*u.x+y*u.y+z*u.z+side/2);
      const b=Math.round(x*v.x+y*v.y+z*v.z+side/2);
      const distance=depth[b*side+a]-scale*(x*w.x+y*w.y+z*w.z);
      // Slope bias prevents self-shadowing on shallow projections.
      const d=distance-.68/dot;
      if(d>0)shadow+=weight*Math.min(1,d*.68)*(.34+.66/(1+distance*.048));
    }
    return total?Math.min(1,shadow/total*1.35):0;
  };
}

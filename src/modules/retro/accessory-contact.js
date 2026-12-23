import { Line3, Vector3 } from 'three';

const up=new Vector3(0,1,0);

// Automatic pins may put an opaque solid all the way around the skull.
// Keep the original hairstyle in the plan for use when the pin is removed.
// Open frames, transparent covers, manual offsets and ordinary hats keep it.
export function enclosesHead(pin,rows){
  if(pin.slot!=='head'||pin.fit!==true||pin.offset||pin.opacity<1||pin.pitch||pin.roll||!rows)return false;
  return rows.some(row=>{
    if(!['sphere','box','cylinder'].includes(row.kind)||row.material==='glass'||row.opacity<1||
      row.opening||row.wall||row.pitch||row.roll||row.repeat>1||!row.size)return false;
    const gain=(pin.scale??1)*(row.scale??1);
    const [w,h,d]=row.size.map(n=>n*gain);
    return w>.21&&d>.21&&h>.212&&Number.isFinite(row.y)&&row.y*(pin.scale??1)-h/2<-.012;
  });
}

// In a simple tube assembly the bounding box of a curved path is mostly
// empty. Project narrow sleeves onto its centreline, keeping explicit
// orientations and unrelated multi-part loads out of this heuristic.
export function seatTube(node,rows){
  if(!rows||node.children.length!==rows.length||rows.length>24)return;
  const index=rows.findIndex(row=>row.kind==='pipe');
  if(index<0)return;
  const pipe=rows[index];
  if(pipe.pitch||pipe.roll||rows.some((row,i)=>i!==index&&row.kind!=='cylinder'))return;
  const radius=(pipe.radius??.04)*(pipe.scale??1);
  if(radius>.075||rows.some((r,i)=>{
    if(i===index)return false;
    if(!r.size||r.pitch||r.roll||r.handle||r.panel||r.repeat>1)return true;
    const [w,h,d]=r.size.map(n=>n*(r.scale??1));
    return Math.abs(w-d)>.001||w<radius*1.6||w>radius*3.6||h>radius*4;
  }))return;
  const child=node.children[index];
  child.updateMatrix();
  const points=pipe.profile.map(p=>new Vector3().fromArray(p).applyMatrix4(child.matrix));
  const path=points.slice(1).map((p,i)=>new Line3(points[i],p));
  const nearest=point=>{
    let best;
    for(const segment of path){
      const spot=segment.closestPointToPoint(point,true,new Vector3());
      const distance=point.distanceTo(spot);
      if(!best||distance<best.distance)best={segment,spot,distance};
    }
    return best;
  };
  for(const [i,ring] of node.children.entries()){
    if(i===index)continue;
    const {segment,spot,distance}=nearest(ring.position);
    if(distance>Math.min(.125,radius*5))continue;
    ring.position.copy(spot);
    ring.quaternion.setFromUnitVectors(up,segment.delta(new Vector3()).normalize());
  }
  node.updateMatrixWorld(true);
  // Return the anchor in the same frame as the bounds measured by the
  // hand fitter. An arbitrary midpoint of the AABB can be in empty space.
  return candidate=>{
    const point=node.worldToLocal(candidate.clone());
    return node.localToWorld(nearest(point).spot);
  };
}

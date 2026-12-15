import { Box3, Vector3 } from 'three';
import { primitiveSize } from './solid-fields.js';

// Pack actual, detached copies in the support's local frame. Mesh bounds
// include off-centre pivots and small projecting details. Never infer a
// support or invent contents from names, colours or the user's language.
export function fillSurface(node,spec,build){
  const {of,cols=1,rows=1,layers=1,margin=0,yaw=0}=spec.fill;
  const [width,height,depth]=primitiveSize(spec);
  const inset=(spec.wall??0)+margin;
  const w=(width-2*inset)/cols,d=(depth-2*inset)/rows;
  const deck=spec.wall?spec.wall-height/2:spec.kind==='box'?height/2:height;
  const count=cols*rows*layers;
  const parts=[];
  let scale=1;
  for(let i=0;i<count;i++){
    const copy=build({kind:'copy',of,x:0,y:0,z:0,yaw});
    const box=new Box3().setFromObject(copy,true);
    if(box.isEmpty())throw Error('Empty fill definition: '+of);
    const size=box.getSize(new Vector3());
    // Use one uniform reduction for the entire stack. A small repeated
    // part may keep its own size and never grows to fill an empty cell.
    scale=Math.min(scale,w*.96/Math.max(.000001,size.x),d*.96/Math.max(.000001,size.z));
    parts.push({copy,box,size});
  }
  if(spec.wall&&!spec.opening)node.userData.retroOpenFill=true;
  const tops=Array(cols*rows).fill(deck);
  for(const [i,{copy,box,size}] of parts.entries()){
    const slot=i%tops.length;
    const x=(slot%cols+.5-cols/2)*w;
    const z=(Math.floor(slot/cols)+.5-rows/2)*d;
    const center=box.getCenter(new Vector3());
    copy.position.set(x-center.x*scale,tops[slot]-box.min.y*scale,z-center.z*scale);
    copy.scale.multiplyScalar(scale);
    node.add(copy);
    tops[slot]+=size.y*scale;
  }
  return {of,count,scale:+scale.toFixed(5)};
}

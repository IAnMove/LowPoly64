import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxShell } from './box-shell.js';
import { primitiveSize } from './solid-fields.js';

// Fillet the edge within the requested dimensions. Use the same triangles
// for the editor mesh and for measuring the bottom of a carried part.
export function blockMesh(row){
  const [w,h,d]=primitiveSize(row);
  if(row.wall||row.opening)return boxShell([w,h,d],row.wall,row.opening);
  const pad=row.material==='leather'&&h<=Math.min(w,d)*.58;
  const radius=row.bevel??(pad?h*.38:0);
  if(!radius)return;
  // Leave the smallest central face nonzero even at the legal half limit.
  const geometry=new RoundedBoxGeometry(w,h,d,1,Math.min(radius,.49*Math.min(w,h,d)));
  const {position,uv}=geometry.attributes;
  const vertices=[],faces=[],uvs=[];
  const unit=v=>Math.min(1,Math.max(0,v));
  for(let i=0;i<position.count;i++){
    vertices.push([position.getX(i),position.getY(i),position.getZ(i)]);
    uvs.push([unit(uv.getX(i)),unit(uv.getY(i))]);
    if(i%3===2)faces.push([i-2,i-1,i]);
  }
  geometry.dispose();
  return {vertices,faces,uvs};
}

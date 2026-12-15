import { Box3, Raycaster, Vector3 } from 'three';
import { invalid } from '../../src/modules/objects/object-assembly.js';

const directions = ['left','right','bottom','top','back','front'];
const coords = (point)=>point.toArray().map((n)=>+n.toFixed(7) || 0);

export function checkPicks(picks) {
  if (picks!==undefined && (!Array.isArray(picks) || !picks.length || picks.length>16 ||
      picks.some((point)=>!Array.isArray(point) || point.length!==2 ||
        point.some((x)=>!Number.isFinite(x) || x<0 || x>1))))
    invalid('/options/picks','Provide 1 to 16 normalized [x,y] pairs from the top left.',undefined,'INVALID_OPTION');
}

// Recover the copy, and a specific pin when the leaf is unambiguous. Check
// that the normal-axis ray used for an attachment actually reaches this hit.
function mountAt(row,copy,node,point,normal) {
  let members=row.children.slice((copy-1)*row.perCopy,copy*row.perCopy);
  const weights=normal.toArray().map(Math.abs);
  const axis=weights.indexOf(Math.max(...weights)), sign=Math.sign(normal.getComponent(axis));
  const face=directions[2*axis+(sign===1 ? 1:0)];
  const attach={to:row.part.name,face,surface:true};
  if (row.boxes.length>1) attach.copy=copy;
  const separator=node.name.indexOf('__',row.part.name.length);
  if (row.part.use && separator>=0) {
    const pin=node.name.slice(separator+2);
    if (pin.length<=48 && members.filter((n)=>n.name.endsWith('__'+pin)).length===1) {
      attach.pin=pin;
      members=[node];
    }
  }
  const box=new Box3();
  for (const member of members) box.expandByObject(member,true);
  const start=point.clone().setComponent(axis,(sign>0 ? box.max : box.min).getComponent(axis)+sign);
  const ray=new Raycaster(start,new Vector3().setComponent(axis,-sign));
  const first=ray.intersectObjects(members,true)[0];
  if (!first || first.point.distanceTo(point)>1e-5) return;
  const at=coords(point.clone().sub(box.getCenter(new Vector3())).setComponent(axis,0));
  if (at.every((n)=>Math.abs(n)<=500)) return {attach,at};
}

// Use the winning raster sample rather than casting a second camera ray.
// This keeps selection and masks in agreement at silhouette and triangle edges.
export function pixelQueries({picks,width,height},camera,ctx) {
  if (!picks) return;
  const pixels=picks.map(([u,v])=>[Math.min(width-1,Math.floor(u*width)),Math.min(height-1,Math.floor(v*height))]);
  const hits=new Map(pixels.map(([x,y])=>[y*width+x,null]));
  const moving=new Set(ctx.joints.flatMap((joint)=>joint.pieces));
  function read(ids) {
    return pixels.map((pixel)=>{
      const [x,y]=pixel, i=y*width+x, id=ids[i], hit=hits.get(i);
      if (!id || !hit) return {pixel,id:0,piece:null};
      const {normal,z}=hit;
      const point=new Vector3(2*(x+0.5)/width-1,1-2*(y+0.5)/height,z).unproject(camera);
      const node=ctx.group.children[id-1];
      const row=ctx.rows.find((r)=>r.children.includes(node));
      const copy=1+Math.floor(row.children.indexOf(node)/row.perCopy);
      const local=point.clone().applyMatrix4(node.children[0].matrixWorld.clone().invert());
      const mount=moving.has(node.name) ? null : mountAt(row,copy,node,point,normal);
      return {pixel,id,piece:node.name,part:row.part.name,path:row.path,copy,
        point:coords(point),local:coords(local),normal:coords(normal),...(mount ? {mount} : {})};
    });
  }
  return {hits,read};
}

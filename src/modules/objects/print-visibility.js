import { Box3, Raycaster, Vector3 } from 'three';
import { PRINT_FACES } from './print-art.js';
import { printFor } from './print-map.js';

// Sample actual letter ink, not the sign's frame, blank rows or shadows.
// A fixed total keeps the check bounded even on a wall of repeated signs.
function samples({width,height,rows},limit) {
  const ink=[];
  for (let y=5; y<height-3; y++)
    for (let x=4; x<width-4; x++)
      if (rows[y][x]==='1') ink.push([x/(width-1),(height-1-y)/(height-3)]);
  if (ink.length<=limit) return ink;
  return Array.from({length:limit},(_,i)=>ink[Math.floor((i+.5)*ink.length/limit)]);
}

// The face-local view also works on a rotated cabinet or a side panel. Cast
// from outside the assembly to the glyph, stopping short of its own face.
export function letteringIssues({group,rows}) {
  const owners=new Map(), signs=[];
  for (const row of rows) for (const pivot of row.children) {
    const mesh=pivot.children[0], print=printFor(mesh);
    owners.set(mesh,row);
    if (print?.pattern==='sign' && PRINT_FACES.includes(print.face)) signs.push({row,mesh,print});
  }
  if (!signs.length) return [];
  const limit=Math.min(96,Math.floor(2048/signs.length));
  const reach=new Box3().setFromObject(group,true).getSize(new Vector3()).length()+1;
  const ray = new Raycaster(undefined,undefined,0,reach-1e-5);
  const hits=[], issues=[];
  for (const {row,mesh,print} of signs) {
    const points=samples(print.image,limit);
    if (!points.length) continue;
    const index=4*PRINT_FACES.indexOf(print.face);
    const vertex=(k)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,index+k)
      .applyMatrix4(mesh.matrixWorld);
    const origin=vertex(0);
    const right=vertex(1).sub(origin), down=vertex(2).sub(origin);
    const normal=down.clone().cross(right).normalize();
    const others=[...owners.keys()].filter(m=>m!==mesh);
    const covered=new Map();
    let hidden=0;
    for (const [u,v] of points) {
      ray.ray.origin.copy(origin).addScaledVector(right,u).addScaledVector(down,v).addScaledVector(normal,reach);
      ray.ray.direction.copy(normal).negate();
      hits.length=0;
      ray.intersectObjects(others,false,hits);
      if (!hits.length) continue;
      const blocker=owners.get(hits[0].object).part.name;
      covered.set(blocker,(covered.get(blocker) ?? 0)+1);
      hidden++;
    }
    if (hidden/points.length < .2) continue;
    const value=Math.round(100*hidden/points.length);
    const [related]=[...covered].sort((a,b)=>b[1]-a[1])[0];
    issues.push({
      code:'LETTERING_BLOCKED',severity:'warning',piece:row.part.name,mesh:mesh.parent.name,
      path:row.path,related,measure:{value,unit:'percent',hidden,samples:points.length,face:print.face},
      suggestion:value+'% of the sampled lettering is covered head-on. Move the sign or its obstruction.',
    });
  }
  return issues;
}

// An arbitrarily oriented plane is described by local corners, never by
// code. Project the supplied 3D contour to a stable, right-handed 2D frame
// and reuse the workshop's existing extrusion and surface paint.
import { Euler, MathUtils, Matrix4, Vector3 } from 'three';
import { padDepth, removeStraight, untangle } from './drawing-rows.js';

const round=n=>+n.toFixed(7);

export function sheetProfile(points,thickness,fail,amend){
  if(points.length<3||points.length>24||points.some(p=>p.length!==3))
    fail('sheet necesita grosor y entre 3 y 24 esquinas x,y,z.');
  const vertices=points.map(p=>new Vector3(...p));
  const first=vertices[0];
  if(vertices.length>3&&vertices.at(-1).equals(first)){
    vertices.pop();
    amend('Cierre duplicado del contorno');
  }
  // Maximise base and triangle area so collinear initial points and
  // near-horizontal surfaces have stable normals regardless of winding.
  const longest=vectors=>vectors.reduce((a,b)=>a.lengthSq()>=b.lengthSq()?a:b);
  const vectors=vertices.map(v=>v.clone().sub(first));
  const baseline=longest(vectors);
  const n=longest(vectors.map(v=>new Vector3().crossVectors(baseline,v)));
  if(n.lengthSq()<1e-8)fail('El contorno de la lámina no tiene área.');
  n.normalize();
  if(vectors.some(v=>Math.abs(v.dot(n))>.001))
    fail('Las esquinas de la lámina deben compartir un plano. Divide el pliegue en láminas.');
  const axis=['z','y','x'].reduce((a,b)=>Math.abs(n[a])>=Math.abs(n[b])?a:b);
  if(n[axis]<0)n.negate();
  const up=axis==='y'?new Vector3(0,0,-1):new Vector3(0,1,0);
  const u=new Vector3().crossVectors(up,n).normalize();
  const v=new Vector3().crossVectors(n,u);
  const xy=vectors.map(p=>[round(p.dot(u)),round(p.dot(v))]);
  for(let i=0;i<4&&untangle(xy);i++)amend('Cruce en la lámina · reordenadas las esquinas');
  if(removeStraight(xy))amend('Puntos redundantes en una arista recta');
  const box=k=>{
    const a=xy.map(pair=>pair[k]),lo=Math.min(...a),hi=Math.max(...a);
    return [hi-lo,(hi+lo)/2];
  };
  const [width,x]=box(0),[height,y]=box(1);
  if(width<.99999||height<.99999)fail('Los dos lados de la lámina deben medir al menos 1 cm.');
  const center=first.clone().addScaledVector(u,x).addScaledVector(v,y);
  const rotation=new Euler().setFromRotationMatrix(new Matrix4().makeBasis(u,v,n),'XYZ');
  const angles=[rotation.x,rotation.y,rotation.z].map(a=>round(MathUtils.radToDeg(a)));
  if(thickness==null){
    thickness=padDepth(xy);
    amend('Contorno XYZ en un plano · grosor estimado '+thickness+' cm');
  }
  if(thickness<1)fail('El grosor de la lámina debe medir al menos 1 cm.');
  const outline=xy.map(([a,b])=>[a-x,b-y]);
  return {center:center.toArray(),outline,angles,size:[Math.max(1,width),Math.max(1,height),thickness]};
}

// Only regroup explicitly paired XY and individual Z coordinates when
// the entire row has the same structure. A regular 2D pad remains literal.
export function splitCorners(coords){
  if(coords.length<6||coords.length>48||coords.length%2||
     !coords.every((p,i)=>p.length===(i%2?1:2)))return;
  return coords.filter((_,i)=>!(i%2)).map((pair,i)=>pair.concat(coords[i*2+1]));
}

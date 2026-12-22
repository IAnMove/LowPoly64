// Signed distance fields of the compiled pieces. No name, title or prompt
// affects the result. Only geometry, material and declared supports count.
import { Vector3 } from 'three';
import { printFor } from './print-map.js';
import { printPixels } from './print-art.js';

const rigidShapes=new Set(['box','bevel','ring','stroke','band','extrude','plate','grille','text','print']);
const rigidSurfaces=new Set(['metal','glass','light','wood','stone','paper','eye']);

export function skinPieces(ctx) {
  const pieces=[],pixels=new Map();
  for(const {part,children,perCopy} of ctx.rows)children.forEach((pivot,i)=>{
    const mesh=pivot.children[0],{index,attributes:{position,uv}}=mesh.geometry;
    const count=index?.count??position.count,tris=new Float64Array(count*3),uvs=new Float32Array(count*2);
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],p=new Vector3();
    for(let k=0;k<count;k++){
      const v=index?index.getX(k):k;
      p.fromBufferAttribute(position,v).applyMatrix4(mesh.matrixWorld).toArray(tris,k*3);
      if(uv){uvs[k*2]=uv.getX(v);uvs[k*2+1]=uv.getY(v);}
      for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],tris[k*3+a]);hi[a]=Math.max(hi[a],tris[k*3+a]);}
    }
    // A reflected transform turns a closed solid inside out.
    let volume=signedVolume(tris);
    if(volume<0){
      for(let k=0;k<count;k+=3)for(let a=0;a<3;a++){
        [tris[k*3+3+a],tris[k*3+6+a]]=[tris[k*3+6+a],tris[k*3+3+a]];
        if(a<2)[uvs[k*2+2+a],uvs[k*2+4+a]]=[uvs[k*2+4+a],uvs[k*2+2+a]];
      }
      volume=-volume;
    }
    const print=printFor(mesh);
    if(print&&!pixels.has(print.image))pixels.set(print.image,printPixels(print.image));
    pieces.push({
      id:pivot.name,part,copy:Math.floor(i/perCopy),tris,uvs,lo,hi,volume,
      color:mesh.material.color.clone().convertLinearToSRGB().toArray().map(n=>Math.round(n*255)),
      image:print&&{...print.image,data:pixels.get(print.image)},
      soft:!rigidShapes.has(part.shape)&&!rigidSurfaces.has(part.material),
      glow:part.material==='light',
    });
  });
  return pieces;
}
function signedVolume(t){
  let v=0;
  for(let i=0;i<t.length;i+=9)
    v+=t[i]*(t[i+4]*t[i+8]-t[i+5]*t[i+7])-t[i+1]*(t[i+3]*t[i+8]-t[i+5]*t[i+6])+t[i+2]*(t[i+3]*t[i+7]-t[i+4]*t[i+6]);
  return v/6;
}

// Exact distance to a triangle, squared (Ericson, Real-Time Collision Detection).
export function nearestOnTriangle(t,i,x,y,z){
  const ax=t[i],ay=t[i+1],az=t[i+2];
  const bx=t[i+3]-ax,by=t[i+4]-ay,bz=t[i+5]-az,cx=t[i+6]-ax,cy=t[i+7]-ay,cz=t[i+8]-az;
  const px=x-ax,py=y-ay,pz=z-az;
  const d1=bx*px+by*py+bz*pz,d2=cx*px+cy*py+cz*pz;
  let u=0,v=0;
  if(!(d1<=0&&d2<=0)){
    const bb=bx*bx+by*by+bz*bz,bc=bx*cx+by*cy+bz*cz,cc=cx*cx+cy*cy+cz*cz;
    const d3=d1-bb,d4=d2-bc,d5=d1-bc,d6=d2-cc;
    if(d3>=0&&d4<=d3)u=1;
    else if(d6>=0&&d5<=d6)v=1;
    else{
      const vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4;
      if(vc<=0&&d1>=0&&d3<=0)u=d1/(d1-d3);
      else if(vb<=0&&d2>=0&&d6<=0)v=d2/(d2-d6);
      else if(va<=0&&d4-d3>=0&&d5-d6>=0){v=(d4-d3)/((d4-d3)+(d5-d6));u=1-v;}
      else{const s=va+vb+vc;if(s){u=vb/s;v=vc/s;}}
    }
  }
  const dx=px-bx*u-cx*v,dy=py-by*u-cy*v,dz=pz-bz*u-cz*v;
  hit[0]=u;hit[1]=v;
  return dx*dx+dy*dy+dz*dz;
}
// Barycentric u and v of the last point found. Avoids one array per test.
export const hit=[0,0];
function solidAngle(t,i,x,y,z){
  const ax=t[i]-x,ay=t[i+1]-y,az=t[i+2]-z,bx=t[i+3]-x,by=t[i+4]-y,bz=t[i+5]-z,cx=t[i+6]-x,cy=t[i+7]-y,cz=t[i+8]-z;
  const a=Math.sqrt(ax*ax+ay*ay+az*az),b=Math.sqrt(bx*bx+by*by+bz*bz),c=Math.sqrt(cx*cx+cy*cy+cz*cz);
  const det=ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx);
  return Math.atan2(det,a*b*c+(ax*bx+ay*by+az*bz)*c+(bx*cx+by*cy+bz*cz)*a+(cx*ax+cy*ay+cz*az)*b);
}
export function pieceDistance({tris},x,y,z){
  let best=Infinity,angle=0;
  for(let i=0;i<tris.length;i+=9){
    const d=nearestOnTriangle(tris,i,x,y,z);
    if(d<best)best=d;
    angle+=solidAngle(tris,i,x,y,z);
  }
  return angle>Math.PI?-Math.sqrt(best):Math.sqrt(best);
}
export function capsule([ax,ay,az],[bx,by,bz],ra,rb){
  const x=bx-ax,y=by-ay,z=bz-az,l=x*x+y*y+z*z||1;
  return (px,py,pz)=>{
    const t=Math.max(0,Math.min(1,((px-ax)*x+(py-ay)*y+(pz-az)*z)/l));
    return Math.hypot(px-ax-x*t,py-ay-y*t,pz-az-z*t)-(ra+(rb-ra)*t);
  };
}

export function fieldGrid(pieces,resolution){
  const lo=[0,1,2].map(a=>Math.min(...pieces.map(p=>p.lo[a]))),hi=[0,1,2].map(a=>Math.max(...pieces.map(p=>p.hi[a])));
  const size=Math.max(...hi.map((h,a)=>h-lo[a]))/resolution;
  const origin=lo.map(v=>v-4*size),dims=hi.map((h,a)=>Math.ceil((h-lo[a])/size)+9);
  const [nx,ny,nz]=dims;
  return {size,origin,dims,nx,ny,nz,length:nx*ny*nz,index:(i,j,k)=>i+nx*(j+ny*k)};
}
// Samples a shape only in the neighbourhood of its box.
export function sample(grid,lo,hi,margin,distance){
  const {size,origin,dims}=grid;
  const a=lo.map((v,k)=>Math.max(0,Math.floor((v-margin-origin[k])/size)));
  const b=hi.map((v,k)=>Math.min(dims[k]-1,Math.ceil((v+margin-origin[k])/size)));
  const n=b.map((v,k)=>v-a[k]+1),values=new Float32Array(n[0]*n[1]*n[2]);
  let q=0;
  for(let k=a[2];k<=b[2];k++)for(let j=a[1];j<=b[1];j++)for(let i=a[0];i<=b[0];i++)
    values[q++]=distance(origin[0]+i*size,origin[1]+j*size,origin[2]+k*size);
  return {a,b,n,values};
}
export function eachCell(grid,{a,b,values},fn){
  let q=0;
  for(let k=a[2];k<=b[2];k++)for(let j=a[1];j<=b[1];j++){
    let c=grid.index(a[0],j,k);
    for(let i=a[0];i<=b[0];i++)fn(c++,values[q++]);
  }
}
export const smin=(a,b,k)=>{
  if(a>=1e8||b>=1e8||Math.abs(a-b)>=k)return Math.min(a,b);
  const h=(k-Math.abs(a-b))/k;
  return Math.min(a,b)-h*h*k/4;
};
export function lookup(grid,field,x,y,z){
  const {origin,size,dims}=grid;
  const f=[x,y,z].map((v,a)=>Math.max(0,Math.min(dims[a]-1.001,(v-origin[a])/size)));
  const i=f.map(Math.floor),t=f.map((v,a)=>v-i[a]);
  let r=0;
  for(let c=0;c<8;c++){
    const o=[c&1,c>>1&1,c>>2&1];
    r+=field[grid.index(i[0]+o[0],i[1]+o[1],i[2]+o[2])]*o.reduce((w,b,a)=>w*(b?t[a]:1-t[a]),1);
  }
  return r;
}

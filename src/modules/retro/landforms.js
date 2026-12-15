// Native, closed low-poly sections. Caps have their own planar coordinates
// so a horizontal shelf does not stretch a single row of texture pixels.
import { primitiveSize } from './solid-fields.js';
import { stream } from './world-noise.js';
const tau=2*Math.PI;
export function sections(n,rows,point){
  const vertices=[],faces=[],uvs=[];
  const stride=n+1;
  for(let j=0;j<rows;j++){
    for(let i=0;i<=n;i++){
      const index=i%n,t=index*tau/n;
      vertices.push(point(j,index,Math.sin(t),Math.cos(t)));
      uvs.push([i/n,j/(rows-1)]);
      if(i&&j){
        const k=vertices.length-1;
        faces.push([k-stride-1,k-stride,k],[k-stride-1,k,k-1]);
      }
    }
  }
  for(const j of [0,rows-1]){
    const start=vertices.length;
    const ring=vertices.slice(j*stride,j*stride+n);
    const center=[0,1,2].map(a=>ring.reduce((s,p)=>s+p[a]/n,0));
    if(ring.every(p=>p[1]===ring[0][1]))center[1]=ring[0][1];
    vertices.push(center);uvs.push([.5,.5]);
    for(let i=0;i<n;i++){
      const t=i*tau/n;
      vertices.push(ring[i]);uvs.push([.5+.49*Math.sin(t),.5+.49*Math.cos(t)]);
      const p=start+1+i,q=start+1+(i+1)%n;
      faces.push(j?[start,p,q]:[start,q,p]);
    }
  }
  return {vertices,faces,uvs};
}

// The origin is at the flat summit. Every level has a specified radial
// envelope. Jitter belongs to the ring, never to the support elevation.
export function cragMesh(size,seed,low=false){
  const [w,h,d]=size,n=low?13:19;
  const rng=stream(seed);
  const shear=(rng()-.5)*.24;
  const levels=[[-1,.17],[-.81,.42],[-.6,.64],[-.29,.92],[-.089,1]];
  const edges=Array.from({length:n},()=>.79+.21*rng());
  const rings=levels.map(([y,r],j)=>edges.map(base=>{
    const noise=(j===0||j===levels.length-1)?0:rng()-.5;
    return [y+noise*.19,base*r*(1+noise*.29)];
  }));
  const xy=(x,z,a,y)=>[(x*a-shear*y)*w/2,y*h,z*a*d/2];
  const stone=sections(n,rings.length,(j,i,x,z)=>{
    const [y,a]=rings[j][i];return xy(x,z,a,y);
  });
  const cap=sections(n,3,(j,i,x,z)=>{
    const radius=edges[i]*[1,1.015,.976][j];
    return xy(x,z,radius,[-.089,-.033,0][j]);
  });
  return {stone,cap};
}

export function shardMesh([w,h,d],n=7){
  return sections(n,4,(j,i,x,z)=>{
    const r=[.68,1,.89,.036][j];
    const y=[0,.18+.025*x,.73+.095*z+.05*x,1][j];
    const offset=j===3?.14:0;
    return [(x*r+offset)*w*.45,y*h,(z*r-offset)*d*.45];
  });
}

export function columnMesh([w,h,d],low){
  const profile=[[0,1],[.054,1],[.077,.81],[.108,.81],[.132,.67],[.785,.55],
    [.841,.58],[.87,.69],[.884,.68],[.94,.97],[1,.97]];
  return sections(low?12:20,profile.length,(j,i,x,z)=>{
    const [y,r]=profile[j],flute=(j===4||j===5)&&i%2?.87:1;
    return [x*w*.5*r*flute,y*h,z*d*.5*r*flute];
  });
}

export function landform(k,spec,rng,tilt){
  const {kind,color,material,size,trim}=spec;
  const low=k.map.era==='ps1';
  const geometry=(title,shape,tint,style)=>k.custom(title,[0,0,0],shape,tint,style,tilt);
  if(kind==='crag'){
    const {stone,cap}=cragMesh(size??[4,3,4],Math.floor(rng()*0x7fffffff),low);
    geometry('Estratos',stone,color??'#826c70',material??'shale');
    geometry('Cima',cap,trim??color??'#998275',trim?'moss':material??'shale');
  }else if(kind==='shard'){
    geometry('Facetas',shardMesh(size??[.6,1.6,.55],low?6:9),color??'#63c7e4',material??'crystal');
  }else if(kind==='column'){
    const [w,h,d]=primitiveSize(spec);
    geometry('Fuste',columnMesh([w,h,d],low),color??'#dbbc95',material??'stone');
    if(trim)for(const y of [.088,.894]){
      const sleeve=sections(low?12:20,2,(j,i,x,z)=>[x*w*.432,(y+.018*j)*h,z*d*.432]);
      geometry('Anillo',sleeve,trim,'metal');
    }
  }
}

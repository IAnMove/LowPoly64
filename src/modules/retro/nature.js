import { sections } from './landforms.js';
import { stream } from './world-noise.js';

// Merge closed, UV-mapped lobes of the same pigment before creating a mesh.
// A whole crown or a bank of flowers costs one draw call per material.
function batch(){
  const vertices=[],faces=[],uvs=[];
  function append(shape){
    const base=vertices.length;
    vertices.push(...shape.vertices);
    uvs.push(...shape.uvs);
    for(const f of shape.faces)faces.push(f.map(i=>i+base));
  }
  return {append,geometry:{vertices,faces,uvs}};
}

const tau=Math.PI*2;
const scalePoint=([w,h,d],x,y,z)=>[x*w,y*h,z*d];

export function treeMesh(size,seed,low=false){
  const rng=stream(seed),stem=batch(),crown=batch();
  const bend=(rng()-.5)*.11;
  stem.append(sections(8,5,(j,i,x,z)=>{
    const r=[.095,.06,.044,.035,.02][j];
    const y=[0,.092,.32,.49,.695][j];
    return scalePoint(size,x*r+y*bend,y,z*r+.024*Math.sin(j));
  }));
  function cluster(cx,cy,cz,rx,ry,rz){
    const n=low?7:10;
    const lobes=Array.from({length:n},()=>.83+.17*rng());
    crown.append(sections(n,5,(j,i,x,z)=>{
      const r=[.47,.9,1,.77,.27][j]*lobes[i];
      const y=[-1,-.67,-.08,.64,1][j];
      const relief=j===4||j===0?0:Math.sin(i*2.7+j)*.09;
      return scalePoint(size,cx+rx*r*x,cy+ry*(y+relief),cz+rz*r*z);
    }));
  }
  const theta=rng()*tau;
  for(let i=0;i<5;i++){
    const t=theta+i*tau/5,x=Math.sin(t),z=Math.cos(t);
    const y=.564+.114*rng();
    stem.append(sections(5,3,(j,k,a,b)=>{
      const length=[0,.128,.26][j],r=[.034,.029,.012][j];
      return scalePoint(size,bend*.37+x*length+r*a,[.32,.42,y][j],z*length+r*b);
    }));
    cluster(x*.252,y,z*.252,.25,.188+.046*rng(),.25);
  }
  cluster(bend,.773,.008,.38,.227,.39);
  return [stem.geometry,crown.geometry];
}

export function patchMesh(size,seed,flowers){
  const rng=stream(seed),leaves=batch(),bloom=batch();
  for(let n=0;n<11;n++){
    const a=2.4*n,dist=.31*Math.sqrt(n/11);
    const x=Math.sin(a)*dist,z=Math.cos(a)*dist;
    const h=.55+.45*rng();
    for(let i=0;i<3;i++){
      const t=a+tau*i/3;
      const dx=Math.cos(t),dz=Math.sin(t);
      leaves.append(sections(3,3,(j,k,u,v)=>{
        const bent=[0,.035,.153][j],thick=[.014,.045,.002][j];
        const left=-u*thick,forward=bent+v*thick*.351;
        return scalePoint(size,x+dx*forward-dz*left,[0,.36,.78][j]*h,z+dz*forward+dx*left);
      }));
    }
    if(!flowers||n%2)continue;
    leaves.append(sections(3,2,(j,k,u,v)=>scalePoint(size,x+.008*u,j*h*.838,z+.008*v)));
    bloom.append(sections(10,3,(j,k,u,v)=>{
      const r=[.016,.082,.069][j]*(k%2?.54:1);
      return scalePoint(size,x+r*u,h*[.817,.932,1][j],z+r*v);
    }));
  }
  return [leaves.geometry,bloom.geometry];
}

export function rockMesh(size,seed,low=false){
  const rng=stream(seed),n=low?7:11;
  const rings=Array.from({length:n},()=>[.76+.24*rng(),rng()-.5]);
  return sections(n,4,(j,i,x,z)=>{
    const [r,offset]=rings[i];
    const radius=r*[.36,.5,.456,.29][j];
    return scalePoint(size,x*radius+.043*j/3,[0,.224+offset*.17,.692+offset*.287,.93+offset*.14][j],z*radius);
  });
}

export function plant(k,spec,rng,tilt){
  const {kind,size,color,material,trim}=spec;
  const seed=Math.floor(rng()*0x7fffffff),low=k.map.era==='ps1';
  const add=(name,geo,c,mat)=>k.custom(name,[0,0,0],geo,c,mat,tilt);
  if(kind==='oak'){
    const [stem,crown]=treeMesh(size??[4.4,6,4.4],seed,low);
    add('Copa',crown,color??'#6eb34f',material??'foliage');
    add('Tronco',stem,trim??'#b7804d','timber');
  }else if(kind==='patch'){
    const [leaves,blooms]=patchMesh(size??[1.4,.51,1.4],seed,trim);
    add('Brote',leaves,color??'#73b048',material??'foliage');
    if(trim)add('Flores',blooms,trim,'flat');
  }else{
    add('Roca',rockMesh(size??[1.6,1.14,1.4],seed,low),color??'#908b8a',material??'stone');
  }
}

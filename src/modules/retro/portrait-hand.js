import { Vector3 } from 'three';
import { loft, tint } from './kit.js';

// Work in the palm plane. Roll it towards the other hand at rest, towards
// the viewer when waving, and upwards under a book. IK contacts and props
// with specified grips still have their own finger solver in grip.js.
export function portraitHand(k,hand,wrist,side,gesture,grasp,color,glove){
  const wave=gesture==='wave',offer=gesture==='offer',point=gesture==='point';
  const open=wave||offer||gesture==='reach';
  const axis=new Vector3(...hand).sub(new Vector3(...wrist));
  if(axis.lengthSq()<1e-10)axis.set(0,-1,0);
  axis.normalize();
  if(wave)axis.set(-side*.177,1,.04).normalize();
  else if(point)axis.set(side*.61,.17,1).normalize();
  else if(offer)axis.set(-side*.166,.34,1).normalize();
  const palm=wave?new Vector3(0,0,1):offer?new Vector3(0,1,0):new Vector3(-side,-.16,.068);
  const across=new Vector3().crossVectors(axis,palm);
  if(across.lengthSq()<.001)across.crossVectors(axis,new Vector3(0,1,0));
  across.normalize();
  palm.crossVectors(across,axis);
  const size=glove?1.09:1;
  const surface=glove?'leather':null;
  // All sections are closed, including the bevel at the fingertips.
  const part=(name,rows,fn,segments=7,dye=color)=>{
    const mesh=loft(rows,segments,(p,uv,theta,j)=>{
      const [x,y,z]=fn(...p,j);
      const q=across.clone().multiplyScalar(x).addScaledVector(axis,y).addScaledVector(palm,z);
      q.multiplyScalar(size).toArray(p);
    });
    k.custom(name,hand,mesh,dye,surface);
  };
  part('Palma',[[-.064,.026,.022],[-.046,.036,.027],[-.015,.046,.026],[.019,.05,.024],[.043,.044,.017]],
    (x,y,z)=>[x,y,z-(grasp?.015:.004)],10);
  const lengths=[.078,.085,.078,.062];
  for(let i=0;i<4;i++){
    const length=lengths[i],radius=i===3?.0106:.0121,offset=(i-1.5)*.0218*side;
    const spread=wave?.46:offer?.18:.08;
    const curl=point&&i===0?.025:grasp||point?1:open?.13:.55;
    // Arc-length knots approximate the three phalanges. Transport the
    // ring normals so a closed fist does not collapse into flat sheets.
    let y=.031-(i===3?.005:0),z=grasp?-.017:-.005;
    const knots=[0,.37,.45,.73,.81,.94,1],angles=[0,.19,1.29,1.41,2.52,2.65,2.83];
    const path=knots.map((t,j)=>{
      const angle=angles[j]*curl;
      const step=j?(t-knots[j-1])*length:0;
      const a=j?(angles[j]+angles[j-1])*.5*curl:0;
      y+=step*Math.cos(a);
      z+=step*Math.sin(a);
      return [offset*(1+t*spread),y,z,Math.sin(angle),Math.cos(angle)];
    });
    part(point&&i===0?'Índice':'Dedo',knots.map((t,j)=>{
      const r=radius*[1.02,1,.98,.89,.86,.75,.41][j];
      return [t,r,r*1.04];
    }),(x,t,d,j)=>{
      const [u,v,w,s,c]=path[j];
      return [u+x,v-d*s,w+d*c];
    },6,i===3?tint(color,.936):color);
  }
  const curl=point||grasp;
  const thumb=curl?[[-.027,-.038,.001],[-.045,-.009,.014],[-.052,.018,.024],[-.027,.023,.032],[-.014,.024,.031]]:
    [[-.024,-.039,.002],[-.042,-.015,.01],[-.06,.008,.014],[-.068,.028,.023],[-.069,.037,.026]];
  part('Pulgar',[.019,.019,.016,.014,.009].map((r,j)=>[j,r,r]),(x,t,z,j)=>{
    const [u,v,w]=thumb[j];return [u*side+x,v+x*side*(curl&&j>2?-.31:.49),w+z];
  },7);
}

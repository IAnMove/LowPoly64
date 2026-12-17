import { Vector3 } from 'three';
import { loft, tint } from './kit.js';
import { braid } from './ornaments.js';

// Parallel-transport the broad edge of a lock from crown to tip. Sharing
// a single striped UV island per colour keeps exports small at close range.
function ribbon(curve,width,axis,low){
  const [a,b,c,d]=curve.map(p=>new Vector3(...p));
  const cross=new Vector3(...axis);
  const frames=[],steps=low?4:7;
  for(let j=0;j<=steps;j++){
    const t=j/steps,m=1-t;
    const pos=a.clone().multiplyScalar(m**3).addScaledVector(b,3*m*m*t)
      .addScaledVector(c,3*m*t*t).addScaledVector(d,t**3);
    const tangent=b.clone().sub(a).multiplyScalar(m*m)
      .addScaledVector(c.clone().sub(b),2*m*t).addScaledVector(d.clone().sub(c),t*t).normalize();
    cross.addScaledVector(tangent,-cross.dot(tangent)).normalize();
    if(cross.lengthSq()<.5)cross.set(0,0,1).cross(tangent).normalize();
    const normal=new Vector3().crossVectors(cross,tangent);
    const radius=width*(.47+.65*Math.sin(Math.PI*(t**.8)))*(1-.97*t**3);
    frames.push({pos,across:cross.clone().multiplyScalar(radius),normal:normal.multiplyScalar(radius*.54)});
  }
  frames.reverse();
  return loft(frames.map((_,j)=>[j,1,1]),low?5:7,(p,uv,angle,j)=>{
    const {pos,across,normal}=frames[j];
    const v=pos.clone().addScaledVector(across,Math.sin(angle)).addScaledVector(normal,-Math.cos(angle));
    v.toArray(p);
  });
}

export function paintCut(k,a,hair,w){
  const cut=a.cut??'short',hat=a.hat&&a.hat!=='hair',low=a.detail===false;
  if(cut==='buzz'||a.hat==='scarf')return;
  const long=cut==='long'||cut==='bob',swept=cut==='swept',sidecut=cut==='curls';
  const hood=a.hat==='hood',crown=a.gear?.includes('circlet');
  const drapes=!hood&&cut==='long'&&Math.abs(a.look??0)<24&&Math.abs(a.nod??0)<12&&a.pose!=='read';
  const lock=(name,path,r,hue=1,axis=[1,0,0])=>{
    const mesh=ribbon(path.map(([x,y,z])=>[x*w/1000,y/1000,z/1000]),r/1000,axis,low);
    k.custom(name,[0,0,0],mesh,tint(hair,hue),'tress');
  };
  if(!hat||hood){
    // Leave the central brow exposed for a diadem. The outer locks
    // curl in at the temple or fall forward over the cheek.
    const drop=hood?6:0;
    for(const s of [-1,1]){
      const root=s>0?-17:-21,end=s*(long?89:76);
      if(!crown)lock('Flequillo',[[root,241,35],[s*9,250,101],[s*38,178,126],
        [s*(s>0?60:73),s>0?137+drop:151+drop,90]],s>0?28:23,s>0?1.13:.93);
      if(!crown&&!low&&s===1)
        lock('Flequillo',[[-38,227,29],[-29,235,110],[9,193,118],[16,149+drop,103]],15,1);
      const side=long?(cut==='bob'?-14:-89):swept?77:85;
      lock('Sien',[[root,251,18],[s*72,274,91],[s*84,155,88],[end,crown?119:123,58]],25,.93);
      lock('Mechón',[[s*46,206,43],[s*117,187,78],[s*82,121,68],[s*(long?95:79),side,long?81:44]],long?22:14,1.18,[.55,0,-s]);
      if(long)lock('Mechón',[[s*78,205,20],[s*104,148,5],[s*102,36,49],[s*115,side+20,50]],28,.91,[.48,0,-s]);
      if(drapes){
        // A tapered ribbon passes around the collar before it reaches
        // the front of the mantle. The right and left tips fall unevenly.
        lock('Guedeja',[[s*71,185,47],[s*103,87,32],[s*98,-72,195],
          [s*(s>0?86:134),s>0?-139:-227,183]],19,1.12,[1,0,-.56*s]);
        lock('Guedeja',[[s*80,173,36],[s*128,72,48],[s*115,-24,149],
          [s*138,s>0?-83:-118,165]],14,.96,[.65,0,-s]);
      }
    }
  }
  if(hood)return;
  if(!hat&&swept){
    for(let i=-2;i<=2;i++){
      const n=i*25;
      lock('Cresta',[[n,194,61],[n-19,280,109],[n+12,291,0],[n+36,303-Math.abs(i)*16,-86]],29,1+.11*(i%3));
    }
  }
  if(cut==='braid')braid(k,a,hair,w);
  const count=low?7:long||sidecut?15:10;
  for(let i=0;i<count;i++){
    const angle=Math.PI*.5+(i+.25)/(count-.5)*Math.PI;
    const x=Math.sin(angle),z=Math.cos(angle),wave=i%2;
    const path=(r,y,q=0)=>[x*r+z*q,y,z*r-x*q-14];
    const fall=long?(cut==='long'?-133:-21)+wave*31+Math.cos(i*1.6)*23:50+wave*21;
    const curve=sidecut?[path(69,202),path(166,209,46),path(134,94,5),path(77,88,-32)]:
      [path(37,254),path(135,226),path(long?142:104,(fall+115)*.5,12),path(long?175:91,fall,wave?23:-14)];
    lock(sidecut?'Rizo':'Nuca',curve,sidecut?47:long?33:26,[1,.86,1.19][i%3],[z,0,-x]);
  }
  if(cut==='bun'||cut==='ponytail'){
    const y=(cut==='bun'&&!hat)?229:154;
    k.ball('Moño',[0,y/1000,-.116],[.065,.064,.071],tint(hair,.87),'tress');
    if(cut==='ponytail'){
      k.cylinder('Cinta',[0,(y-34)/1000,-.153],.043,.044,.024,a.accent??'#8e2c36','wool',[-.27,0,0]);
      for(let i=-1;i<=1;i++)lock('Coleta',[[0,y,-138],[i*25,66,-224],[i*46,-56,-166],[i*37-12,-177+i*36,-258]],39,1+i*.16);
    }
  }
}

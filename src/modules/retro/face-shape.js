import { Color } from 'three';
import { loft, tint } from './kit.js';

// Move the nose on the existing skull. Atlas UVs stay on the same loops.
export function sculptFace(p,u,j,nose,painted=false){
  if(!nose||j<3||j>7)return;
  const bell=Math.exp(-u*u*(nose==='broad'?12:29));
  const depth=({
    hooked:[.002,.027,.039,.018,.002],
    snub:[0,.004,.012,.002,0],
    broad:[.003,.016,.018,.008,0],
  })[nose];
  const gain=painted?.42:1;
  p[2]+=bell*depth[j-3]*gain;
  if(nose==='hooked'&&j<6)p[1]-=bell*(j===4?.013:.006)*gain;
  if(nose==='snub'&&j<6)p[1]+=bell*(j===5?.01:.005)*gain;
  if(nose==='broad')p[0]*=1+.38*bell;
}

// Each ear tapers and sweeps back around a curved cartilage ridge. A
// smaller warm inset on the front shares the outer profile's centerline.
const profiles={
  pointed:[.103,.064,-.037],
  long:[.164,.057,-.052],
  droop:[.132,-.069,-.028],
};
export function addEars(k,kind,skin,w,painted=false){
  for(const s of [-1,1]){
    if(!profiles[kind]){
      const r=kind==='round'?1.43:1;
      k.ball('Oreja',[s*.09*w,.105,-.008],[.016*r,.034*r,.022*r],skin);
      k.ball('Hélix',[s*(.09*w+.012*r),.105,-.005],[.006*r,.019*r,.012*r],tint(skin,.61));
      continue;
    }
    const [length,lift,sweep]=profiles[kind];
    const ear=inner=>{
      const rows=inner?
        [[.14,.005,.003],[.27,.023,.005],[.48,.019,.004],[.7,.009,.003],[.87,.001,.001]]:
        [[0,.019,.016],[.16,.038,.023],[.35,.043,.019],[.57,.032,.014],[.83,.014,.006],[1,.001,.001]];
      return loft(rows,painted?14:k.map.era==='ps1'?7:10,(p,uv,angle)=>{
        if(painted){
          // Map both ears tip to root, with the upper helix at the
          // top of the paint. Keep the same UVs as the silhouette bends.
          uv[0]=.025+.95*uv[1];
          uv[1]=.5-s*.47*Math.sin(angle);
        }
        const [h,t,z]=p;
        p[0]=s*(.07*w+length*t);
        p[1]=.098-s*h+lift*t**1.5+.011*Math.sin(Math.PI*t);
        p[2]=-.006+z+sweep*t**2+(inner?.025*(1-t)+.003:0);
      });
    };
    const inset=new Color(skin).lerp(new Color('#9c5350'),.36).multiplyScalar(.69);
    k.custom('Oreja',[0,0,0],ear(false),skin,painted?'pinna':null);
    k.custom('Pliegue de oreja',[0,0,0],ear(true),painted?skin:'#'+inset.getHexString(),painted?'concha':null);
  }
}

export function addTeeth(k,kind,w){
  if(!kind)return;
  for(const s of [-1,1]){
    const up=kind==='tusks',x=s*(up?.035:.028)*w;
    const root=[x,up?.029:.055,.086],edge=[x+s*.003,.043,.101];
    k.rod('Colmillo',root,edge,.0082,'#d7c49c',null,.007,7);
    k.rod('Punta',edge,[x+s*.008,up?.073:.021,.1],.007,'#faedcd',null,.0006,7);
  }
}

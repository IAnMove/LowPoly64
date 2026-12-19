import { isPainted } from '../shared/game-art.js';
import { jewel } from './portrait-garb.js';
import { realmOf } from './realms.js';
import { tint } from './kit.js';

export function circlet(k,a,w,accent){
  const gem=a.accent??accent;
  const rich=isPainted(k.map.world?.art);
  const gold=rich?realmOf(k.map.world)?.metal??'#dbaf68':'#e6b35a';
  for(const s of [-1,1]){
    const band=[[.008,.158,.115],[.039,.176,.107],[.089,.17,.071],[.108,.158,-.013],[.057,.162,-.111]];
    for(let i=1;i<band.length;i++){
      const side=([x,y,z])=>[s*x*w,y,z];
      k.rod('Diadema',side(band[i-1]),side(band[i]),.007,gold,'metal',.007,6);
    }
    if(rich){
      const xy=[[.008,.165,.117],[.033,.191,.113],[.059,.208,.098],[.042,.174,.106]];
      for(let j=1;j<xy.length;j++){
        const side=([x,y,z])=>[s*x*w,y,z];
        k.rod('Filigrana',side(xy[j-1]),side(xy[j]),.0035,gold,'metal',.002,6);
      }
      jewel(k,'Granate',[s*.046*w,.181,.113],.008,gem,gold);
      continue;
    }
    k.rod('Filigrana',[s*.011,.172,.112],[s*.037*w,.206,.107],.008,gold,'metal',.002,6);
    k.ball('Perla',[s*.081*w,.17,.081],[.008,.01,.009],gem,'crystal');
  }
  if(rich)return jewel(k,'Diadema · camafeo',[0,.175,.119],.022,gem,gold);
  k.box('Engaste',[0,.171,.118],[.036,.036,.014],gold,'metal',[0,0,Math.PI*.25]);
  k.box('Gema',[0,.171,.126],[.024,.024,.009],gem,'crystal',[0,0,Math.PI*.25]);
}

export function satchel(k,fit,accent){
  const {depth,shoulders,hips,seated}=fit;
  const leather='#694026',stitch='#dbaf6a';
  const x=.265*hips,y=seated?.994:.91+fit.length,z=(seated?.193:.102)*depth;
  const strap=[[-.169*shoulders,1.44,.084],[-.091*shoulders,1.329,.176*depth],
    [.155*hips,1.141,.163*depth],[x,y+.131,z],[.149*hips,1.065,-.151*depth],
    [-.099*shoulders,1.36,-.176*depth],[-.169*shoulders,1.44,.084]];
  for(let i=1;i<strap.length;i++)k.rod('Bandolera',strap[i-1],strap[i],.023,leather,'leather',.023,7);
  k.box('Cartera',[x,y,z],[.24,.243,.129],leather,'leather',[.08,.312,-.11]);
  k.box('Solapa',[x+.024,y+.052,z+.066],[.236,.118,.023],tint(leather,1.4),'leather',[.08,.312,-.11]);
  k.box('Ribete',[x+.03,y,z+.082],[.219,.018,.016],accent,'wool',[.08,.312,-.11]);
  k.box('Presilla',[x+.03,y-.02,z+.084],[.034,.077,.023],leather,null,[.08,.312,-.11]);
  k.ball('Remache',[x+.037,y-.033,z+.101],[.016,.016,.009],stitch,'metal');
}

export function braid(k,a,hair,w){
  const n=a.detail===false?5:9;
  for(let i=0;i<n;i++){
    const t=i/(n-1),sign=i%2?-1:1;
    const rx=.039-.019*t;
    k.ball('Trenza',[(.054+.043*t+sign*.011)*w,.165-.352*t,-.097-.116*t-.016*Math.sin(t*Math.PI)],
      [rx,n===5?.061:.043,rx],tint(hair,.78+.19*(i%3)),'wool',[.265,0,.29*sign]);
  }
  k.cylinder('Cinta',[.099*w,-.19,-.216],.026,.028,.022,a.accent??'#bb4059','canvas',[.24,0,.27],8);
  k.rod('Punta de la trenza',[.099*w,-.195,-.218],[.132*w,-.259,-.244],.026,hair,'wool',.007,6);
}

export function sweptHair(k,a,hair,w){
  // Each lock starts inside the cap, with a folded ridge and a swept tip.
  const n=a.detail===false?7:11;
  for(let i=0;i<n;i++){
    const t=i*Math.PI*2/n,side=Math.sin(t),front=Math.cos(t);
    const x=side*.071*w,y=.2+front*.024,z=front*.071;
    const lift=.081+.043*((i*7)%n)/n;
    const root=[x,y,z],tip=[x+(.038+.025*side)*w,y+lift,z-.078+.022*front];
    k.rod('Mechón',root,tip,.047,tint(hair,.83+.14*(i%4)),'wool',.002,6);
  }
  k.rod('Cresta',[0,.239,-.018],[.071*w,.367,-.096],.062,tint(hair,1.15),'wool',.003,7);
  for(const s of [-1,1]){
    k.rod('Patilla',[s*.083*w,.215,.055],[s*.082*w,.114,.081],.028,hair,'wool',.004);
    k.rod('Flequillo',[s*.018*w,.24,.065],[s*.064*w,.154,.105],.036,tint(hair,1.11),'wool',.002,6);
  }
}

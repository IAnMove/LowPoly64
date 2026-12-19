import { isPainted } from '../shared/game-art.js';
import { mid, tint } from './kit.js';
import { livery, scarf, pendant } from './portrait-garb.js';
import { travelingCloth, tunic } from './cloth.js';
import { satchel } from './ornaments.js';
import { backpack } from './pack-gear.js';

const ink='#29232b';

export function outerwear(k,a,fit,shade,trim) {
  const {depth:d,shoulders:w,hips,waist,seated,length}=fit;
  const gear=a.gear??[];
  const painted=isPainted(k.map.world?.art);
  if(a.outfit==='tunic'){
    if(painted||a.hem!=null||a.flare!=null)livery(k,a,fit,shade,trim);
    else tunic(k,fit,shade,trim);
  }
  travelingCloth(k,fit,gear,trim,a.outfit==='tunic'||gear.includes('epaulets'));
  if(gear.includes('satchel'))satchel(k,fit,trim);
  const vest=gear.includes('vest');
  const f=d*.16+(vest?.029:0);
  if(vest){
    k.shape('Chaleco',[0,0,0],[
      [.886+length,.25*hips,.177*d],[1.046,.241*waist,.18*d],
      [1.223,.248*w,.186*d],[1.368,.263*w,.168*d],[1.441,.183*w,.128*d]
    ],trim,'wool',null,16);
    for(const s of [-1,1]){
      k.rod('Ribete del chaleco',[s*.025,1.237,.185*d],[s*.115*w,1.445,.1*d],.015,shade,'wool');
      k.box('Bolsillo de pecho',[s*.122*w,1.185,.161*d],[.118*w,.124,.038],tint(trim,.85),'wool',[0,.36*s,0]);
      k.box('Solapa de bolsillo',[s*.126*w,1.227,.183*d],[.125*w,.039,.023],tint(trim,1.29),'wool',[0,.36*s,0]);
    }
    k.rod('Cierre',[0,.902+length,.18*d],[0,1.25,.192*d],.009,ink);
  }
  if(gear.includes('backpack')||a.attach?.some(pin=>pin.slot==='pack')){
    backpack(k,fit,trim,shade,a.detail!==false);
    for(const s of [-1,1]){
      k.rod('Tirante',[s*.144*w,1.387,-.221*d],[s*.157*w,1.478,.009],.028,ink,'wool');
      k.rod('Tirante',[s*.157*w,1.478,.009],[s*.171*w,1.313,f*.819],.028,ink,'wool');
      k.rod('Tirante',[s*.171*w,1.313,f*.819],[s*.211*w,1.1,f*.58],.026,ink,'wool');
      k.rod('Tirante',[s*.211*w,1.1,f*.58],[s*.182*w,1.015,-.221*d],.021,ink,'wool');
      k.box('Ajustador',[s*.18*w,1.239,f*.802],[.061,.038,.025],'#beb295',null,[0,.462*s,0]);
    }
  }
  if(gear.includes('apron')){
    const apronZ=f+.038;
    k.box('Peto',[0,1.147,apronZ],[.308*w,.332,.027],trim,'wool');
    const hem=seated?.889:.627;
    k.box('Delantal',[0,(hem+1.153)*.5,apronZ],[.521*hips,1.153-hem,.027],trim,'wool',[seated?-.253:-.12,0,0]);
    k.box('Bolsillo central',[0,1.047,apronZ+.023],[.249*w,.121,.016],tint(trim,.78),'wool');
    for(const s of [-1,1])k.rod('Tira',[s*.118*w,1.303,apronZ],[s*.097*w,1.471,.064],.013,trim,'wool');
  }
  if(gear.includes('belt')){
    k.cylinder('Cinturón',[0,1.004,0],.246*waist,.255*hips,.074,ink,'leather',null,16).scale=[1,1,.76*d/waist];
    k.box('Hebilla',[0,1.008,f+.025],[.108,.071,.034],'#bd9c56',painted?'patina':null);
    k.box('Pasador',[0,1.008,f+.047],[.069,.037,.012],ink);
  }
  if(gear.includes('lanyard')&&painted&&k.map.world.theme)pendant(k,fit,shade);
  else if(gear.includes('lanyard')){
    const z=f+(gear.includes('apron')?.069:.042);
    for(const s of [-1,1]) k.rod('Cordón',[s*.086,1.464,.109],[0,1.198,z],.0079,trim);
    k.box('Credencial',[0,1.147,z],[.079,.104,.012],'#efebdc');
    k.box('Banda',[0,1.183,z+.008],[.079,.024,.009],shade);
    k.box('Retrato',[-.014,1.14,z+.008],[.031,.037,.009],'#727183');
  }
  if(gear.includes('scarf') && a.outfit!=='overcoat'){
    if(painted)return scarf(k,fit,shade,trim);
    k.cylinder('Bufanda',[0,1.472,.016],.132,.172,.12,trim,'wool',null,15);
    k.box('Pliegue',[-.083,1.294,f+.024],[.114,.333,.039],trim,'wool',[.049,0,-.17]);
    k.box('Raya',[-.106,1.172,f+.044],[.113,.025,.01],shade,'wool',[.049,0,-.17]);
  }
}

export function skirt(k,fit,color,stride) {
  const {hips:w,depth:d,length,seated}=fit;
  // Move the front hem forward over the knees of a seated actor. The
  // standing hem widens with the stride rather than clipping the shins.
  const rows=seated?
    [[.765,.267*w,.33,.198],[.896,.29*w,.343,.193],[.969,.253*w,.165*d],[1.009,.249*w,.16*d]]:
    [[.472+length,.32*w,.215*d+stride*.61,.029],[.728+length,.291*w,.197*d+stride*.32],
      [.919+length,.252*w,.17*d],[1.031,.233*fit.waist,.159*d]];
  k.shape('Falda',[0,0,0],rows,color,'wool',null,16);
}

export function handDetails(k,a,position,side,gesture,skin,shade) {
  const wave=gesture==='wave',point=gesture==='point';
  const open=wave||point;
  const forward=a.pose==='offer'||a.pose==='sit'||a.pose==='eat'||a.pose==='push'||a.pose==='carry'||gesture==='reach';
  const glove=a.gear?.includes('gloves'), color=glove?tint(shade,.61):skin;
  const [x,y,z]=position;
  k.ball('Palma',position,open?[.056,.059,.03]:gesture==='offer'?[.07,.037,.084]:[.053,.066,.055],color);
  if(a.detail===false&&!open)return;
  if(wave){
    for(let i=0;i<4;i++){
      const t=i-1.5;
      k.rod('Dedo',[x+t*.021,y+.029,z],[x+t*.031,y+.115-Math.abs(t)*.011,z+.008],.014,color,null,.011);
    }
  }else if(point){
    k.rod('Índice',[x,y+.027,z],[x+.094*side,y+.047,z+.086],.016,color,null,.012);
    for(let i=0;i<3;i++)k.ball('Dedo',[x+.028*side,y-.018*i,z+.019],[.026,.018,.024],color);
  }else{
    for(let j=0;j<4;j++) k.ball('Dedo',[x+(j-1.5)*.021,y+(forward?0:-.047),
      z+(forward?.066:.018)],forward?[.014,.018,.052]:[.014,.039,.029],color);
  }
  k.ball('Pulgar',[x-side*.043,y+.014,z+.035],[.027,.023,.042],color);
}

export function shorts(k,hip,knee,foot,cloth,skin,limb,r) {
  const hem=mid(hip,knee,.66);
  limb(k,'Muslo',hip,hem,.12*r,.111*r,cloth);
  k.rod('Dobladillo',mid(hip,knee,.592),hem,.116*r,tint(cloth,.83),'wool',.115*r);
  limb(k,'Rodilla',mid(hip,knee,.562),knee,.085*r,.072*r,skin,'skin');
  limb(k,'Pantorrilla',knee,foot,.081*r,.052*r,skin,'skin');
  k.rod('Calcetín',mid(knee,foot,.636),foot,.064*r,'#ede5d3','wool',.063*r);
}

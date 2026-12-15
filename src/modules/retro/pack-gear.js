import { loft, tint } from './kit.js';
import { packOrigin, packSize } from './body-fit.js';

function panel(k,name,center,size,color,cloth,rotation){
  const [x,y,z]=size.map(n=>n/2);
  const rows=[[-y,x*.9,z*.87],[-y*.77,x,z],[y*.7,x,z],[y,x*.96,z*.94]];
  const round=v=>Math.abs(v)<1e-8?0:Math.sign(v)*Math.pow(Math.abs(v),.34);
  const geometry=loft(rows,k.map.era==='ps1'?12:20,(p,uv,t,j)=>{
    p[0]=round(Math.sin(t))*rows[j][1];
    p[2]=round(Math.cos(t))*rows[j][2];
  });
  k.custom(name,center,geometry,color,cloth,rotation);
}

export function backpack(k,fit,trim,shade,detail){
  const [,top,z]=packOrigin(fit),size=packSize(fit),[w,h,d]=size;
  const rear=z-d/2,ink='#2e2827',leather='#62432c';
  const face=tint(trim,.80),edge=tint(trim,.53);
  const canvas=['wool',2,1,{work:{part:'bag'}}];
  panel(k,'Mochila',[0,top-h/2,z],size,trim,canvas);
  const tail=top-h;
  panel(k,'Tapa',[0,top-.10,rear-.008],[w*.996,.176,.049],tint(trim,1.16),canvas,[-.112,0,0]);
  panel(k,'Bolsillo exterior',[0,tail+.144,rear-.029],[w*.79,.191,.092],face,canvas);
  if(!detail)return;
  // A dark lining and rolled edges at the actual support plane. The lip
  // has the same height with loose cargo, bound cargo and an empty bag.
  k.box('Boca',[0,top-.002,z],[w*.855,.006,d*.79],ink,'leather');
  for(const s of [-1,1]){
    k.rod('Ribete del saco',[-w*.425,top,z+s*d*.422],[w*.425,top,z+s*d*.422],.006,edge,'wool');
    const x=s*w*.293;
    k.box('Correa de cierre',[x,top-.166,rear-.036],[.036,.19,.018],leather,'leather',[-.072,0,0]);
    k.box('Hebilla de mochila',[x,top-.161,rear-.048],[.054,.041,.013],'#c4a56b','metal');
    k.box('Lengüeta',[x,top-.157,rear-.056],[.033,.023,.009],ink);
    k.ball('Remache de mochila',[x,top-.222,rear-.047],[.007,.007,.004],'#ab9860','metal');
  }
  k.rod('Cremallera del bolsillo',[-.33*w,tail+.192,rear-.074],[.33*w,tail+.192,rear-.074],.006,ink);
  k.box('Tirador de mochila',[-.235*w,tail+.174,rear-.08],[.015,.043,.008],'#ccb87a','metal',[0,0,.19]);
  k.box('Parche',[0,tail+.123,rear-.073],[.114,.061,.009],shade,'wool');
  k.box('Etiqueta de lona',[0,tail+.123,rear-.08],[.09,.033,.007],'#d2c19a','wool');
  k.rod('Refuerzo inferior',[-w*.365,tail+.051,rear-.051],[w*.365,tail+.051,rear-.051],.012,leather,'leather');
}

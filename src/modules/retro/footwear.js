import { sole } from './limb-ik.js';
import { tint } from './kit.js';

// The contact target is always the point directly below the ankle plus
// sole.forward. Wheels and blades replace part of the boot's height.
export function footwear(k,a,foot,s,ink,trim){
  const [x,y,z]=foot,turn=[0,s*.106,0];
  const type=a.shoes;
  if(!type||type==='shoes'){
    k.ball('Zapato',[x,y-.033,z+.057],[.09,.086,.157],ink,'wool',turn);
    k.box('Suela',[x,y-sole.drop,z+sole.forward],[.169,sole.height,.273],'#191921',null,turn);
    return;
  }
  const sin=Math.sin(turn[1]),cos=Math.cos(turn[1]);
  const ground=y-sole.drop-sole.height/2;
  const point=(u,h,d)=>[x+cos*u+sin*d,ground+h,z+sole.forward+cos*d-sin*u];
  const boot=type==='boots',roller=type==='rollers';
  const rise=boot?0:.081;
  const accent=boot?'#dcaf6c':trim;
  const upper=boot?'#5c412e':tint(a.color??ink,.62);
  k.box('Suela',point(0,rise+.016,0),[.167,.032,.285],ink,null,turn);
  k.ball('Puntera',point(0,rise+.072,.027),[.089,.066,.136],upper,'leather',turn);
  k.ball('Talón',point(0,rise+.083,-.071),[.088,.08,.08],upper,'leather',turn);
  if(boot){
    k.shape('Caña',point(0,0,-.061),[[.064,.082,.09],[.165,.081,.087],[.316,.099,.113]],upper,'leather',turn,10);
    k.cylinder('Vuelta',point(0,.307,-.061),.106,.102,.056,ink,'leather',turn);
    k.cylinder('Ribete',point(0,.313,-.061),.109,.108,.013,accent,null,turn);
    k.box('Hebilla',point(s*.083,.138,-.036),[.027,.049,.059],accent,'metal',turn);
    return;
  }
  k.cylinder('Cierre',point(0,.231,-.053),.101,.09,.039,accent,'leather',turn);
  k.box('Lengüeta',point(0,.206,.036),[.096,.036,.134],tint(trim,.9),null,[-.34,turn[1],0]);
  if(roller){
    const spoke=[0,turn[1],Math.PI*.5];
    for(const d of [-.092,.092]){
      k.box('Eje',point(0,.072,d),[.157,.041,.045],'#434158',null,turn);
      for(const side of [-1,1]){
        k.cylinder('Rueda',point(.071*side,.043,d),.043,.043,.044,accent,null,spoke,10);
        if(a.detail!==false)k.cylinder('Cubo',point(.094*side,.043,d),.02,.02,.005,ink,'metal',spoke,8);
      }
    }
    k.ball('Freno',point(0,.039,.127),[.027,.027,.028],ink);
  }else{
    for(const d of [-.078,.071])
      k.box('Soporte',point(0,.056,d),[.023,.06,.044],'#818896','metal',turn);
    k.box('Patín',point(0,.017,.007),[.012,.034,.32],'#badbed','metal',turn);
    k.rod('Punta',point(0,.019,.164),point(0,.054,.184),.011,'#badbed','metal',.007,6);
  }
}

// Keep older plans unmodified. In a styled set a skating pose can be
// civilian, independent of the hockey outfit or a hand-held accessory.
export function dressForScene(row,ground){
  if(row.pose!=='skate')return;
  const hockey=row.outfit==='hockey'||row.prop==='stick';
  row.shoes??=hockey||ground==='ice'||ground==='snow'?'blades':'rollers';
  if(!hockey||row.targets?.rightHand||row.attach?.some(pin=>pin.slot==='hand'))row.prop??='none';
}

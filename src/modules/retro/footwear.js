import { isPainted } from '../shared/game-art.js';
import { sole } from './limb-ik.js';
import { loft, tint } from './kit.js';

// The contact target is always the point directly below the ankle plus
// sole.forward. Wheels and blades replace part of the boot's height.
export function footwear(k,a,foot,s,ink,trim){
  const [x,y,z]=foot,turn=[0,s*.106,0];
  const type=a.shoes;
  const painted=isPainted(a.world?.art);
  if(painted&&(!type||type==='shoes'||type==='boots')){
    const boot=type==='boots',toe=boot?'#654735':tint(ink,1.58);
    const origin=[x,y-sole.drop-sole.height*.5,z+sole.forward];
    // Match the IK ground exactly, with a round toe and a narrower heel.
    const make=(name,rows,color,surface)=>k.custom(name,origin,loft(rows,16,(p,uv,theta)=>{
      p[0]*=1+.087*Math.cos(theta)+.119*Math.sin(2*theta)**2;
      if(p[2]>.097)p[1]+=(p[2]-.097)*.214;
    }),color,surface,turn);
    make('Suela',[[0,.079,.146],[.011,.086,.153],[.026,.086,.153],[.033,.082,.15]],ink,'leather');
    make('Cerco',[[.024,.086,.153],[.031,.086,.153]],boot?'#92705a':'#5c5260','leather');
    make('Puntera',[[.031,.083,.15],[.056,.082,.149],[.077,.08,.134,-.01],[.101,.075,.109,-.029],
      [.137,.074,.083,-.059],[.151,.072,.077,-.063]],toe,'leather');
    const calf=[x-.061*Math.sin(turn[1]),origin[1],origin[2]-.061*Math.cos(turn[1])];
    if(boot){
      k.shape('Caña',calf,[[.096,.076,.084],[.143,.085,.091],[.172,.081,.084],[.204,.09,.092],
        [.26,.095,.1],[.322,.103,.109]],toe,'leather',turn,14);
      k.shape('Vuelta',calf,[[.272,.107,.116],[.283,.11,.119],[.323,.108,.115],[.329,.1,.108]],tint(toe,.73),'leather',turn,14);
      k.shape('Ribete',calf,[[.277,.11,.118],[.286,.111,.12]],trim,'patina',turn,14);
    }
    k.shape('Correa',calf,[[.117,.086,.091],[.145,.088,.092]],tint(toe,.55),'leather',turn,12);
    k.box('Hebilla',[calf[0]+s*.049,calf[1]+.131,calf[2]+.073],[.041,.033,.014],boot?trim:'#af967c','metal',[0,s*.627,0]);
    return;
  }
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

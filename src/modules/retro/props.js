import { Box3, Vector3 } from 'three';
import { realmProp } from './realm-props.js';
import { realmOf } from './realms.js';
import { makeRoof } from './roofs.js';
import { makeAwning } from './awning.js';
import { plant } from './nature.js';
import { Kit, rad } from './kit.js';
import { exterior } from './exterior.js';
import { solidKinds, primitiveSize } from './solid-fields.js';
import { handleMeshes, cylinderSides } from './solid-mesh.js';
import { landform } from './landforms.js';
import { facePlate } from './inset.js';
import { hungCloth } from './cloth.js';
import { blockMesh } from './block-mesh.js';
import { makeSolid } from './solids.js';
import { palm } from './palm.js';
import { room,indoorLamp,cabinet } from './room.js';

const dark='#2a282c', steel='#aaa3a0', ivory='#f3e5cb', snow='#fffaff', red='#b23028';

export function makeProp(map,spec,rng,winter) {
  const t=realmOf(map.world);
  if(t){
    const shade={apartment:t.stone,column:t.stone,roof:t.roof,awning:t.fabric,
      sign:t.fabric,shard:t.jewel,lathe:t.stone,cone:t.roof,cylinder:t.stone,sphere:t.metal,box:t.stone,table:t.wood,bench:t.wood,chair:t.wood,
      crag:t.deep,rock:t.stone,oak:t.plant,cloth:t.fabric,beam:t.wood,lamp:t.lightColor};
    const surface={box:'ashlar',lathe:'ashlar',cylinder:'ashlar',sphere:'patina',cone:'shingles',roof:'shingles',cloth:'damask',beam:'timber'};
    const trim=spec.kind==='apartment'?t.roof:spec.kind==='awning'?t.metal:undefined;
    spec={...spec,color:spec.color??shade[spec.kind],trim:spec.trim??trim,material:spec.material??surface[spec.kind]};
  }
  if(solidKinds.includes(spec.kind))return makeSolid(map,spec);
  const {kind,x,z,y=0,yaw=0,scale=1,color:c,label}=spec;
  const k=new Kit(label||kind,map);
  const box=(...args)=>k.box(...args);
  const [w,h,d]=primitiveSize(spec);
  const made=realmProp(k,spec,[w,h,d],rng);
  if(made)return made;
  if(kind==='room'||(spec.indoor&&kind==='lamp'&&y<1.8&&!spec.size&&spec.height==null&&spec.radius==null)){
    if(kind==='room')room(k,spec);
    else indoorLamp(k,c);
    return k.build([x,y,z],yaw,scale);
  }
  // Dimensioned posts are base-anchored. Leave the existing utility
  // pole, with its crossarm and insulators, intact when no size is given.
  if(kind==='pole'&&(spec.height!=null||spec.radius!=null||spec.size)){
    const rx=-(spec.pitch??0)*rad,rz=(spec.roll??0)*rad;
    const dy=h*.5*Math.cos(rz);
    const center=[-h*.5*Math.sin(rz),dy*Math.cos(rx),dy*Math.sin(rx)];
    k.cylinder('Poste',center,w/2,w/2,h,c??'#52483f',spec.material,[rx,0,rz],12).scale=[1,1,d/w];
    return k.build([x,y,z],yaw,scale);
  }
  if(exterior(k,spec,rng,winter)){
    // Legacy exterior props use authored local dimensions. Honor explicit
    // sizes before yaw, retaining the trunk/base pivot and random silhouette.
    if(spec.size && ['cabin','pine','birch','kiosk'].includes(kind)) {
      const model=k.build();
      const bounds=new Box3().setFromObject(model,true);
      const extent=bounds.getSize(new Vector3());
      model.scale.set(w/extent.x,h/extent.y,d/extent.z).multiplyScalar(scale);
      model.position.set(x,y,z);
      model.rotation.y=yaw*rad;
      return model;
    }
    const group=k.build([x,y,z],yaw,scale);
    if(kind==='bridge' && spec.size) group.scale.set(w/3,h/1.14,d/7.33).multiplyScalar(scale);
    return group;
  }
  switch (kind){
    case 'table':case 'counter':case 'bench':case 'chair':{
      const chair=kind==='chair',bench=kind==='bench',counter=kind==='counter';
      const [width,height,depth]=[w,h,d];
      const metal=chair?(c??red):steel;
      box('Tablero',[0,height-.032,0],[width,.064,depth],c??(chair?ivory:'#dfad89'),chair?null:'wool');
      if(counter){
        box('Frente',[0,height/2-.032,0],[width-.09,height-.064,depth-.08],c??red,'wool');
        if(spec.indoor&&!label)cabinet(k,width,height,depth,c);
        else if(label)box('Rótulo',[0,height*.55,depth/2],[width*.83,height*.41,.05],c??red,'text:'+label);
      }else for(const s of [-1,1]){
        for(const t of [-1,1])k.cylinder('Pata',[s*width*.39,height/2,t*depth*.39],.024,.028,height,metal);
        if(chair||bench) k.rod('Respaldo',[s*width*.39,height-.055,-depth*.417],[s*width*.39,height+.537,-depth*.5],.022,metal);
      }
      if(chair||bench) {
        box('Respaldo',[0,height+.482,-depth*.48],[width,.125,.061],c??red);
        if(chair) for(const t of [-1,0,1]) k.rod('Barrote',[t*.096,height,-.214],[t*.096,height+.427,-.248],.014,metal);
      }
      break;
    }
    case 'tray':
      box('Bandeja',[0,.015,0],[.54,.03,.349],c??red);
      if(spec.empty&&!label){
        box('Fondo',[0,.032,0],[.504,.006,.311],c??'#838888','metal');
        for(const s of [-1,1]){
          box('Borde',[s*.26,.036,0],[.019,.025,.345],c??red);
          box('Borde',[0,.036,s*.165],[.52,.025,.019],c??red);
        }
      }else box('Papel',[0,.032,0],[.506,.006,.326],'#844080','text:'+(label??'BON APPÉTIT'));
      if(!spec.empty){food(k,'burger',[-.09,.036,.034]);food(k,'cup',[.156,.035,-.061]);}
      break;
    case 'burger':case 'cup':case 'plate':case 'bottle':case 'fruit':food(k,kind,[0,0,0]);break;
    case 'tv':case 'radio':{
      const tv=kind==='tv';
      box('Caja',[0,tv?.29:.173,0],[.746,tv?.58:.346,tv?.45:.226],c??dark);
      if(tv){
        box('Marco',[-.055,.287,.229],[.566,.463,.044],steel);
        box('Pantalla',[-.055,.287,.256],[.534,.418,.025],'#535872','wool');
      }else {
        for(const s of [-1,1]){
          k.cylinder('Altavoz',[s*.218,.16,.122],.12,.12,.038,steel,null,[Math.PI/2,0,0]);
          k.cylinder('Cono',[s*.218,.16,.141],.103,.103,.038,dark,'wool',[Math.PI/2,0,0]);
        }
        box('Casete',[0,.113,.124],[.169,.101,.03],steel);
        box('Asa',[0,.423,0],[.36,.026,.057],dark);
        for(const s of [-1,1])box('Soporte',[s*.174,.382,0],[.027,.1,.041],dark);
      }
      for(let j=0;j<3;j++)k.cylinder('Dial',[tv?.285:(j-1)*.056,tv?.371-j*.09:.265,tv?.233:.136],.024,.024,.044,steel,null,[Math.PI/2,0,0]);
      break;
    }
    case 'tapes':
      box('Bandeja',[0,.047,0],[.625,.094,.28],'#a17a59');
      for(let i=0;i<15;i++) box('VHS',[(i-7)*.038,.155,0],[.035,.199,.16],[red,steel,dark,'#246094','#d09843'][i%5],null,[-.12,0,0]);
      box('Cartel',[0,.064,.148],[.465,.074,.026],c??dark,'text:'+(label??'VIDEO'));
      break;
    case 'awning':makeAwning(k,spec);break;
    case 'goal':
      for(const s of [-1,1]) k.rod('Poste',[s*.915,0,0],[s*.915,1.22,0],.038,red);
      box('Travesaño',[0,1.22,0],[1.9,.072,.077],red);
      for(let i=-6;i<=6;i++) k.rod('Red',[i*.15,0,-.8],[i*.15,1.196,0],.009,steel);
      for(let j=0;j<=8;j++)box('Red',[0,j*.15,-.8+j*.1],[1.8,.013,.012],steel);
      break;
    case 'palm':
      palm(k,spec,rng);
      break;
    case 'tree':
      k.cylinder('Tronco',[0,.38,0],.078,.104,.76,dark);
      for(let i=0;i<4;i++) k.cylinder('Ramas',[0,.856+i*.439,0],.04,.81-i*.146,1.176,c??'#295535','wool');
      for(let i=0;i<31;i++){
        const r=.703-i*.018;
        k.ball('Adorno',[r*Math.sin(i),.411+.066*i,r*Math.cos(i)],[.065,.07,.065],[red,'#e7b53c','#885ab3',snow][i%4]).materialType='Basic';
      }
      break;
    case 'chandelier':
      k.cylinder('Bronce',[0,.23,0],1.22,1.15,.137,'#88552e');
      k.cylinder('Soporte',[0,.835,0],.091,.108,1.15,'#65432e');
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        k.cylinder('Luz',[1.13*Math.sin(a),.542,1.13*Math.cos(a)],.102,.098,.5,'#ffecb3').materialType='Basic';
      }
      break;
    case 'arch':
      for(const s of [-1,1]) box('Pilar',[s*2,1.76,0],[.68,3.52,.88],c??ivory,'stone');
      for(let j=0;j<14;j++){
        const t=(j+.5)*Math.PI/14;
        box('Dovela',[2*Math.cos(t),3.5+2*Math.sin(t),0],[.68,.54,.88],c??ivory,'stone',[0,0,t]);
      }
      break;
    case 'window':
      box('Exterior',[0,h/2,0],[w,h,d],c??'#c1d9ee',map.world?null:['flats',2,2]).materialType='Basic';
      for (const i of [-1,0,1]) box('Marco',[i*w*.49,h/2,d*.58],[.071,h,.091],ivory);
      for (const i of [0,.71,1]) box('Marco',[0,h*i,d*.58],[w,.073,.091],ivory);
      break;
    case 'sign':box('Rótulo',[0,h/2,0],[w,h,d],c??red,label?'text:'+label:null).materialType='Basic';break;
    case 'beam': {
      const [ex,ey,ez]=spec.end;
      const a=spec.standoff??[0,0,0],b=[ex-x,ey-y,ez-z];
      const tip=b.map((v,i)=>v+a[i]),r=(spec.radius??.04)*scale;
      k.rod('Barra',a,tip,r,c??steel,spec.material);
      if(spec.standoff){
        k.rod('Separador',[0,0,0],a,r*.72,c??steel,spec.material);
        k.rod('Separador',b,tip,r*.72,c??steel,spec.material);
      }
      return k.build([x,y,z]);
    }
    case 'oak':case 'patch':case 'rock':
      plant(k,spec,rng,[-(spec.pitch??0)*rad,0,(spec.roll??0)*rad]);
      break;
    case 'crag':case 'shard':case 'column':
      landform(k,spec,rng,[-(spec.pitch??0)*rad,0,(spec.roll??0)*rad]);
      break;
    case 'cloth':
      k.custom('Tela',[0,0,0],hungCloth(spec.size??[1,1,.18],spec.cut,map.era==='ps1'),
        c??ivory,spec.material??'canvas',[-(spec.pitch??0)*rad,0,(spec.roll??0)*rad]);
      break;
    case 'box':
    case 'cone':
    case 'cylinder':
    case 'sphere': {
      // Positive slope means rising along +Z. A right-handed rotation
      // about X lowers that end, so negate the angle at the renderer boundary.
      const tilt=[-(spec.pitch??0)*rad,0,(spec.roll??0)*rad];
      if(kind==='box'){
        const mesh=blockMesh(spec);
        if(mesh)k.custom('Caja',[0,0,0],mesh,c??ivory,spec.material,tilt);
        else box('Caja',[0,0,0],[w,h,d],c??ivory,spec.material,tilt);
        if(spec.panel)facePlate(k,spec,[w,h,d],tilt);
      }
      if(kind==='cone'){
        const top=(spec.taper??0)*w/2;
        k.cylinder('Cono',[0,0,0],top,w/2,h,c??ivory,spec.material,tilt,12).scale=[1,1,d/w];
      }
      if(kind==='cylinder'){
        // A wheel turned onto its side needs vertices on both ±X rims.
        const segments=cylinderSides(spec);
        k.cylinder('Cilindro',[0,0,0],w/2,w/2,h,c??ivory,spec.material,tilt,segments).scale=[1,1,d/w];
      }
      if(kind==='sphere')k.ball('Esfera',[0,0,0],[w/2,h/2,d/2],c??ivory,spec.material,tilt);
      if(spec.handle)for(const mesh of handleMeshes(spec,map.era))
        k.custom('Asa',[0,0,0],mesh,c??ivory,spec.material,tilt);
      return k.build([x,spec.y??h*scale/2,z],yaw,scale);
    }
    case 'roof':
      makeRoof(k,spec);
      break;
    default:throw new Error('Unknown prop');
  }
  return k.build([x,y,z],yaw,scale);
}
export function food(k,kind,[x,y,z]) {
  const pos=(h,dx=0,dz=0)=>[x+dx,y+h,z+dz];
  if(kind==='glass'||kind==='cup'){
    const cup=kind==='cup';
    k.cylinder('Vaso',pos(.064),.049,.032,.128,cup?ivory:'#bbceda').opacity=cup?1:.4;
    if(cup){
      k.cylinder('Banda',pos(.059),.044,.039,.037,red);
      k.cylinder('Tapa',pos(.131),.052,.049,.008,ivory);
      k.rod('Pajita',pos(.131),pos(.216,.022,0),.004,red);
    }else k.cylinder('Sidra',pos(.039),.038,.029,.074,'#f3b35a');
  } else if (kind==='burger') {
    k.cylinder('Pan',pos(.016),.084,.078,.032,'#d69149');
    k.cylinder('Carne',pos(.046),.085,.087,.031,'#6d3321');
    k.box('Queso',pos(.064),[.153,.008,.147],'#f6bb28',null,[0,.452,0]);
    k.ball('Pan',pos(.078),[.091,.052,.09],'#dba554');
    for(let i=0;i<16;i++){
      const r=.068*Math.sqrt(i/16);
      k.ball('Sésamo',pos(.078+.052*Math.sqrt(1-(r/.09)**2),r*Math.sin(i*2.39),r*Math.cos(i*2.39)),[.003,.0015,.005],ivory);
    }
  } else if(kind==='bottle'){
    k.shape('Botella',pos(0),[[0,.047,.047],[.21,.047,.047],[.25,.019,.019],[.335,.017,.017]],'#294330');
    k.cylinder('Etiqueta',pos(.113),.048,.048,.095,ivory);
    k.cylinder('Sello',pos(.31),.019,.02,.062,'#bc973b');
  } else {
    k.cylinder('Plato',pos(.013),.158,.117,.026,ivory);
    k.cylinder('Borde',pos(.026),.146,.146,.003,'#686d88');
    k.cylinder('Loza',pos(.028),.137,.136,.003,ivory);
    if(kind==='fruit') for(let i=0;i<7;i++)
      k.ball('Mandarina',pos(i?.065:.105,.08*Math.sin(i*1.04),.08*Math.cos(i*1.04)),[.045,.04,.045],'#e28427');
  }
}

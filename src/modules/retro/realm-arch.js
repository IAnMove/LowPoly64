import { tint } from './kit.js';
import { extrude } from './solid-mesh.js';

const pi=Math.PI;
const ellipse=(w,h,steps)=>Array.from({length:steps},(_,i)=>[w*Math.cos(2*pi*i/steps),h*Math.sin(2*pi*i/steps)]);
// Normalise before triangulation. Extremely small and very tall inserts must
// have the same topology, UV seams and edge normals as a doorway in metres.
function plate(k,name,path,[x,y,z],[w,h,d],c,surface){
  const geom=extrude({profile:path,depth:1});
  geom.vertices=geom.vertices.map(([u,v,f])=>[u*w,v*h,f*d]);
  return k.custom(name,[x,y,z],geom,c,surface);
}

export function rosette(k,spec,t,[w,h,d]){
  const n=k.map.era==='ps1'?20:32;
  const outer=spec.trim??t.metal;
  const inset=(key,r,z,depth,c,skin)=>plate(k,key,ellipse(r,r,n),[0,h/2,z*d],[w,h,d*depth],c,skin);
  inset('Piedra labrada',.5,-.05,.9,t.stone,'ribs');
  inset('Filete de bronce',.472,.398,.12,outer,'patina');
  inset('Cerco',.444,.44,.08,t.deep,'metal');
  const c=spec.color??t.glass;
  const rose=inset('Vidriera radial',.423,.475,.05,c,['rose-glass',1,1,{finish:spec.finish,part:true}]);
  k.emitter(rose,c,spec.glow??.64,.52);
  // Raised tracery casts real shadows and remains visible in profile.
  for(let i=0;i<8;i++){
    const a=pi*(i+.5)/4,dx=w*Math.cos(a),dy=h*Math.sin(a);
    k.rod('Nervio',[.32*dx,h*.5+.32*dy,d*.47],[.446*dx,h*.5+.446*dy,d*.47],
      Math.min(d*.028,w*.012,h*.012),outer,'patina',undefined,5);
  }
}

export function bookcase(k,spec,t,[w,h,d],y=0){
  const c=spec.color??t.wood,trim=spec.trim??t.metal;
  const stock=spec.stock??'books';
  const planks=spec.material??'timber';
  const skin=stock==='empty'?planks:'stock-'+stock;
  const panel=k.box('Fondo',[0,y+h*.5,-d*.26],[w*.93,h*.96,d*.36],tint(c,.71),skin);
  if(stock==='candles'||spec.glow>0)k.emitter(panel,spec.trim??t.lightColor,spec.glow??.48,.46);
  for(const s of [-1,1]){
    k.box('Costado',[s*w*.464,y+h*.5,0],[w*.072,h,d],c,planks);
    k.box('Cuarterón',[s*w*.454,y+h*.5,d*.48],[w*.026,h*.92,d*.04],trim,'patina');
  }
  for(let i=0;i<4;i++){
    const height=y+h*(.029+i*.314);
    k.box('Balda',[0,height,0],[w*.91,.053*h,d],c,planks);
    k.box('Canto',[0,height+.017*h,.487*d],[w*.913,.014*h,.024*d],trim,'patina');
    if(i===3||stock==='empty')continue;
    // Clusters on different levels in front of the stocked rear plane.
    const x=(i===1?.26:-.27)*w;
    if(stock==='books'){
      for(let j=0;j<3;j++){
        const hue=[t.roof,t.fabric,t.wood][(j+i)%3];
        k.box('Volumen',[x+w*.06*j,height+h*.133,d*.133],[w*.057,h*.216,d*.33],hue,'grimoire');
      }
    }else{
      const wax=stock==='candles';
      const hue=wax?'#ffe6b3':[t.jewel,t.glass,t.lightColor][i];
      const b=height+.026*h;
      for(let j=0;j<2;j++){
        const radius=Math.min(.04*w,.17*d),px=x+j*.115*w,hh=h*(j?.13:.18);
        k.cylinder(wax?'Cirio':'Frasco',[px,b+hh/2,.22*d],radius*(wax?1:.86),radius,hh,hue,wax?'canvas':'opal',null,7);
        const tip=k.cylinder(wax?'Mecha':'Cuello',[px,b+hh*1.14,.22*d],radius*(wax?.08:.51),radius*.46,hh*.31,
          wax?t.lightColor:trim,null,null,6);
        if(wax&&spec.glow!==0)tip.materialType='Basic';
      }
    }
  }
}

export function arcade(k,spec,t,[w,h,d]){
  const shape=spec.crown??'point';
  const flat=shape==='flat',point=shape==='point';
  const inside=spec.infill??(spec.stock?'shelves':'open');
  const wall=spec.color??t.stone,trim=spec.trim??t.metal;
  const ink=tint(wall,.47),deep=t.deep;
  const skin=spec.material==='stained'?'ashlar':spec.material??'ashlar';
  const steps=k.map.era==='ps1'?12:20;
  const spring=flat?.835:point?.56:.605;
  const y=spring*h;
  function crown(r,top){
    if(flat)return [[r,top],[-r,top]];
    return Array.from({length:steps+1},(_,i)=>{
      const a=i/steps*pi,dx=Math.cos(a),dy=Math.sin(a);
      const rise=point?dy*.54+(1-Math.abs(dx))*.46:dy;
      return [r*dx,spring+(top-spring)*rise];
    });
  }
  function band(name,outer,inner,hi,lo,z,depth,c,surface){
    const path=[...crown(outer,hi),...crown(inner,lo).reverse()];
    return plate(k,name,path,[0,0,z*d],[w,h,d*depth],c,surface);
  }
  // Masonry follows the outer curve. The chapel or alley can continue
  // on either side while the aperture still admits light and actors.
  const surround=spec.surround??spec.spandrel;
  if(surround==='wall'||surround==='ruin'){
    const top=surround==='ruin'&&!flat?
      [[-.5,.746],[-.44,.746],[-.44,.829],[-.36,.829],[-.36,.906],[-.274,.906],
       [-.274,.975],[-.177,.975],[-.177,1],[.261,1],[.261,.963],[.353,.963],
       [.353,.899],[.462,.899],[.462,.814],[.5,.814]]:[[-.5,1],[.5,1]];
    const path=[...crown(.423,.915),[-.5,flat?.915:spring],...top,[.5,flat?.915:spring]];
    plate(k,'Enjuta',path,[0,0,-.074*d],[w,h,d*.64],wall,skin);
    if(surround==='wall')k.box('Cornisa',[0,h*.979,-d*.046],[w,.042*h,d*.788],ink,'ashlar');
    for(const s of [-1,1])k.box('Muro',[s*.443*w,y*.5,-.074*d],[.114*w,y,d*.64],wall,skin);
  }
  // Open rings keep a genuine hole in the portal.
  band('Arco',.48,.338,.976,.847,0,.76,wall,skin);
  band('Trasdós',.495,.454,1,.957,0,.86,ink,'ribs');
  band('Bocel',.455,.441,.96,.942,0,.973,trim,'patina');
  band('Intradós',.36,.326,.865,.827,0,.91,tint(wall,1.14),'ribs');
  for(const side of [-1,1]){
    const x=side*w*.409;
    k.box('Jamba',[x,y*.495,0],[w*.148,y*.99,d*.79],wall,skin);
    k.box('Plinto',[x,y*.069,0],[w*.182,y*.138,d],ink,'ashlar');
    k.box('Capitel',[x,y*.963,0],[w*.182,y*.095,d],tint(wall,1.27),'ribs');
    k.box('Imposta',[x,y*.932,0],[w*.182,y*.028,d*.972],trim,'patina');
    for(const a of [-1,1]){
      const pillar=k.cylinder('Baquetón',[x+a*w*.046,y*.517,d*.384],w*.023,w*.026,y*.81,wall,'ribs',null,7);
      pillar.scale=[1,1,d/(w*.291)];
    }
  }
  if(!flat){
    plate(k,'Clave',[[-.047,.988],[.047,.988],[.029,.882],[0,.85],[-.029,.882]],
      [0,0,0],[w,h,d*.993],trim,'patina');
    for(const side of [-1,1]){
      const fin=k.cylinder('Pináculo',[w*.454*side,y+h*.068,0],.003*w,.042*w,h*.138,trim,'patina',null,6);
      fin.scale=[1,1,d/(w*.18)];
    }
  }
  if(inside==='open')return;
  const glass=inside==='glass',door=inside==='gate',shelves=inside==='shelves';
  const path=[[.338,0],...crown(.338,.846),[-.338,0]];
  if(inside!=='bars'){
    const color=glass?(spec.color??t.glass):door?t.wood:shelves?deep:wall;
    const style=glass?'arch-glass':door?'iron-door':shelves?'recess':skin;
    const fill=plate(k,glass?'Vitrales':door?'Portón':'Fondo',path,[0,0,(shelves?-.37:-.09)*d],[w,h,d*.135],
      color,spec.finish?[style,1,1,{part:true,finish:spec.finish}]:style);
    if(glass||!shelves&&spec.glow>0)k.emitter(fill,color,spec.glow??.63,.43);
  }
  if(shelves){
    bookcase(k,{...spec,material:'timber',color:t.wood},t,[w*.662,.95*y,d*.72]);
    if(!flat){
      const size=Math.min(.206*w,.246*h);
      const pane=plate(k,'Óculo',ellipse(.5,.5,16),[0,h*(spring+.122),-.268*d],[size,size,.042*d],
        t.glass,'rose-glass');
      k.emitter(pane,t.glass,spec.glow??.59);
    }
    return;
  }
  if(door){
    k.box('Junta',[0,h*.414,0],[w*.012,h*.823,d*.079],deep,'metal');
    for(const s of [-1,1]){
      for(const row of [.22,.74]){
        k.box('Bisagra',[s*w*.238,y*row,.02*d],[.19*w,h*.031,d*.069],ink,'patina');
        k.box('Herraje',[s*w*.22,y*row,.06*d],[.134*w,h*.009,.02*d],trim,'patina');
      }
      k.ball('Aldaba',[s*w*.068,y*.57,d*.067],[.023*w,.02*h,d*.08],trim,'patina');
    }
  }
  if(inside==='bars'||glass){
    const bars=glass?3:7;
    for(let i=1;i<=bars;i++){
      const u=(i/(bars+1)-.5)*2;
      const rise=flat?0:Math.sqrt(1-u*u)*(point?.54:1)+(point?.46*(1-Math.abs(u)):0);
      const height=h*(flat?.85:spring+(.862-spring)*rise);
      k.box('Parteluz',[w*u*.33,height/2,0],[w*(glass?.014:.023),height,d*.112],ink,'metal');
    }
    for(const v of [.33,.96])k.box('Travesaño',[0,y*v,.041*d],[.677*w,h*.018,d*.044],ink,'patina');
  }
}

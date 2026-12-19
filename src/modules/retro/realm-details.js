import { isPainted } from '../shared/game-art.js';
import { flowers } from './flowers.js';
import { tint } from './kit.js';
import { realmOf, realms } from './realms.js';

const pi=Math.PI;
const label=(style,spec)=>spec.finish?[style,1,1,{part:true,finish:spec.finish}]:style;

// The very same parts can sit on a tabletop, hang from a lintel or travel
// with an animated hand. Coordinates refer to the centre of the base.
export function detail(k,spec,t,[w,h,d],[x,y,z]=[0,0,0]){
  const {kind,color,glow,material}=spec;
  if(kind==='flower'||kind==='bouquet')return flowers(k,spec,t,[w,h,d],[x,y,z]);
  const gold=spec.trim??t.metal,ink=t.deep;
  const casing=material==='metal'||material==='patina';
  const dark=color&&[1,3,5].every(n=>parseInt(color.slice(n,n+2),16)<91);
  const flame=casing||dark?t.lightColor:color??t.lightColor;
  const at=(a,b,c)=>[x+w*a,y+h*b,z+d*c];
  function ring(name,b,top,base,rise,paint,skin,n=8){
    const piece=k.cylinder(name,at(0,b,0),w*top,w*base,h*rise,paint,skin,null,n);
    piece.scale=[1,1,d/w];
    return piece;
  }
  function wick(a,b,c,r,height,lit){
    const core=k.shape('Llama',at(a,b,c),[[0,r*w*.48,r*d*.48],[h*height*.25,r*w,r*d],
      [h*height*.6,r*w*.53,r*d*.53,-r*d*.18],[h*height,r*w*.06,r*d*.06,r*d*.45]],lit,null,null,8);
    if(glow!==0)core.materialType='Basic';
    return core;
  }
  if(kind==='tome'){
    const cover=color??t.fabric;
    k.box('Páginas',at(.02,.5,0),[w*.89,h*.73,d*.903],'#dfc99e','paper');
    for(const b of [.08,.92])k.box('Tapa',at(0,b,0),[w,h*.16,d],cover,label(material??'grimoire',spec));
    k.box('Lomo',at(-.46,.5,0),[w*.08,h*.94,d*.98],tint(cover,.58),'leather');
    for(const a of [-.35,.35])k.box('Nervio',at(-.458,.5,a),[w*.084,h,d*.043],gold,'patina');
    k.box('Cierre',at(.474,.5,0),[w*.052,h*.88,d*.151],gold,'patina');
  }else if(kind==='vial'){
    const c=color??t.jewel;
    const body=k.shape('Elixir',at(0,0,0),[[0,.274,.274],[.074,.44,.44],[.386,.5,.5],[.505,.42,.42],
      [.636,.196,.196],[.79,.188,.188]].map(([b,r,s])=>[b*h,r*w,s*d]),c,label(material??'opal',spec));
    k.emitter(body,c,glow??.64,1.3);
    ring('Vitola',.31,.497,.491,.084,gold,'patina');
    ring('Labio',.8,.244,.248,.085,gold,'patina');
    ring('Corcho',.92,.201,.154,.16,t.wood,'timber');
    const glint=k.ball('Brillo',at(-.23,.467,.36),[.055*w,.069*h,.073*d],'#fff4dc');
    glint.materialType='Basic';
  }else if(kind==='torch'){
    ring('Pie',.051,.325,.474,.102,ink,'patina');
    ring('Fuste',.289,.112,.166,.455,t.wood,'timber');
    ring('Collar',.398,.199,.189,.071,gold,'metal');
    ring('Copa',.527,.48,.208,.184,ink,material??'patina');
    ring('Borde',.603,.5,.5,.049,gold,'metal');
    k.emitter(wick(0,.622,0,.219,.378,flame),flame,glow??1.5,2.4);
    for(const s of [-1,1])wick(s*.208,.615,-s*.081,.107,.232+s*.038,t.lightColor);
  }else if(kind==='lantern'){
    const pane=ring('Fanal',.436,.399,.348,.474,flame,label(casing?'opal':material??'opal',spec),6);
    k.emitter(pane,flame,glow??1.43,2.1);
    ring('Base',.092,.452,.29,.184,casing?color??ink:ink,'patina',6);
    ring('Cenefa',.194,.47,.47,.063,gold,'patina',6);
    ring('Tapa',.71,.29,.5,.116,ink,'patina',6);
    ring('Alero',.658,.493,.5,.037,gold,'patina',6);
    ring('Sombrerete',.794,.08,.28,.105,gold,'patina',6);
    for(let i=0;i<6;i++){
      const a=i*pi/3,r=Math.min(w,d)*.038;
      k.rod('Montante',at(.36*Math.sin(a),.2,.36*Math.cos(a)),at(.416*Math.sin(a),.665,.416*Math.cos(a)),r,ink,'metal',r,5);
    }
    const p=Math.min(w*.034,h*.026);
    const loop=[[-.125,.82],[-.125,.933],[-.072,1-p/h],[.072,1-p/h],[.125,.933],[.125,.82]];
    for(let i=1;i<loop.length;i++)k.rod('Anilla',at(...loop[i-1],0),at(...loop[i],0),p,gold,null,p,5);
  }else if(kind==='candelabra'){
    ring('Base',.051,.188,.442,.102,gold,'patina');
    ring('Astil',.412,.041,.087,.672,gold,material??'patina');
    ring('Nudo',.364,.126,.069,.094,ink,'patina');
    for(const s of [-1,1]){
      const elbow=at(s*.328,.471,0);
      const r=Math.min(w*.034,d*.039,h*.029);
      k.rod('Brazo',at(0,.381,0),elbow,r,gold,'patina');
      k.rod('Brazo',elbow,at(s*.37,.664,0),r,gold,'patina');
    }
    for(const s of [-1,0,1]){
      const b=s===0?.73:.648;
      detail(k,{kind:'candle',color,trim:gold,glow:glow??1},t,[w*.246,h*(s===0?.27:.235),d*.322],at(s*.37,b,0));
    }
  }else if(kind==='candle'){
    ring('Platillo',.057,.5,.34,.114,gold,'patina');
    ring('Cera',.431,.273,.306,.672,color??'#f1d7ae',label(material??'canvas',spec));
    for(const side of [-1,1]){
      k.ball('Gota',at(side*.177,.678,.183),[.091*w,h*(side===1?.06:.108),.087*d],color??'#f7e6cb');
    }
    ring('Mecha',.808,.033,.039,.096,ink,null,5);
    if(glow!==0)k.emitter(wick(0,.819,0,.127,.181,tint(t.lightColor,1.72)),t.lightColor,glow??.94,6.8);
  }else if(kind==='brazier'){
    ring('Pie',.067,.229,.33,.134,ink,'ashlar');
    ring('Vástago',.281,.137,.203,.33,t.stone,'ribs');
    ring('Collar',.361,.215,.18,.063,gold,'patina');
    ring('Copa',.493,.49,.158,.217,casing?color??ink:ink,label(material??'patina',spec));
    ring('Borde',.611,.5,.491,.057,gold,'patina');
    ring('Carbón',.645,.399,.403,.043,ink,'shale');
    if(glow!==0){
      const core=wick(0,.643,0,.21,.357,tint(flame,1.67));
      k.emitter(core,flame,glow??1.7,1.56);
      for(let j=0;j<7;j++){
        const a=j*2*pi/7;
        wick(.244*Math.sin(a),.652,.244*Math.cos(a),.122,.141+.12*((j*3)%7)/6,flame);
      }
    }
  }
}

export function carried(k,prop,[x,y,z]){
  const t=realmOf(k.map.world)??realms.gothic;
  if(prop==='flower')return flowers(k,{kind:prop},t,[.16,.413,.16],[x,y-.122,z]);
  const [size,at]=prop==='lantern'?[[.202,.41,.202],[x,y-.392,z]]
    :prop==='vial'?[[.106,.201,.106],[x,y-.08,z+.018]]
    :[[.268,.079,.189],[x+.037,y+.026,z+.034]];
  detail(k,{kind:prop},t,size,at);
}

// Open cloth shell. Narrow the gap towards the forehead and fold the
// trimmed seam inwards, keeping the jaw, eyes and animated neck exposed.
export function hood(k,width,c,trim){
  const vertices=[],uvs=[],faces=[],n=k.map.era==='ps1'?12:18+(k.map.detail??0)*8;
  const rings=[
    [-.071,.175,.126,-.038,.38],[.025,.156,.163,-.029,.56],
    [.113,.149,.181,-.012,.642],[.192,.134,.178,-.006,.647],
    [.238,.122,.179,-.003,.386],[.255,.115,.175,-.012,.012],
    [.304,.082,.124,-.041,.006],[.336,.04,.067,-.084,.003],
    [.358,.005,.006,-.145,.002],
  ];
  for(const [j,[y,w,d,z,gap]] of rings.entries()){
    for(let i=0;i<=n;i++){
      const seam=j>=5?0:gap;
      const u=i/n,a=seam+u*(2*Math.PI-2*seam);
      const fold=1+.049*Math.cos(8*a)*(1-j/rings.length);
      const at=vertices.length;
      vertices.push([Math.sin(a)*width*w*fold,y,Math.cos(a)*d*fold+z]);
      uvs.push([u,j/(rings.length-1)]);
      if(i&&j)faces.push([at-n-2,at-n-1,at],[at-n-2,at,at-1]);
    }
  }
  // Close the tiny top ring from the inside as well as the outside.
  const last=vertices.length-n-1;
  for(let i=1;i<n-1;i++)faces.push([last,last+i,last+i+1]);
  k.custom('Capucha',[0,0,0],{vertices,uvs,faces},c,'damask');
  if(isPainted(k.map.world?.art)){
    const lining=vertices.map(([x,y,z])=>[x*.989,y-.001,z*.988]);
    k.custom('Forro de capucha',[0,0,0],{vertices:lining,uvs,faces:faces.map(([a,b,d])=>[a,d,b])},tint(c,.23),'wool');
  }
  for(const edge of [0,n]){
    for(let i=0;i<5;i++){
      const j=edge+i*(n+1);
      k.rod('Orla',vertices[j],vertices[j+n+1],.007,trim,'patina',.006,5);
    }
  }
  k.ball('Broche',[0,-.055,.097],[.031,.031,.023],trim,'patina');
}

// A spread on both palms. Width comes from the actual wrists, so arm,
// shoulder and head adjustments do not leave it hanging off one hand.
export function readingBook(k,[x,y,z]){
  const t=realmOf(k.map.world)??realms.gothic;
  const w=Math.min(.35,Math.max(.127,Math.abs(x)*1.33)),h=.249;
  const tilt=-.56;
  for(const s of [-1,1]){
    const turn=[tilt,0,s*.175];
    const px=s*w*.484;
    k.box('Cubierta',[px,y+.027,z],[w,.026,h],t.fabric,'grimoire',turn);
    k.box('Páginas',[px,y+.049,z-.014],[w*.967,.038,h*.963],'#f4ddb3','folio',turn);
    k.box('Canto',[s*w*.962,y+.048,z],[w*.044,.035,h],t.metal,'patina',turn);
  }
  k.rod('Lomo',[0,y-.058,z-h*.427],[0,y+.078,z+h*.427],.021,t.wood,'leather');
  k.box('Marcapáginas',[w*.46,y+.061,z-.047],[.012,.003,h*1.14],t.fabric,null,[tilt,0,.175]);
}

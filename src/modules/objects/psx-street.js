import { car, transit, neonView } from './neon-district.js';
import { makeStreetFront } from './psx-fronts.js';
import { makeStreetPavement } from './psx-pavement.js';

const districts = {
  market: ['market','market','arcade','hotel','garage'],
  arcade: ['arcade','market','arcade','garage','hotel'],
  hotel: ['hotel','market','hotel','office','arcade'],
  office: ['office','hotel','office','market','garage'],
  garage: ['garage','arcade','garage','market','office'],
};
const names = {
  market: ['NIGHT MARKET','NOODLES','HARBOUR','CAFE 88'],
  arcade: ['STAR ZONE','LEVEL UP','VIDEO','TURBO'],
  hotel: ['GRAND HOTEL','SUITES','LOTUS','SKY BAR'],
  office: ['PACIFIC','METRO','PLAZA','BANK'],
  garage: ['PIT STOP','MOTORS','TYRES','RALLY'],
};
const facades = ['#735f7b','#76647c','#585273','#736379','#77657a','#816c79','#575979'];
const inks = ['#f32f64','#258cbb','#e34634','#f0902d','#3069bd','#e62787','#0597a7'];
const originZ = -27, length = 81;
const box = (at,size,color,texture) => ({shape:'box',at,size,color,...(texture && {texture,material:'Basic'})});

// Include the lettering in the default seed so a new brief gets a different
// skyline even if the model leaves the seed out. No browser RNG or assets.
function dice(text, seed) {
  let n = seed ?? 2166136261;
  for (const c of text) n = Math.imul(n ^ c.codePointAt(0), 16777619);
  return limit => {
    n = (Math.imul(n,1664525) + 1013904223) >>> 0;
    return Math.floor(n / 4294967296 * limit);
  };
}

function asphalt(width,wet) {
  const parts = [box([0,-.091,0],[width,.18,length],wet?'#53445a':'#454052',wet?'road':'concrete')];
  if (!wet) for (const side of [-1,1]) {
    parts.push(box([side*(width/2-.16),.008,0],[.09,.014,length],'#e8c28c'));
    for (let z=-38; z<=38; z+=5)
      parts.push(box([side*width/6,.008,z],[.1,.014,2.1],'#cbc2b1'));
  }
  return parts;
}

function streetView(light, accent, hero, wet) {
  const lighting = {
    ...neonView.lighting, points:neonView.lighting.points.map((p,i)=> i ? p : {...p,color:accent}),
  };
  if (light==='dusk') Object.assign(lighting,{
    sky:'#352154',horizon:'#e57b66',sun:'#ffba78',sun_intensity:1.9,ambient:'#ffdfe2',
  });
  if (light==='day') Object.assign(lighting,{
    sky:'#5593d3',horizon:'#f9d6bc',sun:'#fff1d2',sun_intensity:2.35,
    ambient:'#e0ecff',ambient_intensity:1.9,points:[],fog:[16,122],
  });
  if (!wet) lighting.bounce=.55;
  const camera = hero==='bus' ? {position:[0,3.55,11],target:[0,3.05,-14],fov:54}
    : hero==='none' ? {position:[0,1.68,7.6],target:[0,3.7,-14],fov:55} : neonView.camera;
  return {camera,lighting};
}

// Each lot, pavement and vehicle stays editable. Dimensions are in metres.
// The building line is shared by the sidewalk, storefronts and sign brackets.
export function buildPsxStreet(brief, light='night') {
  const {style='market',signs=[],accent='#f42b70',paint,traffic='busy',wet=light!=='day',seed} = brief;
  const hero = brief.hero ?? (traffic==='empty' ? 'none' : 'coupe');
  const roll = dice(style+signs.join('/'),seed);
  const roadWidth = style==='office'?11.7:style==='market'?10.5:10.8;
  const walkWidth = style==='hotel'?2.9:2.5;
  const lit = light!=='day', wall = roadWidth/2+walkWidth;
  const groups = [];
  const add = (name,at,parts) => groups.push({name,at,parts});
  add(wet?'Asfalto mojado':'Calzada',[0,0,originZ],asphalt(roadWidth,wet));
  const order = districts[style];
  const palette = roll(inks.length);
  const tint = k => k%5===0 ? accent : inks[(palette+3*k)%inks.length];
  for (const side of [-1,1]) {
    const east = side===1;
    const bank = east?'este':'oeste';
    add('Acera '+bank,[0,0,originZ],makeStreetPavement({
      side,roadWidth,walkWidth,length,seed:roll(65536),accent:tint(+east),lit,wet,style,
    }));
    let edge = (east ? -4.7 : -3.1)+4.45;
    for (let lot=-1;lot<7;lot++) {
      const k = (lot<0 ? 14 : lot*2) + Number(east);
      const width = lot<0 ? 11.6 : lot===0 ? 8.9 : 7.65+roll(19)*.1;
      const z = lot<0 ? edge+width/2 : edge-width/2;
      if (lot>=0) edge -= width;
      const kind = k===0 ? style : order[(k+roll(3))%order.length];
      const height = (kind==='office'?32:kind==='hotel'?24:15)+roll(14);
      const label = (signs.length && signs[k % signs.length]) || names[kind][roll(4)];
      const [title,subtitle] = label.split('|');
      const sign = lot<0 ? 'none' : lot===0 || lot===3 || lot===5 ? 'blade' : 'vertical';
      const front=makeStreetFront({
        side,width:width-.035,depth:7+roll(22)*.1,height,style:kind,color:facades[roll(facades.length)],
        accent:tint(k),label:title,subtitle:subtitle || (sign==='blade'?names[kind][roll(4)]:title),
        seed:roll(65536),lit,sign,overhang:lot===0 ? 5 : 3.5+roll(15)*.1,
      });
      add((title.trim() || kind)+' · '+bank+' '+(lot+2),[side*wall,0,z],front);
    }
  }
  const towers = Array.from({length:7},(_,i)=>{
    const h = (i===3 ? 6 : 14)+roll(i===3?6:23);
    return box([(i-3)*6.3,h/2,-roll(4)],[6.22,h,6],facades[roll(facades.length)],'tower');
  });
  add('Horizonte',[0,0,-62],towers);

  const lane=roadWidth/3;
  const plate=()=>String.fromCharCode(65+roll(26),65+roll(26))+' '+(10+roll(90));
  function vehicle(name,x,z,kind,color) {
    const parts = kind==='bus' ? transit() : car(color,kind==='taxi',kind==='coupe',plate());
    // Drop the long coloured light pools on a dry road, keep contact shadows.
    add(name,[x,0,z],wet ? parts : parts.filter(p=>p.texture!=='glow' || p.at[1]>.08 || p.color==='#09061b'));
  }
  if (hero!=='none') vehicle({coupe:'Gran turismo',taxi:'Taxi',bus:'Autobús'}[hero],0,hero==='bus'?-3:2.35,
    hero,paint ?? (hero==='taxi'?'#d7273c':'#bcb8c9'));
  const side = roll(2) ? 1 : -1;
  if (traffic!=='empty') {
    vehicle('Taxi urbano',side*lane,-2.8-roll(20)/10,'taxi','#be2842');
    vehicle('Línea nocturna',-side*lane,-17-roll(5),'bus');
  }
  if (traffic==='busy') {
    vehicle('Taxi marfil',-side*lane,-5.7-roll(23)/10,'taxi','#cec3b1');
    vehicle('Tráfico central',0,-16-roll(5),'car','#73648a');
    vehicle('Tráfico lejano',side*lane,-25-roll(9),'car','#b33a44');
  }
  return {groups,view:streetView(light,accent,hero,wet)};
}

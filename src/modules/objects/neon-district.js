// Original wet-night diorama. Each group uses the same primitive vocabulary
// as place_parts. Positions are local to the group for easy manual editing.
const box = (at, size, color, texture, options={}) => ({shape:'box', at, size, color, texture, ...options});
const lit = {material:'Basic'};
const ink = '#191628';
const glow = (at,size,color,opacity) => box(at,size,color,'glow',{opacity});
const turn = rotation => ({rotation});
const cylinder = (at,size,color,rotation,material) => ({shape:'cylinder',at,size,color,rotation,material});
const panel = (at,size,color,texture,rotation) => box(at,size,color,texture,{...lit,rotation});

export function car(paint, taxi=false, hero=false, plate='K 87') {
  const parts=[
    glow([0,.021,.15],[2.65,.011,5.25],'#09061b',.86),
    box([0,.34,0],[1.84,.31,4.14],ink),
    box([0,.627,0],[1.96,.5,4.3],paint,null,{shape:'bevel'}),
    box([0,.8,-.08],[1.92,.23,4.02],paint),
    box([0,1.08,-.08],[1.84,.55,2.54],'#27304a','glass',{shape:'taper'}),
    box([0,1.37,-.08],[1.4,.076,1.88],taxi?'#ddd7bc':paint),
    box([0,.368,2.125],[1.95,.19,.15],paint),
    box([0,.49,2.14],[1.95,.062,.1],ink),
    box([0,.643,2.151],[1.84,.235,.047],hero?'#3e2b40':ink),
    box([0,.337,2.221],[.45,.177,.024],'#ffb129','neon:'+plate),
    box([0,.32,2.21],[.53,.225,.012],ink),
    glow([0,.026,2.27],[2.36,.015,2.1],'#f5244b',.33),
    glow([0,.024,-2.61],[2.76,.013,1.9],'#ffd599',.38),
  ];
  for (const s of [-1,1]) {
    for (const z of [-1.36,1.39]) {
      parts.push(cylinder([s*.895,.324,z],[.65,.226,.65],'#141321',[0,0,90]));
      if (hero || taxi) parts.push(cylinder([s*1.013,.32,z],[.354,.025,.354],'#8a8390',[0,0,90]));
    }
    parts.push(box([s*.795,1.11,.02],[.068,.54,.116],paint,null,turn([0,0,s*21])));
    parts.push(box([s*.999,1.016,-.83],[.217,.108,.174],paint));
    parts.push(glow([s*.61,.025,3.54],[.82,.012,3.59],'#ff1541',.36));
    if(hero) {
      parts.push(box([s*.68,1.006,1.799],[.06,.244,.193],paint));
      parts.push(box([s*.764,1.123,.98],[.078,.654,.119],paint,null,turn([-35,0,s*17])));
      for(const x of [.46,.734]) {
        parts.push(cylinder([s*x,.651,2.194],[.254,.064,.254],ink,[90,0,0]));
        parts.push(cylinder([s*x,.651,2.233],[.211,.022,.211],'#ff2742',[90,0,0],'Basic'));
        parts.push(cylinder([s*x,.651,2.248],[.107,.018,.107],'#ff9973',[90,0,0],'Basic'));
      }
      parts.push(glow([s*.601,.646,2.273],[.99,.53,.012],'#ff143a',.28));
    } else {
      parts.push(panel([s*.694,.653,2.18],[.406,.174,.046],'#ff2342'));
      parts.push(panel([s*.848,.656,2.212],[.084,.15,.022],'#ffac49'));
    }
  }
  if(hero) parts.push(
    box([0,1.135,1.8],[1.87,.071,.222],paint),
    box([0,1.09,1.84],[1.75,.033,.1],ink),
    panel([0,.673,2.18],[.524,.13,.025],'#94778a','neon:NOVA'),
    cylinder([-.67,.218,2.18],[.166,.259,.166],'#918394',[90,0,0]),
    cylinder([-.67,.218,2.314],[.117,.02,.117],ink,[90,0,0]),
  );
  if(taxi) parts.push(box([0,1.548,-.02],[.678,.253,.3],'#de2335','neon:TAXI'));
  return parts;
}

export function transit() {
  const parts=[
    box([0,.36,0],[2.27,.45,6.83],ink),
    box([0,1.96,0],[2.48,3.05,7.21],'#dcc8ac'),
    box([0,.912,0],[2.49,.918,7.25],'#ac223c'),
    box([0,2.813,0],[2.505,.832,7.27],'#232335','glass'),
    box([0,1.842,0],[2.506,.741,7.27],'#232335','glass'),
    panel([0,2.859,3.647],[1.565,.482,.058],'#eba43a','neon:27   PIER'),
    box([0,1.8,3.655],[1.697,.546,.065],'#e53851','neon:METRO'),
    box([0,.663,3.648],[.489,.174,.031],'#ffbd6a','neon:RX 52'),
    box([0,.446,3.672],[2.52,.146,.1],ink),
  ];
  for (const s of [-1,1]) {
    parts.push(panel([s*1.05,.848,3.653],[.194,.34,.087],'#ff3558'));
    for (const z of [-2.32,2.3]) parts.push(cylinder([s*1.106,.446,z],[.9,.27,.9],ink,[0,0,90]));
    for(let i=0;i<6;i++) parts.push(box([s*1.255,2.38,i*1.18-2.95],[.062,1.945,.066],'#c4b8aa'));
  }
  return parts;
}

const ads=[
  ['夜港','NIGHT HARBOUR','#ed347e'],['金星','GOLD STAR','#ef6935'],['星海','ORBIT','#1a9cd8'],
  ['樂園','ARCADE','#ce317d'],['酒店','HOTEL','#178cae'],['冰室','CAFE','#fd564a'],
  ['電車','TRANSIT','#cc8346'],['海景','PACIFIC','#2f99a1'],
];
function crossing(s,index,z) {
  const [kanji,latin,tone] = ads[index%ads.length];
  const width = index<2?3.73:2.86, x=s*(7.58-width/2-1.11);
  const height=index%3===0?5.22:index%3===1?4.7:5.8;
  const bars = [
    box([s*5.77,height+.39,0],[4.32,.092,.098],ink),
    box([s*5.77,height-.5,0],[4.32,.078,.099],ink),
    box([s*6.568,height,.04],[.088,1.376,.093],ink,null,turn([0,0,-s*44])),
    box([x,height,.071],[width+.12,1.295,.183],ink),
    panel([x,height+.211,.191],[width,.786,.06],tone,'neon:'+kanji),
    panel([x,height-.389,.19],[width,.396,.061],index%2?'#ee4f34':'#317bc0','neon:'+latin),
    glow([x,height,.257],[width*1.25,2.05,.01],tone,.14),
    glow([s*4.2,.027,.6],[1.91,.013,8.35],tone,.42),
  ];
  if(index%2===0) bars.push(
    panel([s*7.45,7.8,-1.7],[.86,5.944,.293],tone,'neon:'+kanji+ads[(index+3)%ads.length][0]),
    box([s*7.45,7.8,-1.9],[1,6.12,.198],ink),
  );
  return {name:'Marquesina '+latin, at:[0,0,z], parts:bars};
}

export const neonView = {
  camera:{position:[0,2.14,9.95],target:[0,2.98,-14],fov:52},
  lighting:{
    sky:'#09072c',horizon:'#30274c',fog:[11,105],guides:false,
    ambient:'#e0d9fa',ambient_intensity:1.55,sun:'#f0c7bc',sun_intensity:1.65,
    sun_position:[-9,15,8],bounce:.9,contact:0,
    points:[
      {at:[-3.1,3.65,2.6],color:'#ff477d',intensity:17,range:10},
      {at:[3,3.82,1],color:'#5082ff',intensity:28,range:10},
      {at:[-3,3,-7],color:'#ffb163',intensity:21,range:12},
    ],
  },
};

export function neonDistrict() {
  const groups=[];
  function add(name,at,parts) { groups.push({name,at,parts}); }
  add('Avenida del puerto',[0,0,0],[
    panel([0,-.091,-27],[10.8,.18,81],'#53445a','road'),
    ...[-1,1].flatMap(s=>[
      box([s*6.688,0,-27],[2.566,.268,81],'#73617a','tile'),
      box([s*5.46,.096,-27],[.133,.128,81],'#b1a09a','concrete'),
    ]),
  ]);
  const paint=['#96839a','#615677','#635578','#8a6778','#605c79','#544e70','#886f7b','#57566d'];
  for(const s of [-1,1]) {
    const rails=[],lamps=[];
    for (let i=0;i<8;i++) {
      const k=2*i+(s===1?1:0);
      const z=4-i*8.46+(s===1?-1.26:0), h=[21,16,30,24,17,34,26,23,29,39,23,25,42,37,20,43][k];
      const tone=paint[(k*3)%paint.length], ad=ads[(k+5)%ads.length], depth=8.39;
      const parts=[
        panel([0,3.79+h/2,0],[7.3,h,depth],tone,k%5===3?'tower':'facade'),
        box([0,1.86,0],[7.16,3.74,depth],'#755770','concrete'),
        panel([-s*3.614,1.345,0],[7.94,2.44,.106],tone,'shop',[0,-s*90,0]),
        panel([-s*3.83,3.105,0],[7.96,.887,.444],ad[2],'neon:'+ad[1],[0,-s*90,0]),
        box([-s*3.84,3.798,0],[.946,.221,8.38],'#47344e'),
        box([-s*3.69,1.5,4.031],[.297,3.19,.25],'#47374e','concrete'),
        box([0,3.86+h,0],[7.62,.24,depth+.19],ink),
      ];
      if(i<5) {
        for(let j=0;j<3;j++) parts.push(box([-s*3.71,7+3.26*j,0],[.297,.146,depth],'#443249'));
        parts.push(glow([-s*4.287,.155,0],[2.43,.017,7.6],ad[2],.54));
      }
      add('Distrito '+(s===1?'este ':'oeste ')+(i+1),[s*11.58,0,z],parts);
      if (i<6) {
        rails.push(box([s*5.68,.78,z],[.064,.075,8.46],'#373047'));
        for(let q=0;q<5;q++) rails.push(box([s*5.68,.439,z+q*1.69-3.38],[.084,.76,.101],'#484056'));
      }
      if(i%2===0) {
        lamps.push(
          cylinder([s*5.908,2.85,z],[.107,5.434,.107],'#372739'),
          box([s*5.33,5.514,z],[1.19,.097,.124],ink),
          box([s*4.675,5.476,z],[.651,.132,.376],ink),
          panel([s*4.675,5.356,z],[.539,.119,.308],'#fff4bf'),
          glow([s*4.675,5.355,z+.2],[1.83,1.73,.012],'#ffad38',.51),
          glow([s*4.66,.018,z],[1.62,.014,5.5],'#ffc389',.5),
        );
      }
      if (i<6 && i!==2) groups.push(crossing(s,k,z-(i===0?6.28:5.06)));
    }
    add('Farolas '+(s<0?'oeste':'este'),[0,0,0],lamps);
    add('Barandillas '+(s<0?'oeste':'este'),[0,0,0],rails);
  }
  add('Torres del muelle',[0,0,-62],Array.from({length:7},(_,i)=>{
    const h=[37,19,25,9,16,30,27][i];
    return panel([(i-3)*6.55,h*.5,i%2?-1:2],[6.5,h,7],paint[i],'tower');
  }));
  add('Nova GT',[0,0,2.35],car('#b4b1bf',false,true));
  add('Taxi cereza',[3.54,0,-2.85],car('#ae2846',true,false,'JR 59'));
  add('Taxi marfil',[-3.63,0,-4.88],car('#cec3b1',true,false,'HL 28'));
  add('Último bus',[3.48,0,-17.65],transit());
  add('Tráfico',[-.28,0,-16.2],car('#73648a',false,false,'DA 25'));
  add('Tráfico lejano',[-3.71,0,-26.44],car('#b33a44',false,false,'PK 93'));
  return groups;
}

import { realms, realmOf, worldDefaults } from './realms.js';

// Swatches are sRGB, shared between the distant painting, nearby scenery and
// the lighting rig. Time and weather are independent from the pigment set.
const pigments={
  ...Object.fromEntries(Object.values(realms).map(t=>[t.sky.palette,t.pigments])),
  // zenith, upper sky, horizon, cloud shade, sunlit edge, silhouette, fill, key
  gold:  ['#2b2865','#996799','#ffcc7b','#a96886','#fff2bc','#58426b','#eed6fb','#ffbd68'],
  neon:  ['#090e31','#2d3476','#de719d','#37274e','#64e7fa','#151b37','#a5c1ff','#92eaff'],
  meadow:['#3055aa','#53b5df','#f7f6bd','#85addc','#fffede','#2c6881','#e6eeff','#ffdf87'],
  copper:['#3b214d','#b04953','#ffab5c','#8e414d','#ffdc90','#552d49','#e8bada','#ff9c49'],
  coast: ['#0e3276','#39aec9','#e3efda','#5c8bb4','#ffffe0','#184a66','#cfedff','#ffdfad'],
  jade:  ['#071645','#127486','#a6f7d8','#3a669d','#a8f4ec','#092b4d','#bee2ff','#ffdfb8'],
  rose:  ['#7051ac','#efa5c2','#ffe2d8','#bd779e','#fffcdc','#513866','#f6d5f3','#ffdea0'],
  ash:   ['#27283b','#887e83','#efd8bd','#6e6a74','#ffeda9','#373442','#dbced7','#ffd789'],
  moon:  ['#101037','#4c4a99','#f1a9c5','#504476','#faf0f9','#27234e','#c3cbff','#b5deff'],
};
export function rgb(hex){
  if(hex.length===4)hex='#'+hex.slice(1).split('').map(v=>v+v).join('');
  return [1,3,5].map(i=>Number.parseInt(hex.slice(i,i+2),16));
}
export function hex(rgb){
  return '#'+rgb.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
}
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const darken=(a,t)=>a.map(v=>v*t);

export function swatches({palette,time,weather}){
  let [top,sky,horizon,shade,edge,far,fill,key]=pigments[palette].map(rgb);
  const dark=time==='night',rain=weather==='rain',sunset=time==='dusk'||time==='warm';
  if(dark && ['garnet','lagoon','soot','iris'].includes(palette)){
    // Give night scenes chromatic shadows without drowning green or red
    // pigments in the generic blue night wash.
    top=darken(top,.72);sky=darken(sky,.84);horizon=darken(horizon,.86);
    far=darken(far,.67);
    key=mix(key,[149,190,255],palette==='soot'?.21:.51);
    fill=mix(fill,[133,149,220],.54);
  }else if(dark){
    top=mix(darken(top,.38),[8,12,39],.62);
    sky=mix(darken(sky,.56),[18,31,77],.64);
    horizon=mix(darken(horizon,.63),[42,62,107],.44);
    shade=mix(darken(shade,.61),[22,39,73],.52);
    edge=mix(edge,[143,200,255],.45);
    far=mix(darken(far,.5),[9,15,37],.62);
    key=mix(key,[149,190,255],.78);
    fill=mix(fill,[134,171,252],.73);
  }else if(sunset && palette!=='iris' && palette!=='soot'){
    horizon=mix(horizon,[255,173,103],.34);
    edge=mix(edge,[255,233,165],.48);
    sky=mix(sky,[155,99,150],.22);
    key=mix(key,[255,177,89],.36);
  }else if(time==='snow'){
    horizon=mix(horizon,[220,222,247],.77);
    sky=mix(sky,[164,193,240],.57);
    edge=mix(edge,[245,247,255],.78);
  }
  if(weather==='aurora'){
    top=mix(top,[21,16,76],.61);
    sky=mix(sky,[9,38,77],.66);
    horizon=mix(horizon,[69,137,156],dark?.47:.27);
    far=mix(far,[16,28,69],.54);
  }
  if(weather==='mist'){
    shade=mix(shade,horizon,.27);
    sky=mix(sky,horizon,.18);
    key=mix(key,edge,.24);
  }
  if(rain){
    sky=mix(sky,shade,.48);
    horizon=mix(horizon,sky,dark?.26:.48);
    edge=mix(edge,shade,.54);
    key=mix(key,[157,209,255],.47);
  }
  return {top,sky,horizon,shade,edge,far,fill,key,dark,rain,sunset};
}

export function fogColor(world,paint){
  if(world.horizon==='vault')return mix(paint.far,paint.shade,.24);
  if(world.horizon==='citadel')return mix(paint.horizon,paint.far,paint.dark?.69:.58);
  const horizon=world.land?mix(paint.horizon,paint.far,world.horizon==='city'?.66:.43):paint.horizon;
  if(world.art==='wash')return mix(horizon,[255,234,203],paint.dark?.064:.23);
  if(world.art==='noir')return paint.dark?[39,55,85]:[150,165,169];
  return horizon;
}

export function directWorld(options,seed,time,camera,light,land=false){
  options=worldDefaults(options);
  const [x,y,z]=camera.position, [tx,ty,tz]=camera.target;
  const d=Math.hypot(tx-x,ty-y,tz-z)||1;
  const span=Math.max(1,Math.min(600,d*2*Math.tan(camera.fov*Math.PI/360)));
  const palette=options.palette??({dusk:'gold',warm:'copper',night:'moon',day:'coast',snow:'moon',studio:'neon'})[time];
  const weather=options.weather??'clear';
  const horizon=options.horizon??'plain';
  const sun=options.sun??(!options.orbit&&(weather==='rain'||weather==='snow')?'hidden':seed%2?'right':'left');
  const fov=camera.fov*Math.PI/180;
  const azimuth=Math.atan2(tz-z,tx-x)+(sun==='right'?1:-1)*Math.min(.5,fov*.26);
  const bearing=Math.atan2(Math.sin(azimuth),Math.cos(azimuth));
  const elevation=Math.max(['peaks','canyon','pines','spires','foundry','terraces','karst','decks','citadel','grove','caldera'].includes(horizon)?.245:.035,Math.min(.69,Math.asin((ty-y)/d)+fov*(time==='day'?.28:.19)));
  const focus=camera.target.map(n=>Math.max(-10000,Math.min(10000,n)));
  const haze=options.haze??(weather==='rain'?.56:.4);
  const world={palette,weather,horizon,sun,seed,time,bearing,elevation,focus,span,haze,land};
  if(options.theme)world.theme=options.theme;
  if(options.art)world.art=options.art;
  if(options.reflect!=null)world.reflect=options.reflect;
  if(options.orbit){
    world.orbit=options.orbit;
    world.disc=Math.min(.155,fov*(options.orbit==='rings'?.119:.139));
    if(sun!=='hidden')world.elevation=Math.min(.83,Math.max(world.elevation,
      Math.asin((ty-y)/d)+.286*fov,Math.min(.36,world.disc*1.35+.042)));
  }
  const paint=swatches(world);
  const {dark,rain,top,fill,key,sunset}=paint;
  const sunHeight=dark?.78:time==='day'?1.25:.63;
  const angle=bearing+(sun==='right'?.65:-.65);
  const sun_position=[Math.cos(angle)*15,sunHeight*15,Math.sin(angle)*15];
  Object.assign(light,{
    sky:hex(top),horizon:hex(fogColor(world,paint)),sun:hex(key),ambient:hex(fill),sun_position,
    bounce:dark?.52:rain?.56:.66,sun_intensity:dark?(rain?1.12:1.88):rain?1.46:sunset?3.15:2.86,
    ambient_intensity:dark?1.24:rain?1.32:1.57,contact:.78,world,
    fog:haze===0?false:[Math.min(800,Math.max(3,d*(.86-.65*haze))),
      Math.min(2900,Math.max(20,d*2.35+9)*(1.6-haze*1.25))],
  });
  const theme=realmOf(world);
  if(theme){
    light.bounce=dark?.39:.49;
    light.contact=.9;
    light.ambient_intensity*=dark?1.12:.96;
    if(dark)light.sun_intensity*=1.24;
    if(haze>0){
      light.fog=[Math.max(1.5,d*(.86-.48*haze)),Math.max(12,d*(3.28-1.6*haze)+5)];
    }
  }
  if(horizon==='vault'){
    world.sheltered=true;
    light.sun_intensity*=.68;
    light.bounce*=.82;
  }
  if(world.art==='cel'){
    light.ambient_intensity*=1.14;
    light.bounce+=.16;
  }else if(world.art==='wash'){
    light.bounce+=.08;
    light.contact=.58;
  }else if(world.art==='noir'){
    light.bounce-=.12;
    light.contact=.94;
  }
  return world;
}

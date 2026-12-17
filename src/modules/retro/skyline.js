import { paintCaldera } from './distant-caldera.js';
import { paintRealm } from './distant-realm.js';
import { paintHills } from './distant-hills.js';
import { paintTerraces } from './distant-terraces.js';
import { paintDecks } from './distant-decks.js';
import { paintDistantCity } from './distant-city.js';
import { stream, ramp, fractal, clamp } from './world-noise.js';
import { mix } from './world-colors.js';

// Distant painted layers live behind the editable geometry. No extra
// interactive buildings or terrain appear in the outliner or in GLB bounds.
export function skyline(data,w,h,world,colors,noise){
  const kind=world.horizon;
  if(kind==='caldera')return paintCaldera(data,w,h,world,colors,noise);
  if(kind==='grove'||kind==='citadel')return paintRealm(data,w,h,world,colors,noise);
  if(['plain','sea','clouds'].includes(kind))return;
  if(kind==='terraces'||kind==='karst')return paintHills(data,w,h,world,colors,noise,kind==='terraces'?paintTerraces:null);
  if(kind==='decks')return paintDecks(data,w,h,world,colors);
  if(kind==='foundry'||kind==='spires')return paintDistantCity(data,w,h,world,colors);
  const {horizon,far,edge,sunset,dark}=colors;
  const city=kind==='city',trees=kind==='pines',cliffs=kind==='canyon';
  const unit=w/2048,seed=world.seed;
  const random=stream(seed^4971);
  function paint(x,y,color,k=1){
    const i=4*(y*w+(x+w)%w);
    for(let c=0;c<3;c++)data[i+c]=color[c]*k;
  }
  for(let layer=0;layer<3;layer++){
    const heights=new Int32Array(w);
    const base=layer===0?.522:layer===1?.553:.584;
    const distance=layer===0?.28:layer===1?.53:.84;
    const tint=mix(horizon,far,distance);
    for(let x=0;x<w;x++){
      const u=x/w;
      const n=fractal(noise,u*(15+layer*7),14.9+layer*3.47,15+layer*7);
      const small=noise(u*152,layer*3.7,152);
      const slope=cliffs?ramp(.4,.585,n)*.72+n*.28:
        (n*.79+Math.abs(n-.42)*.32+small*.047);
      const peak=trees?.095:cliffs?.1:.115;
      heights[x]=Math.floor((base-peak*slope)*h);
    }
    if(city){
      for(let x=0;x<w;){
        const width=Math.max(2,Math.floor(unit*(3+layer*4+random()*(9+layer*7))));
        const at=Math.floor(h*(.5+.013*layer-.055*random()-.054*noise(x/w*18,layer+6,18)));
        const roof=random()<.25,tower=random()<.17;
        const shade=.77+random()*.32;
        const side=Math.floor(width*(.59+random()*.34));
        const spacing=Math.max(2,Math.floor((2+layer)*unit));
        const lit=dark||sunset;
        for(let i=0;i<width&&x+i<w;i++){
          const start=at-(roof&&i>width*.21&&i<width*.83?Math.ceil(3*unit):0);
          const antenna=tower&&i===Math.floor(width*.5);
          for(let v=start-(antenna?Math.floor(10*unit):0);v<.6*h;v++){
            const light=lit&&v>at+2&&(v-at)%spacing===0&&i>0&&i!==side&&i%spacing===0&&random()<.33;
            if(light)paint(x+i,v,random()<.82?[255,192,109]:edge,.63+random()*.36);
            else paint(x+i,v,tint,(i<side?1:.8)*shade+.4*ramp(.496,.59,v/h));
          }
          if(antenna)paint(x+i,start-Math.floor(10*unit),[255,92,112]);
        }
        x+=width;
      }
    }else{
      const pale=mix(tint,edge,cliffs?.39:.49);
      for(let x=0;x<w;x++){
        const start=heights[x];
        const diff=heights[(x+3)%w]-heights[(x+w-3)%w];
        const ridge=noise(x/w*174,layer,174);
        const sun=Math.sin(world.bearing-(x/w-.5)*Math.PI*2);
        for(let y=start;y<=Math.floor(.65*h);y++){
          const v=(y-start)/h;
          const m=fracture(x/w,v,layer,noise);
          const mist=ramp(.004,.132,v)*.38;
          const snow=kind==='peaks'&&y/h<.432-.026*ridge+.022*m&&layer<2;
          const b=clamp(.24+sun*diff*.09+(m-.5)*1.6);
          const light=snow?.89:(trees?.16:cliffs?.44:.51)*Math.round(b*4)/4;
          const row=cliffs?.94+noise(x/w*24,y/h*170,24)*.09:1;
          const i=4*(y*w+x);
          for(let c=0;c<3;c++){
            const value=(tint[c]+(pale[c]-tint[c])*light)*row;
            data[i+c]=value+(horizon[c]-value)*mist;
          }
        }
        if(trees){
          const height=Math.round((4+layer*6+19*random())*unit);
          const scale=(.65+random()*.4);
          for(let i=0;i<height;i++){
            const width=Math.max(0,Math.floor(i*(.12+random()*.17)));
            for(let u=-width;u<=width;u++)paint(x+u,start+i-height+2,tint,scale);
          }
        }
      }
    }
    if(layer===2){
      // Fade the bottom of the mountain painting into the color below it.
      for(let y=Math.floor(h*.563);y<h*.66;y++){
        const opacity=ramp(.563,city?.598:.644,y/h);
        for(let x=0;x<w;x++){
          const index=(y*w+x)*4;
          for(let c=0;c<3;c++)data[index+c]+=(far[c]-data[index+c])*opacity;
        }
      }
    }
  }
}

function fracture(x,v,layer,noise){
  const warp=noise(x*77,v*18+1.32*layer,77);
  return warp*.52+noise(x*223+warp*2,v*34,223)*.48;
}

import { paintVault } from './distant-vault.js';
import { paintOrbits } from './sky-orbits.js';
import { plate } from './illustration.js';
import { paintAurora } from './distant-city.js';
import { swatches, mix, fogColor } from './world-colors.js';
import { noiseField, stream, clamp, ramp, fractal } from './world-noise.js';
import { skyline } from './skyline.js';

const pi=Math.PI;
const tau=pi*2;

// Sample an optically thick blanket from the camera outwards. A nearer
// crest hides the valleys behind it. The field wraps around the whole
// sphere, so changing the view also reveals the other side of the cloud sea.
function lowerClouds(data,w,h,world,colors,noise){
  const sunX=Math.cos(world.bearing),sunZ=Math.sin(world.bearing);
  const {horizon,edge,shade,sky,dark}=colors;
  const white=mix(edge,[255,255,255],dark?.04:.29);
  const blue=mix(shade,sky,.45);
  const steps=[];
  for(let d=.008;d<32;d+=.016+d*.011){
    steps.push({d,fog:ramp(2,27,d),detail:1-ramp(5,21,d),offset:.035+d*.003});
  }
  for(let i=0;i<w;i++){
    const longitude=((i+.5)/w-.5)*tau;
    const vx=Math.cos(longitude),vz=Math.sin(longitude);
    const dot=vx*sunX+vz*sunZ;
    const glare=dot>0?dot**8:0;
    let last=h,occlusion=-5;
    for(const {d,fog,detail,offset} of steps){
      const x=vx*d*.81+72,z=vz*d*.81+33;
      const base=noise(x*.54,z*.54);
      const n=fractal(noise,x,z);
      const amount=base*.39+n*.61;
      const rise=-1+(amount-.45)*1.8;
      const y=Math.max(0,Math.floor(h*(.5-Math.atan2(rise,d)/pi)));
      if(y>=last)continue;
      const side=fractal(noise,x+sunX*offset,z+sunZ*offset);
      const lobe=clamp(.48+(n-side)*.84/offset);
      const ambient=ramp(.23,.66,amount);
      const soft=clamp(.64*ambient+.33*lobe+.08+.08*glare);
      const t=soft*.57+Math.round(soft*7)/7*.43;
      const depth=ramp(-.95,-.2,occlusion);
      const light=clamp(t+.08*detail-.055*depth);
      const haze=.68*fog+.14*glare;
      for(let v=y;v<last;v++){
        const k=(v*w+i)*4;
        for(let c=0;c<3;c++){
          const tint=blue[c]+(white[c]-blue[c])*light;
          data[k+c]=tint+(horizon[c]-tint)*haze;
        }
      }
      last=y;occlusion=rise;
    }
  }
}

function stars(data,w,h,world,colors){
  if(world.weather!=='stars'&&!colors.dark||colors.rain)return;
  const rng=stream(world.seed^251);
  const count=world.weather==='stars'?w*1.35:w*.45;
  for(let n=0;n<count;n++){
    const x=Math.floor(rng()*w),y=Math.floor((.11+rng()*.37)*h);
    const light=(.15+.8*rng())*ramp(.5,.4,y/h),r=rng()>.974?3:0;
    for(let i=-r;i<=r;i++){
      const delta=Math.abs(i);
      for(const index of i?[(y*w+(x+i+w)%w)*4,((y+i)*w+x)*4]:[(y*w+x)*4]){
        for(let c=0;c<3;c++)data[index+c]+=light*(delta?95/delta:255)*(c===2?1:.92);
      }
    }
  }
}

// Output top-to-bottom sRGB pixels in Three's equirectangular convention.
// This pure function can be tested without initializing Canvas or WebGL.
export function paintSky(world,w=2048,h=1024){
  const colors=swatches(world);
  const {shade,edge,horizon,sky,top,rain,dark,sunset}=colors;
  const {seed,bearing,elevation}=world;
  const noise=noiseField(seed);
  const pixels=new Uint8ClampedArray(w*h*4);
  if(world.horizon==='vault'){
    paintVault(pixels,w,h,world,colors,noise);
    return finishSky(pixels,w,h,world,colors);
  }
  const cloudSea=world.horizon==='clouds',sea=world.horizon==='sea';
  const visible=world.sun!=='hidden';
  const veil=visible&&world.orbit?new Uint8Array(w*h):null;
  const radius=dark?.042:sunset?.061:.037;
  const solar=world.orbit==='blood'?[255,67,48]:mix(edge,[255,254,232],dark?.46:.8);
  const glint=new Float32Array(w);
  for(let i=0;i<w;i++)glint[i]=Math.cos(((i+.5)/w-.5)*tau-bearing);
  const cos=Math.cos(elevation),sin=Math.sin(elevation);
  const skyNoise=stream(seed^622);
  for(let j=0;j<h;j++){
    const v=(.5-(j+.5)/h)*pi;
    const altitude=Math.sin(v),latitude=Math.cos(v);
    const envelope=ramp(.006,.085,v)*ramp(1.34,.4,v);
    const scale=1/(.045+Math.abs(altitude));
    const a=ramp(-.035,.49,v)**.61,b=ramp(.21,1.26,v);
    const base=mix(mix(horizon,sky,a),top,b);
    const cloudShadow=mix(shade,horizon,ramp(.32,0,v)*.62);
    const horizonFade=ramp(0,sea?-.15:-.49,v);
    const ground=sea?mix(colors.far,sky,.14):mix(colors.far,shade,.48);
    const above=v>0,under=v<0&&sea;
    for(let i=0;i<w;i++){
      const u=(i+.5)/w,index=(j*w+i)*4;
      const d2=Math.max(0,2-2*(sin*altitude+cos*latitude*glint[i]));
      const disk=visible&&!veil?ramp(radius*radius*1.06,radius*radius*.93,d2):0;
      const halo=visible?1/(1+28*d2):0;
      const inner=visible?1/(1+192*d2):0;
      let alpha=0,light=0,reflection=0;
      if(above&&envelope>.001){
        // Compress the spacing towards the horizon and break the edges
        // with smaller bands. The same noise is used on both sides of 360°.
        const streak=noise(u*13,scale*.76,13);
        const x=u*21+.43*streak,z=scale*1.58+streak*.32;
        const n=fractal(noise,x,z,21);
        const high=noise(u*113,scale*13,113);
        const density=n*.8+high*.075+streak*.125;
        alpha=ramp(rain?.32:.475,rain?.58:.635,density)*envelope*(world.weather==='aurora'?.33:1);
        const l=clamp(.08+(n-noise(x*2+9.4,z*2+18.74,42))*.32+
          ramp(.67,.47,density)*.66+halo*.32+.085*high);
        light=l*.46+Math.round(l*8)/8*.54;
      }else if(under){
        const chop=noise(u*32,scale*18,32);
        const swell=noise(u*64,scale*4,64);
        const glitter=clamp(1-(1-glint[i])*28);
        reflection=(.34*chop+.39*swell+.27*noise(u*189,scale*34,189))*(.36+.84*glitter);
        reflection=ramp(.21,.76,reflection)*ramp(0,-.09,v);
      }
      if(veil)veil[index>>2]=255*(1-alpha*.62);
      const grain=(skyNoise()-.5)*2;
      for(let c=0;c<3;c++){
        let k=base[c]+(ground[c]-base[c])*horizonFade;
        const cloud=cloudShadow[c]+(edge[c]-cloudShadow[c])*light;
        k+=(solar[c]-k)*halo*(dark?.36:.71);
        k+=(cloud-k)*alpha*.93;
        k+=(solar[c]-k)*Math.max(disk*(1-.82*alpha),inner*.69,reflection*.87);
        pixels[index+c]=k+grain;
      }
      pixels[index+3]=255;
    }
  }
  if(!veil&&world.weather==='aurora')paintAurora(pixels,w,h,world,noise);
  stars(pixels,w,h,world,colors);
  if(veil){
    paintOrbits(pixels,w,h,world,colors,veil,noise);
    if(world.weather==='aurora')paintAurora(pixels,w,h,world,noise);
  }
  if(cloudSea)lowerClouds(pixels,w,h,world,colors,noise);
  skyline(pixels,w,h,world,colors,noise);
  return finishSky(pixels,w,h,world,colors);
}

function finishSky(pixels,w,h,world,colors){
  if(world.art)plate(pixels,w,h,world.art,true);
  if(world.land){
    // Fade distant paint into exactly the color at the far end of Three's
    // fog ramp. This also covers the horizon when a floor has a finite edge.
    const muted=fogColor(world,colors);
    for(let j=Math.floor(h*.46);j<h;j++){
      const blend=ramp(.463,.499,j/h);
      for(let i=0;i<w;i++){
        const k=(j*w+i)*4;
        for(let c=0;c<3;c++)pixels[k+c]+=(muted[c]-pixels[k+c])*blend;
      }
    }
  }
  return pixels;
}

let last;
export function skyCanvas(world){
  const {palette,horizon,weather,sun,time,seed,bearing,elevation}=world;
  const key=JSON.stringify([palette,horizon,weather,sun,time,seed,bearing,elevation,world.land,world.art,world.orbit,world.disc,world.theme]);
  if(last?.key===key)return last.canvas;
  const w=2048,h=1024;
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const image=new ImageData(paintSky(world,w,h),w,h);
  canvas.getContext('2d').putImageData(image,0,0);
  last={key,canvas};
  return canvas;
}

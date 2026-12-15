import { rgb, mix, hex, swatches } from './world-colors.js';
import { clamp, stream, noiseField, ramp, fractal } from './world-noise.js';
import { skyCanvas } from './sky-paint.js';

const surfaces=new Set(['shingles','crystal','canvas','shale','moss','sand','paving','porphyry','glazed','water','flow','foliage','opal','rainGlass']);
const frac=n=>n-Math.floor(n);
const pi=Math.PI;

export function paintWorld(ctx,style,color,seed=713){
  if(!surfaces.has(style))return false;
  const {width:w,height:h}=ctx.canvas;
  const base=rgb(color);
  const a=ctx.createImageData(w,h);
  const grain=stream(seed^142);
  const noise=noiseField(seed);
  const bright=mix(base,[247,255,255],.87);
  const dark=mix(base,[28,25,66],.57);
  const cloth=style==='canvas';
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const u=i/w,v=j/h,p=(j*w+i)*4;
    const random=grain()-.5;
    let value=1,highlight=0,shadow=0;
    switch(style){
      case 'shingles':{
        const row=Math.floor(v*9);
        const s=u*14+(row%2)*.5,t=frac(v*9);
        const seam=Math.abs(frac(s)-.5);
        const rowEnd=t+.4*seam;
        const under=rowEnd>.95;
        const gap=under?Math.abs(frac(s+.5)-.5):seam;
        const wear=noise(u*23,v*14,23,14);
        value=.94+random*.073+.094*wear+.056*Math.cos(row*3+Math.floor(s)*7);
        shadow=gap>.469||Math.abs(rowEnd-.95)<.038?.59:under?.31:.044+.08*gap;
        highlight=rowEnd>.816&&rowEnd<.92?.19:gap<.27?.044:.018;
        break;
      }
      case 'crystal': {
        const col=Math.floor(u*8);
        const s=frac(u*8);
        const facet=.5+.5*Math.sin(col*29);
        const border=Math.min(s,1-s);
        const glint=frac(v+.33*s+facet*.6);
        value=.93;
        shadow=clamp(.65-v*.54+facet*.42-.5*glint);
        highlight=clamp((1-facet)*.61*v+(glint>.84?.4:0)+
          (border<.06?.46:0)+.64*ramp(.68,1,v)+.31*ramp(.22,0,v));
        break;
      }
      case 'rainGlass':
      case 'opal':{
        const band=frac(u+.094*Math.sin(v*4)+.04*Math.sin(v*8));
        const reflection=band>.108&&band<.126||band>.713&&band<.751;
        const brightEdge=ramp(.23,.05,Math.abs(band-.2))+.48*ramp(.11,0,Math.abs(band-.68));
        const mirror=style==='rainGlass';
        highlight=clamp((mirror?.29:.44)*brightEdge+.17*noise(u*8,v*6,8,6)+
          (reflection?.37:0)+(mirror?0:.1+.31*ramp(.49,.04,v)));
        shadow=clamp((mirror?.45:.31)+.42*v-.35*brightEdge);
        if(mirror)value=.88+.16*Math.cos(v*10);
        break;
      }
      case 'canvas':{
        const panel=frac(u*3);
        const seam=panel<.035||panel>.975;
        const fold=Math.sin(6*pi*u+Math.sin(v*pi*2)*.74);
        value=.88+fold*.065+random*.082+((i-j)&1)*.025;
        shadow=seam?.34:.045;
        highlight=.09*Math.max(0,fold);
        break;
      }
      case 'porphyry':{
        const grain=fractal(noise,u*3,v*3,3,3),fleck=noise(u*15,v*15,15,15);
        value=.91+.24*grain+random*.097;
        shadow=.16*fleck+(grain<.28?.095:0);
        highlight=.065*(1-fleck)+.075*(grain>.63?1:0);
        break;
      }
      case 'glazed':{
        const col=Math.floor(8*u),row=Math.floor(8*v);
        const first=(col+row)%2===0;
        const grout=Math.min(frac(8*u),frac(8*v));
        const reflection=noise(u*7,v*7,7,7);
        value=first?.99:.67;
        shadow=grout<.068?.64:(first?.1:.43);
        highlight=grout>.07&&grout<.119?.095:reflection*.038;
        break;
      }
      case 'shale':{
        const cloud=fractal(noise,u*5,v*4,5,4);
        const face=noise(u*14,v*8,14,8);
        const crack=frac(v*7+1.62*cloud+.19*face);
        value=.76+.12*Math.floor(cloud*4)+random*.085;
        shadow=(crack<.085?.36:crack>.93?.16:0)+.25*face;
        highlight=crack>.83&&crack<.93?.12:.014;
        break;
      }
      case 'moss':{
        const tuft=fractal(noise,u*6,v*6,6,6);
        value=.97+random*.17+.31*(tuft-.5);
        shadow=clamp(.76-tuft+random*.22);
        highlight=tuft+random*.41>.72?.21:0;
        break;
      }
      case 'sand':{
        const n=fractal(noise,u*2,v*3,2,3);
        const ridge=frac(v*13+1.26*Math.sin(u*2*pi)+1.2*n);
        value=.87+.217*n+random*.088;
        highlight=.11*Math.sin(ridge*pi)+.075*(random>.45?1:0);
        shadow=.2*ramp(.75,.99,ridge);
        break;
      }
      case 'foliage':{
        const broad=noise(u*5,v*5,5,5);
        const leaf=noise(u*20,v*17,20,17);
        const cluster=.39*broad+.61*leaf;
        value=.94+.2*cluster;
        shadow=.31*(1-v)+(cluster<.34?.54:cluster<.56?.19:0);
        highlight=cluster>.683?.22*v:cluster>.58?.099*v:0;
        break;
      }
      case 'flow':{
        const wobble=.011*Math.sin(5.1*u+7*v);
        const streak=fractal(noise,(u+wobble)*26,v*2,26,2);
        const curl=noise(u*12,v*15,12,15);
        const froth=ramp(.34,0,v)*curl+ramp(.84,1,v)*.41;
        highlight=clamp(froth+.58*ramp(.41,.72,streak)+(streak>.71?.33:0));
        shadow=clamp((.59-streak)*1.69);
        value=.95+.077*curl;
        break;
      }
      case 'water':{
        const n=fractal(noise,u*4,v*21,4,21);
        const foam=noise(u*11,v*39,11,39);
        const crest=n*.76+foam*.24;
        value=1-.32*Math.round(n*6)/6;
        shadow=clamp(1.1*(.61-crest));
        highlight=crest>.735?.71:crest>.614?.32:.08*n;
        break;
      }
      case 'paving':{
        const row=Math.floor(v*6);
        const x=u*4+(row%2)*.5;
        const k=Math.floor(x)%4;
        const wear=noise(u*14,v*14,14,14);
        const joint=Math.min(frac(x),1-frac(x),frac(v*6)*.7,.7-frac(v*6)*.7);
        const tone=.9+.091*Math.sin(k*9-row*3)+random*.11+wear*.094;
        value=tone;
        shadow=joint<.017+.017*wear?.67:joint<.055?.26:.05;
        highlight=joint>=.032&&joint<.061&&frac(v*6)>.38?.15:0;
        break;
      }
    }
    for(let c=0;c<3;c++){
      const tint=(base[c]+(dark[c]-base[c])*shadow)*value;
      a.data[p+c]=tint+(bright[c]-tint)*highlight;
    }
    a.data[p+3]=255;
  }
  ctx.putImageData(a,0,0);
  if(cloth){
    ctx.fillStyle='#ffeed86a';
    for(let i=0;i<w;i+=4)for(const y of [2,h-3])ctx.fillRect(i,y,2,1);
  }
  return true;
}

// The same seed, horizon and weather are seen behind a pane of glass and
// outdoors. The pane stays an ordinary painted surface on native/GLB export.
export function paintWindow(ctx,world){
  const {width:w,height:h}=ctx.canvas;
  const src=skyCanvas(world);
  const cols=swatches(world);
  const rng=stream(world.seed^901);
  const x=src.width*(world.bearing/(2*pi)+.5);
  const width=src.width*.214,height=src.height*.18;
  for(let i=-1;i<=1;i++)ctx.drawImage(src,x-width/2+i*src.width,src.height*.4,width,height,0,0,w,h);
  const wash=ctx.createLinearGradient(0,0,w,h);
  wash.addColorStop(0,hex(cols.sky)+'80');
  wash.addColorStop(.33,hex(cols.edge)+'22');
  wash.addColorStop(.62,'#1319361c');
  wash.addColorStop(1,'#21306855');
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#efffff48';
  for(let i=0;i<5;i++){
    const x=(.12+.19*i)*w;
    ctx.lineWidth=i%2?7:2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x-w*.23,h);ctx.stroke();
  }
  if(world.weather==='rain')paintRaindrops(ctx,rng);
}

export function paintRaindrops(ctx,rng){
  const {width:w,height:h}=ctx.canvas;
  ctx.save();
  for(let i=0;i<w*h/50;i++){
    const x=rng()*w,y=rng()*h,thick=rng()>.86;
    const len=2+Math.floor(rng()**4*h*.15);
    ctx.strokeStyle=thick?'#cef6ffbf':'#d7f0ff62';
    ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-len*.21,y+len);ctx.stroke();
    if(thick){
      ctx.fillStyle='#16244380';ctx.fillRect(x-1,y+1,2,2);
      ctx.fillStyle='#cdf6ffe0';ctx.fillRect(x,y+3,1,1);
    }
  }
  ctx.restore();
}

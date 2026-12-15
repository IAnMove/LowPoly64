import { mix } from './world-colors.js';
import { stream, ramp, clamp, fractal } from './world-noise.js';

// The horizon is a cylindrical matte in normalized coordinates. A brush
// crossing the first or last meridian continues on the other side.
export function panoramaBrush(a,w,h){
  const u=w/2048;
  function line(x,top,bottom,color,k=1,opacity=1){
    const column=(Math.round(x)%w+w)%w;
    const begin=Math.max(0,Math.floor(top)),end=Math.min(h,Math.ceil(bottom));
    const r=k*color[0]*opacity,g=k*color[1]*opacity,b=k*color[2]*opacity;
    for(let i=4*(begin*w+column);i<4*(end*w+column);i+=4*w){
      a[i]=a[i]*(1-opacity)+r;
      a[i+1]=a[i+1]*(1-opacity)+g;
      a[i+2]=a[i+2]*(1-opacity)+b;
    }
  }
  function dot(x,y,r,color,k=1,opacity=1){
    for(let i=Math.ceil(-r);i<=r;i++){
      const d=Math.sqrt(r*r-i*i);
      line(x+i,y-d,y+d+.4*u,color,k,opacity);
    }
  }
  const ridge=(top,x)=>top[(Math.round(x)%w+w)%w];
  function veil(y0,y1,ink,alpha){
    for(let j=Math.floor(h*y0);j<h*y1;j++){
      const strength=alpha*ramp(y0,y1,j/h);
      for(let i=j*w*4;i<(j+1)*w*4;i+=4){
        for(let c=0;c<3;c++)a[i+c]+=(ink[c]-a[i+c])*strength;
      }
    }
  }
  return {line,dot,ridge,veil,u};
}

// Staggered hillsides double as the foundations for a coastal town. For
// limestone pillars, warp the contours and expose the strata on the cliffs.
export function paintHills(data,w,h,world,colors,noise,settle){
  const {horizon,far,sky,edge,dark}=colors;
  const brush=panoramaBrush(data,w,h);
  const {line,dot,ridge,u}=brush;
  const open=world.weather==='aurora';
  const karst=!settle;
  const warm=colors.sunset;
  const mist=mix(horizon,sky,dark?.42:.22);
  const green=mix(far,dark?[29,62,69]:warm?[84,86,67]:[30,91,67],.68);
  const lush=mix(green,dark?[64,127,116]:[173,192,87],.49);
  const leaves=mix(lush,edge,.24);
  for(let layer=0;layer<4;layer++){
    const rng=stream(world.seed^((layer+1)*73));
    const ink=mix(mist,karst?green:far,[.29,.49,.79,.92][layer]);
    const light=mix(ink,edge,karst?.36:.24);
    const top=new Int32Array(w);
    const phase=rng()*87;
    const freq=(karst?21:8)-layer;
    const y=[.482,.487,.499,.513][layer];
    const reach=karst?[.136,.126,.113,.079][layer]:[.121,.092,.084,.063][layer];
    for(let x=0;x<w;x++){
      const t=x/w;
      const shape=noise(t*freq,phase,freq);
      const n=fractal(noise,t*freq,phase+.62,freq);
      const exposed=ramp(.31,.625,shape*.51+n*.49);
      const variation=karst?exposed*.58+.31*n+.072*noise(t*235,phase,235):.39*shape+.61*n;
      const angle=(t-.5)*Math.PI*2-world.bearing;
      const valley=world.sun==='hidden'?0:ramp(.884,1,Math.cos(angle))*.36;
      const cut=1-Math.max(valley,open?.28:0);
      top[x]=Math.floor((y-reach*variation*cut)*h);
    }
    const distance=[.17,.35,.72,.95][layer];
    for(let x=0;x<w;x++){
      const t=x/w;
      const offset=top[x];
      const slope=Math.max(-1,Math.min(1,(ridge(top,x+2)-ridge(top,x-2))*.18));
      const sun=world.sun==='hidden'?.35:Math.sin(world.bearing-(t-.5)*2*Math.PI);
      const crown=karst?noise(t*146,7+layer,146):0;
      const bottom=Math.min(h,Math.ceil(h*.566));
      for(let j=offset;j<bottom;j++){
        const d=(j-offset)/h;
        const wave=noise(t*72+1.4*d,phase+8*d,72);
        const cracks=noise(t*226+wave*.87,phase+31*d,226);
        const patch=noise(t*158,phase+85*j/h,158);
        const side=clamp(.24-.43*sun*slope+.85*(wave-.5)+.6*(cracks-.47));
        const l=Math.round(side*4)*.25;
        const cover=karst&&layer>0&&d<.026*crown*(.5+patch)&&patch>.3+.09*side;
        const fog=ramp(.006,.094,d)*.78+.12*ramp(.455,.515,j/h);
        const i=(j*w+x)*4;
        for(let c=0;c<3;c++){
          let v=ink[c]+(light[c]-ink[c])*l;
          if(cover)v+=(green[c]+(leaves[c]-green[c])*patch-v)*distance*.82;
          data[i+c]=v+(mist[c]-v)*fog;
        }
      }
    }
    if(karst&&layer>0){
      const water=mix([114,196,219],edge,dark?.29:.5);
      const count=21-layer*3;
      for(let i=0;i<count;i++){
        const x=(i+.18+.56*rng())*w/count;
        const rise=ridge(top,x);
        const thick=(.84+layer*rng()*1.42)*u;
        if(rise>h*.452||Math.abs(rise-ridge(top,x-2))>h*.01)continue;
        const end=Math.min(h*.508,rise+h*(.081+.033*rng()));
        for(let j=rise;j<end;j++){
          const v=(j-rise)/(end-rise);
          const cx=x+(1.6*v*v+noise(phase,j/h*150)*.7)*u;
          const alpha=ramp(.02,.16,v)*ramp(1,.34,v)*(.23+.66*distance);
          for(let dx=0;dx<thick*(.7+v*.54);dx++)
            line(cx+dx,j,j+1,dx===1?edge:water,.73+noise(x+dx,j/h*74)*.52,alpha);
        }
      }
    }
    if(settle&&layer>=2)settle(brush,w,h,top,layer,world,colors);
    // Flat-topped, wind-blown clumps on exposed ledges.
    const treeColor=mix(mist,green,distance);
    for(let i=0;i<60+layer*16;i++){
      const x=rng()*w,start=ridge(top,x);
      if(Math.abs(start-ridge(top,x+1))>h*.01||start>.505*h)continue;
      const r=(.8+rng()*(1.2+layer))*u;
      const bend=(rng()-.5)*r;
      line(x,start-r*1.63,start+r,treeColor,.74);
      for(let n=0;n<3;n++)dot(x+bend+(n-1)*r*.69,start-(n===1?1.77:1.26)*r,r*.73,treeColor,.88+.2*rng());
      if(layer>1)line(x+bend-1,start-r*2.35,start-r*2,leaves,.9,.55);
    }
  }
  brush.veil(.465,.57,mist,.94);
}

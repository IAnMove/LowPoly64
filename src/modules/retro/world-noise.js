// Independent deterministic streams keep textures and sky stable when an
// artist adds a row or changes how many foreground objects are repeated.
export function stream(seed){
  let x=seed>>>0;
  return ()=>{
    x=(Math.imul(x,1664525)+1013904223)>>>0;
    return x/4294967296;
  };
}

export const clamp=v=>v<0?0:v>1?1:v;
export function ramp(a,b,x){
  const u=clamp((x-a)/(b-a));
  return u*u*(3-2*u);
}

// Cubic interpolation. An integer period in each axis makes either the
// whole hand-painted panorama or a single stamp wrap without a visible cut.
export function noiseField(seed){
  const random=stream(seed^0x9775);
  const a=Float32Array.from({length:65536},random);
  return function noise(x,y,w=256,h=256){
    let u=Math.floor(x),v=Math.floor(y);
    let s=x-u,t=y-v;
    s=s*s*(3-2*s);t=t*t*(3-2*t);
    u%=w;v%=h;
    if(u<0)u+=w;
    if(v<0)v+=h;
    const i=u+1===w?0:(u+1)&255,j=v+1===h?0:((v+1)&255)*256;
    u&=255;v=(v&255)*256;
    return (a[v+u]+s*(a[v+i]-a[v+u]))*(1-t)+(a[j+u]+s*(a[j+i]-a[j+u]))*t;
  };
}

export const fractal=(noise,x,y,w=256,h=256)=>
  noise(x,y,w,h)*.47+noise(x*2+9.4,y*2+18.6,w*2,h*2)*.28+
  noise(x*4-12.5,y*4,w*4,h*4)*.16+noise(x*8-2.7,y*8+9.2,w*8,h*8)*.09;

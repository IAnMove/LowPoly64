import { grain } from './print-map.js';

// One tile is five world metres. The three octave fields, the staggered
// joints and the worn edges all wrap at the texture boundary. A separate
// seed keeps floor detail from advancing the random sequence of the cast.
export function paving(width,height,seed=37,low=false){
  const pixels=new Uint8ClampedArray(width*height*4);
  let state=(seed^0xad1c7d17)>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const sx=rand(),sy=rand(),slabs=Array.from({length:12},()=>rand()*14-7);
  const frac=n=>n-Math.floor(n);
  const distance=n=>Math.min(frac(n),1-frac(n));
  const shade=v=>low?Math.round(v/8)*8:v;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width,v=(y+.5)/height;
    const field=n=>grain((u+sx)*n,(v+sy)*n,n);
    const cloud=field(5),stain=field(16),grit=field(68);
    const pits=rand(),chip=rand();
    const row=(v+.083)*4,j=Math.floor(row);
    const column=u*3+(j%2)*.5+.18,i=Math.floor(column);
    const slab=slabs[(i%3)+3*(j%4)];
    const seam=Math.min(distance(row)*1.25,distance(column)*5/3);
    const line=seam+.006*(grit-.5);
    const wear=cloud*.6+stain*.25+grit*.15;
    const wet=Math.max(0,.39-wear)*91;
    const dust=(grit-.5)*16+(pits-.5)*28+(chip<.036?-22:chip>.978?21:0);
    const cut=line<.011?-40:line<.028?8:0;
    const rim=Math.max(0,1-line/.12)*(11+11*stain);
    const value=134+slab+38*(wear-.5)+dust+cut-rim-wet;
    const warm=(stain-.46)*12-wet*.11;
    const at=(y*width+x)*4;
    pixels[at]=shade(value+warm+3);
    pixels[at+1]=shade(value);
    pixels[at+2]=shade(value-warm-2);
    pixels[at+3]=255;
  }
  return pixels;
}

export function paintPaving(ctx,seed,low){
  const {width:w,height:h}=ctx.canvas;
  const image=ctx.createImageData(w,h);
  image.data.set(paving(w,h,seed,low));
  ctx.putImageData(image,0,0);
}

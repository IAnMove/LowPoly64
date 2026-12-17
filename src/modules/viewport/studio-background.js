// A soft studio sweep shared by the browser and the optional offline
// preview. This is a background, never a mesh, texture on the subject,
// selection target or extra object in an exported file.
export const studioColors={ sky:'#121924',horizon:'#516781' };

export function studioBackdrop(width,height,sky,horizon,rgba=false) {
  const count=rgba?4:3;
  const pixels=new Uint8ClampedArray(width*height*count);
  const parse=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const top=parse(sky),base=parse(horizon);
  for (let y=0;y<height;y++) {
    const v=(y+.5)/height;
    const floor=.24/(1+Math.exp(-(v-.76)*29));
    for (let x=0;x<width;x++) {
      const dx=(x+.5)/width-.49;
      const d=dx*dx*2.7+(v-.69)*(v-.69)*2.1;
      const glow=Math.exp(-d*2.6);
      const t=Math.max(0,Math.min(1,.63*glow+.2*v+floor-.08));
      const i=((rgba?height-1-y:y)*width+x)*count;
      for(let k=0;k<3;k++)pixels[i+k]=top[k]+(base[k]-top[k])*t;
      if(rgba)pixels[i+3]=255;
    }
  }
  return pixels;
}

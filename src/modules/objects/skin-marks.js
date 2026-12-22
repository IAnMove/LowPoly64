// A pattern over a colour of the skin: the stripes of a tiger, the spots of a
// ladybird, the blotches of a cow, the plates of a tortoise or a checked
// shirt. It is painted, so it adds no triangles and follows the body when it
// moves. Fur gets an uneven hand, clothes a regular print.
export const markings=['stripes','spots','patches','mosaic','checks'];

const step=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const wrap=x=>x-Math.floor(x);

// noise is the value noise of the painter and size the width of a mark in
// metres. Returns how much of the mark covers a point, from 0 to 1.
export function markPattern({kind,size,along=1,loose=true},{noise,texel}){
  const soft=Math.max(.05,.8*texel/size);
  // Nearest of the points scattered in a lattice, and the one after it.
  const near=(x,y,z,jitter)=>{
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let a=9,b=9,own=0;
    for(let c=-1;c<2;c++)for(let d=-1;d<2;d++)for(let e=-1;e<2;e++){
      const p=i+c,q=j+d,r=k+e,h=n=>noise(p+n*17+300,q+n*5+300,r+n*11+300)-.5;
      const l=Math.hypot(p+.5+jitter*h(1)-x,q+.5+jitter*h(2)-y,r+.5+jitter*h(3)-z);
      if(l<a){b=a;a=l;own=h(4)+.5;}else if(l<b)b=l;
    }
    return [a,b,own];
  };
  // The groove of a coiled shell turns around the middle of its piece.
  if(kind==='coil')return ({piece:{lo,hi}},x,y,z)=>{
    const p=y-(lo[1]+hi[1])/2,q=z-(lo[2]+hi[2])/2,r=Math.hypot(p,q)/size;
    return step(-soft,soft,.16-Math.abs(wrap(r-Math.atan2(p,q)/(2*Math.PI))-.5))*step(.1,.3,r);
  };
  return ({frame:f,piece},x,y,z)=>{
    const p=[x-f.o[0],y-f.o[1],z-f.o[2]],by=v=>p[0]*v[0]+p[1]*v[1]+p[2]*v[2];
    // The muzzle and the eyes stay clean.
    const reach=f.polar?Math.hypot(...p):0,high=Math.max(...piece.hi.map((v,a)=>v-piece.lo[a])),clear=f.polar?step(.36*high,.48*high,reach):1;
    if(!clear)return 0;
    const t=f.polar?loose?reach:p[1]:f.trunk?p[along]:by(f.d);
    let v=0;
    if(kind==='stripes'){
      const s=x/size,q=y/size,r=z/size,wave=loose?.9*(noise(s*.5+f.seed,q*.5,r*.5)-.5):0,w=Math.abs(wrap(t/(2*size)+wave)-.5)*2;
      // A stripe of fur thins out and breaks. It ends before the belly.
      const thick=loose?.5+.9*(noise(s*.8+7,q*.8,r*.8+f.seed)-.5):.5,fade=loose&&f.trunk&&along===2?step(.12,.55,(y-piece.lo[1])/(piece.hi[1]-piece.lo[1])):1;
      v=step(-soft,soft,thick*fade-w-(fade<.05?1:0));
    }else if(kind==='spots'){
      const cell=size*(loose?1.7:1.9),[a,,own]=near(x/cell,y/cell,z/cell,loose?1:.2),r=loose?.2+.24*own:.27;
      v=step(-soft*.6,soft*.6,r-a);
    }else if(kind==='patches'){
      const s=size*1.9,n=.7*noise(x/s+31,y/s+3,z/s+13)+.3*noise(x/s*2.3+5,y/s*2.3,z/s*2.3+9);
      v=step(-.05*soft*8,.05*soft*8,n-.54);
    }else if(kind==='mosaic'){
      const cell=size*1.6,[a,b]=near(x/cell,y/cell,z/cell,1.1);
      v=step(.09-soft*.4,.09+soft*.4,b-a);
    }else{
      const around=f.polar||f.trunk?Math.atan2(p[0],p[along===2?1:2])*high*.36:p[0],band=c=>step(-soft,soft,.5-Math.abs(wrap(c/(2*size))-.5)*2);
      v=.5*band(around)+.5*band(t);
    }
    return v*clear;
  };
}

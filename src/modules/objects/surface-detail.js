// Procedural trim, registered in object space before painting. Only the
// pattern, repeat count and optional ink are stored in the editable recipe.
export const DETAILS = ['panel','vents','grip','wrap','flute','inlay','scales','circuit'];

const fract = x => x - Math.floor(x);
const center = x => Math.abs(fract(x) - .5);
const tau = Math.PI * 2;
const parse = str => {
  const full = str.length === 4 ? str.slice(1).split('').map(v => v + v).join('') : str.slice(1);
  return [0,2,4].map(i => parseInt(full.slice(i,i+2),16));
};
const mix = (a,b,t) => '#' + a.map((v,i) =>
  Math.round(v + (b[i]-v)*t).toString(16).padStart(2,'0')).join('');

// Fourteen swatches at four coverages. The high quality modes can
// antialias sub-texel trim without expanding the map to true color.
export function detailPalette({ pattern, ink }, color, antialias) {
  const rgb = parse(color), dark = [6,9,16], white = [255,248,223];
  const accent = parse(ink ?? (pattern === 'circuit' ? '#6bead9' : '#f6c575'));
  const inks = [
    ...[.84,.62,.39,.2,.1].map(t=>mix(rgb,dark,t)),
    ...[.09,.21,.38,.59].map(t=>mix(rgb,white,t)),
    ...[.58,.26,0].map(t=>mix(accent,dark,t)),
    mix(accent,white,.36),mix(accent,white,.79),
  ];
  return antialias ? [.25,.5,.75,1].flatMap(t=>inks.map(v=>mix(rgb,parse(v),t))) : inks;
}

const defaultCount = { panel:3, vents:6, grip:9, wrap:7, flute:12, inlay:6, scales:8, circuit:4 };

// A 2 by 2 footprint projected back onto the triangle in local space.
// Calculating the two gradients once keeps the fragment loop allocation-free.
export function detailSampler(ornament,a,b,c,area,ux,uy,vx,vy) {
  const gradient = (key,x,y) => ((b[key]-a[key])*x+(c[key]-a[key])*y)*.25/area;
  const dx = key => gradient(key,vy,-uy), dy = key => gradient(key,-vx,ux);
  const ax=dx('a'),bx=dx('b'),cx=dx('c'),ay=dy('a'),by=dy('b'),cy=dy('c');
  return (A,B,C,face,base) => {
    let count=0,ink=-1,accent=0;
    for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){
      const id=ornament(A+i*ax+j*ay,B+i*bx+j*by,C+i*cx+j*cy,face,base);
      if(id<0)continue;
      if(id>=9) {
        ink=id;
        accent++;
      } else if(!accent) ink=ink<0?id:Math.round((ink+id)/2);
      count++;
    }
    return count ? ink+((accent||count)-1)*14 : -1;
  };
}

export function surfaceDetail({ pattern, count = defaultCount[pattern] }, rounded) {
  return (a,b,c,face,light) => {
    const cap = face===2 || face===3;
    const turn = rounded && !cap;
    // The azimuth is continuous through a cylinder's atlas seams.
    const u = turn ? .5+Math.atan2(a,c)/tau : .5+.5*(face<2?c:a);
    const v = .5+.5*(cap?c:b);
    const x = Math.abs(u-.5), y = Math.abs(v-.5);
    const edge = Math.min(.5-y,turn?1:.5-x);
    const bright = light>7;
    const side = bright?6:5;
    const bevel = bright?8:7;
    const gold = bright?12:11;
    const n = count * (turn?2:1);
    if (pattern==='panel' || pattern==='vents') {
      // A mitred gasket, a light-catching lip and slotted corner screws.
      const contour = Math.min(edge,turn?1:(.934-x-y)*.707);
      if (contour<.042) return -1;
      if (contour<.063) return contour<.055 ? 1 : side;
      if (!turn) {
        const dx=x-.381, dy=y-.381, d=dx*dx+dy*dy;
        if (d<.00092) {
          if(d>.00056) return 1;
          if(Math.abs(dx+dy)<.009) return 1;
          return dy>dx ? bevel : 5;
        }
      }
      if (pattern==='vents') {
        if (y>.33 || (!turn && x>.342)) return -1;
        const t=fract((v-.17)*count/.66);
        const cut=turn?1:Math.min(1,(.342-x)*30);
        if (Math.abs(t-.5)>.39*cut) return -1;
        return t<.24 ? side : t<.57 ? 0 : t<.82 ? 2 : 4;
      }
      if(y>.415 && y<.431 && (turn || x<.2) && center(n*2*u)<.39) return gold;
      if(x>.423 && x<.435 && y<.18 && !turn) return 3;
    } else if (pattern==='grip') {
      if(edge<.046)return edge<.035 ? -1 : 2;
      const d=Math.min(center(u*n+v*count),center(u*n-v*count));
      return d<.048 ? 1 : d<.105 ? 3 : d<.155 ? side : -1;
    } else if (pattern==='wrap') {
      if(cap && rounded)return -1;
      const q=fract(count*v+u);
      return q<.095 ? 1 : q<.17 ? 3 : q<.23 ? side :
        q>.85 && q<.91 && center(u*28)<.33 ? gold : -1;
    } else if (pattern==='flute') {
      const t=cap && rounded ? .5+Math.atan2(a,c)/tau : u;
      if(cap && rounded && Math.hypot(a,c)<.69)return -1;
      if(!cap && edge<.062)return edge<.036 ? -1 : side;
      const q=fract(t*n);
      return q<.21?2:q<.26?1:q<.37?bevel:q>.86?4:-1;
    } else if (pattern==='inlay') {
      if(cap && rounded) {
        const r=Math.hypot(a,c), angle=Math.atan2(a,c);
        const line=Math.abs(r-(.63+.14*Math.cos(count*angle)));
        if(line<.036 || Math.abs(r-.87)<.024 || Math.abs(r-.26)<.043)return gold;
        if(line<.07 || Math.abs(r-.87)<.055)return 1;
        return -1;
      }
      if(edge<.067)return -1;
      if(edge<.103)return edge<.077?1:gold;
      const z=fract(u*n);
      const path=Math.abs(y-.258*Math.abs(Math.sin(z*Math.PI)));
      if(path<.026)return gold;
      if(path<.052)return 2;
      if(Math.abs(z-.5)+y*1.35<.147)return y<.06?12:10;
      if(y>.354 && y<.377 && center(u*n*2)<.38)return 9;
    } else if (pattern==='scales') {
      const row=Math.floor(v*count);
      const dx=center(u*n+(row%2)*.5);
      // End each scallop inside its row, away from the staggered seam.
      const shell=fract(v*count)-.22-dx*dx*1.94;
      return shell<-.19?-1:shell<-.1?4:shell<0?3:shell<.063?1:shell<.103?gold:shell<.15?side:-1;
    } else if (pattern==='circuit') {
      if(edge<.045)return -1;
      const vx=fract(u*n)-.5, vy=fract(v*count)-.5;
      const d=Math.hypot(vx-.22,vy+.13);
      if(d<.106)return d<.048?13:d<.077?9:1;
      const rail=Math.abs(vx+.19+.32*Math.min(1,Math.max(0,(.12-vy)*3.125)));
      if(rail<.025||Math.abs(vy+.13)<.024&&vx<.215)return gold;
      if(rail<.069||Math.abs(vy+.13)<.064&&vx<.215)return 2;
      if(Math.abs(vx-.21)<.09 && vy>.17 && vy<.32)return 3;
    }
    return -1;
  };
}

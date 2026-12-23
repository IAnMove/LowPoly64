import { validTexture } from './scene-schema.js';

// Models often write compact relative strokes (h, v, l) for small patches.
// Convert only the path language the editor draws. Reject bad separators,
// incomplete groups and out-of-bounds sums. No markup parsing or DOM needed.
const arities={M:2,L:2,H:1,V:1,Q:4,C:6,Z:0};
const bound=n=>Number.isFinite(n)&&Math.abs(n)<=128;
const round=n=>+n.toFixed(5);

export function absolutePrint(path){
  if(typeof path!=='string'||path.length>159||!/^[mM][mMlLhHvVqQcCzZ0-9., +\-]{3,158}$/.test(path)||
     validTexture('svg:'+path))return;
  let x=0,y=0,startX=0,startY=0,result='';
  for(const [,letter,body] of path.matchAll(/([a-z])([^a-z]*)/ig)){
    const command=letter.toUpperCase(),relative=command!==letter;
    const arity=arities[command];
    if(!arity){
      if(body.trim())return;
      x=startX;y=startY;result+='Z';
      continue;
    }
    const s=body.trim();
    if(!s||/(^,|,\s*,|,$)/.test(s))return;
    const raw=s.replace(/([\d.])(?=[+-])/g,'$1 ').split(/[\s,]+/);
    if(raw.some(w=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(w)||!bound(+w))||raw.length%arity)return;
    const values=raw.map(Number);
    for(let i=0;i<values.length;i+=arity){
      const xy=values.slice(i,i+arity).map((value,j)=>
        round(value+(relative?(command==='V'||j%2?y:x):0)));
      if(!xy.every(bound))return;
      if(command!=='V')x=xy[command==='H'?0:arity-2];
      if(command!=='H')y=xy[arity-1];
      if(command==='M'&&!i){startX=x;startY=y;}
      result+=(i?' ':command)+xy.join(' ');
    }
  }
  if(result.length<=159&&validTexture('svg:'+result))return result;
}

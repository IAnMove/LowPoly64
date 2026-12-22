// Models often take @face, @chest or @headTop for the middle of the body and
// add half of it again, so a letter or a visor floats in the air. A free piece
// that touches nothing goes back to the surface it was hung on.
const numbers=w=>w.split(',').map(Number);

// Boxes in centimetres along every stroke, mirrored copies included.
function bounds(stroke){
  const [id,,shape,...points]=stroke.split(/\s+/),rows=points.map(numbers),out=[];
  const half=/^(?:path|ribbon\w*)$/.test(shape)?([,,,d=4])=>[d/2,d/2,d/2]:shape==='Y'?([,,,w,d=w])=>[w/2,.5,d/2]:shape==='Z'?([,,,w,h=w])=>[w/2,h/2,.5]:null;
  const steps=half?rows.slice(1).map((r,i)=>[rows[i],r]):rows.length>1?[[rows[0]]]:[];
  for(const step of steps)for(const side of id.endsWith('*')?[1,-1]:[1]){
    const ends=step.map(r=>({c:[r[0]*side,r[1],r[2]],h:half?half(r):rows[1].slice(0,3).map(v=>v/2)}));
    const box={lo:[0,1,2].map(a=>Math.min(...ends.map(e=>e.c[a]-e.h[a]))),hi:[0,1,2].map(a=>Math.max(...ends.map(e=>e.c[a]+e.h[a])))};
    if(box.lo.concat(box.hi).every(Number.isFinite))out.push(box);
  }
  return out;
}
// The shortest way from one group of boxes to another.
function gap(a,b){
  let best=[Infinity];
  for(const p of a)for(const q of b){const d=[0,1,2].map(i=>q.lo[i]>p.hi[i]?q.lo[i]-p.hi[i]:q.hi[i]<p.lo[i]?q.hi[i]-p.lo[i]:0),far=Math.hypot(...d);if(far<best[0])best=[far,d];}
  return best;
}
const touch=(a,b)=>a.some(p=>b.some(q=>[0,1,2].every(i=>p.lo[i]<q.hi[i]+1.5&&p.hi[i]>q.lo[i]-1.5)));

// Depth of the body behind or before one point. Every box is read as a round
// slice. The face of a muzzle is its tip, far from the brow.
function surface(boxes,x,y,sign){
  let best;
  for(const {lo,hi} of boxes){
    const wide=(hi[0]-lo[0])/2,across=(x-(hi[0]+lo[0])/2)/wide;
    if(Math.abs(across)>=1||y<lo[1]||y>hi[1])continue;
    const z=(hi[2]+lo[2])/2+sign*(hi[2]-lo[2])/2*Math.sqrt(1-across*across);
    if(best===undefined||(z-best)*sign>0)best=z;
  }
  return best;
}

// lines are the plan and strokes what it drew, with the free ones at the end.
export function settle(lines,strokes,note){
  const free=lines.flatMap((l,i)=>l.startsWith('+')?[i]:[]),boxes=strokes.map(bounds),from=strokes.length-free.length,held=new Set(strokes.map((_,i)=>i).filter(i=>i<from));let changed=false;
  // What touches the body holds what touches it in turn.
  for(let more=true;more;){more=false;for(let i=from;i<strokes.length;i++)if(!held.has(i)&&[...held].some(k=>touch(boxes[i],boxes[k]))){held.add(i);more=true;}}
  const out=[...lines];
  // A mirrored stroke on one hand leaves its copy in the air when the other
  // arm does something else.
  free.forEach((at,k)=>{
    if(!/^\+ \S+\* .*@hand[LR]/.test(lines[at]))return;
    const all=boxes[from+k],copy=all.filter((_,i)=>i%2);
    if([...held].some(i=>i!==from+k&&touch(copy,boxes[i])))return;
    out[at]=lines[at].replace('* ',' ');changed=true;note('«'+lines[at].split(' ')[1]+'» en una sola mano');
  });
  // A fist closes around a bar and not around a beam as wide as the body.
  for(const at of free){
    const words=out[at].split(' '),spots=words.slice(4),wide=spots.map(w=>Number(w.split(',')[1]));
    if(words[3]!=='path'||!spots.every(w=>/^@hand[LR]/.test(w))||!(Math.min(...wide)>14))continue;
    const k=10/Math.max(...wide);
    out[at]=words.slice(0,4).concat(spots.map((w,i)=>w.split(',')[0]+','+ +(wide[i]*k).toFixed(1))).join(' ');changed=true;note('Afina «'+words[1]+'»');
  }
  free.forEach((at,k)=>{
    const mine=boxes[from+k],words=lines[at].split(' '),spots=words.slice(4).filter(w=>w.startsWith('@')).map(w=>w.match(/^@(face|chest|back|headTop|handL|handR|tailTip)([+-][\d.]+)([+-][\d.]+)([+-][\d.]+)(,.*)?$/));
    if(held.has(from+k)||!mine.length||!spots.length||spots.some(s=>!s||s[1]!==spots[0][1]))return;
    if(spots.length>1||/^(?:hand|tail)/.test(spots[0][1])){
      // Something held comes to the hand along the way it was pushed out.
      if(spots.length>1){
        const [apart,way]=gap(mine,[...held].flatMap(i=>boxes[i]));
        if(apart>40)return;
        let i=0;
        out[at]=words.map((w,p)=>{if(p<4||!w.startsWith('@'))return w;const s=spots[i++];return '@'+s[1]+way.map((v,a)=>{const x=+(Number(s[a+2])+v+Math.sign(v)*.5).toFixed(1);return (x<0?'':'+')+x;}).join('')+(s[5]??'');}).join(' ');
        changed=true;note('Acerca «'+words[1]+'» al cuerpo');return;
      }
      const d=[2,3,4].map(i=>Number(spots[0][i])),far=Math.hypot(...d),half=Math.max(...mine.map(b=>Math.min(...d.map((v,a)=>Math.abs(v)>.01?(b.hi[a]-b.lo[a])/2*far/Math.abs(v):1e9)))),k=Math.min(1,(half+1)/far);
      if(!(k<1))return;
      out[at]=words.map(w=>w.startsWith('@')?'@'+spots[0][1]+d.map(v=>(v<0?'':'+')+ +(v*k).toFixed(1)).join('')+(spots[0][5]??''):w).join(' ');
      changed=true;note('Acerca «'+words[1]+'» al cuerpo');return;
    }
    const up=spots[0][1]==='headTop',axis=up?1:2,sign=spots[0][1]==='back'?-1:1,moves=spots.map(s=>Number(s[2+axis])*sign);
    // Its inner side ends half a centimetre under the surface.
    const half=(Math.max(...mine.map(b=>b.hi[axis]))-Math.min(...mine.map(b=>b.lo[axis])))/2,far=(Math.min(...moves)+Math.max(...moves))/2;
    let step=far-half+.5;
    if(!up&&mine.length===1){
      const [x,y,z]=[0,1,2].map(a=>(mine[0].lo[a]+mine[0].hi[a])/2),skin=surface([...held].flatMap(i=>boxes[i]),x,y,sign);
      if(skin!==undefined)step=(z-skin)*sign-half+.5;
    }
    if(step<=0)return;
    let i=0;
    out[at]=words.map((w,p)=>{
      if(p<4||!w.startsWith('@'))return w;
      const s=spots[i++],d=[s[2],s[3],s[4]].map(Number);d[axis]-=step*sign;
      return '@'+s[1]+d.map(v=>(v<0?'':'+')+ +v.toFixed(1)).join('')+(s[5]??'');
    }).join(' ');
    changed=true;note('Acerca «'+words[1]+'» al cuerpo');
  });
  return changed?out:null;
}

// A blade that stands on a hanging hand runs along the arm and through the
// shoulder. That arm comes forward, the way anyone carries one.
export function raise(lines,note){
  let changed=false;
  for(const side of ['L','R']){
    let low=Infinity,high=-Infinity;
    for(const line of lines.filter(l=>l.startsWith('+')))for(const [,y,size] of line.matchAll(new RegExp('@hand'+side+'[+-][\\d.]+([+-][\\d.]+)[^ ]*(?: ([\\d.]+,[\\d.]+,[\\d.]+)$)?','g'))){
      const half=size?numbers(size)[1]/2:0;low=Math.min(low,+y-half);high=Math.max(high,+y+half);
    }
    if(!(high>=26&&low>=-14))continue;
    const own=lines.findIndex(l=>l.startsWith('arm'+side+' ')),both=lines.findIndex(l=>l.startsWith('arms ')),at=own>=0?own:both;
    if(at<0)continue;
    const words=lines[at].split(' '),pose=words.find(w=>['out','up','forward','hips','carry'].includes(w));
    if(pose)continue;
    if(own>=0)lines[own]=words.filter(w=>w!=='down').join(' ')+' forward';
    else lines.splice(both+1,0,'arm'+side+' forward');
    changed=true;note('arm'+side+' → forward');
  }
  return changed;
}

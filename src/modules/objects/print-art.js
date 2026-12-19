import { letters, paintText, strokeText } from './print-font.js';

export const PRINT_PATTERNS = ['sign','cover','pane','panel','vent','boards','brick','tile','stripe','facade','pixels'];
export const PRINT_FACES = ['right','left','top','bottom','front','back'];

const bytes = (hex) => {
  const full = hex.length===4 ? [...hex.slice(1)].map((s)=>s+s).join('') : hex.slice(1);
  return [0,2,4].map((i)=>parseInt(full.slice(i,i+2),16));
};
const hex = (rgb) => '#'+rgb.map((v)=>v.toString(16).padStart(2,'0')).join('');
const mix = (a,b,t) => a.map((n,i)=>Math.round(n+(b[i]-n)*t));
const digit='0123456789abcdef';

function palette(base, spec) {
  const body=bytes(base), dark=[19,18,31], light=[245,235,208];
  const bright=body[0]*0.26+body[1]*0.62+body[2]*0.12>154;
  const ink=spec.ink ? bytes(spec.ink) : bright ? dark : light;
  const warm=bytes('#ffb344'), cool=bytes('#70cbd0');
  const accent=spec.accent ? bytes(spec.accent) : body[0]>body[2]+15 ? cool : warm;
  const colors=[body,ink,mix(body,dark,.48),mix(body,light,.42),accent,mix(body,dark,.18),
    mix(body,light,.16),dark,light,mix(ink,body,.38),warm,cool,bytes('#bd4345'),
    bytes('#345583'),bytes('#6a9773'),bytes('#a73057')];
  for (const [i,c] of (spec.colors ?? []).entries()) colors[i]=bytes(c);
  return colors.map(hex);
}

function pixelArt(spec, color, aspect) {
  const { pattern, text='', seed=0 }=spec;
  const chars=letters(text);
  if (pattern==='pixels') return spec.rows.map((row)=>row.toLowerCase());
  let rng=seed+1;
  for (const c of color+text) rng=(Math.imul(rng,31)+c.charCodeAt(0))>>>0;
  const random=(n)=>{
    rng=(Math.imul(rng,1664525)+1013904223)>>>0;
    return Math.floor((rng/4294967296)*n);
  };
  const max=pattern==='sign'?128:80;
  const w=Math.max(chars.length*6+8,32,Math.round(max*Math.min(1,aspect)));
  const h=Math.max(24,Math.round(max*Math.min(1,1/aspect)),pattern==='cover'?48:0);
  const data = new Uint8Array(w*h);
  function fill(x,y,dx,dy,index) {
    const left=Math.max(0,Math.round(x)), right=Math.min(w,Math.round(x+dx));
    const top=Math.max(0,Math.round(y)), end=Math.min(h,Math.round(y+dy));
    if (left>=right || top>=end) return;
    for (let j=top;j<end;j++) data.fill(index,j*w+left,j*w+right);
  }
  function frame(x,y,dx,dy,shade,edge) {
    fill(x,y,dx,dy,shade);
    fill(x,y,dx,1,edge); fill(x,y,1,dy,edge);
    fill(x,y+dy-1,dx,1,2); fill(x+dx-1,y,1,dy,2);
  }
  function circle(x,y,r,c) {
    for(let i=-r;i<=r;i++){
      const n=Math.floor(Math.sqrt(r*r-i*i));
      fill(x-n,y+i,n*2+1,1,c);
    }
  }
  function rivets() {
    for(const x of [3,w-4]) for(const y of [3,h-4]) {
      fill(x-1,y,3,2,2); fill(x,y,2,1,8);
    }
  }
  if (pattern==='sign') {
    frame(0,0,w,h,7,3); frame(1,1,w-2,h-2,1,9); frame(3,3,w-6,h-6,0,6);
    rivets();
    paintText(chars,2,5,4,w-8,h-6,fill);
    paintText(chars,1,4,3,w-8,h-6,fill);
  } else if (pattern==='cover') {
    // Layered poster art, a masthead and a barcode at miniature scale.
    frame(0,0,w,h,0,3);
    const mid=h*.45;
    fill(2,Math.floor(h*.25),w-4,Math.floor(h*.48),random(2)?13:5);
    circle(w*(.3+random(40)/100),mid,Math.floor(w*.19),4);
    const theme=random(4);
    if (theme===0) {
      for(let x=2;x<w-3;x+=4) {
        const height=3+random(Math.floor(h*.23));
        fill(x,h*.73-height,4,height,7);
        if (random(3)) fill(x+1,h*.74-height,1,2,8);
      }
    } else if (theme===1) {
      for (let x=2;x<w-2;x++) {
        const ridge=h*(.12+.17*Math.abs(Math.sin(x*.15+seed)));
        fill(x,h*.73-ridge,1,ridge,7);
        fill(x,h*.73-ridge,1,3,8);
        if (x%5<2) fill(x,h*.69,1,3,11);
      }
    } else if (theme===2) {
      for (let y=0;y<Math.floor(h*.32);y++) {
        const px=w*.73-y*.7;
        fill(px,h*.33+y,Math.max(3,w*.14),1,7);
        fill(px-4,h*.33+y,2,1,8);
      }
      circle(Math.round(w*.4),Math.round(h*.58),Math.floor(w*.12),12);
    } else {
      const cx=Math.round(w*.48), r=Math.floor(Math.min(w*.16,h*.1));
      circle(cx,Math.round(h*.45),r,8);
      fill(cx-r*.8,h*.43,2*r,3,7);
      fill(cx-r,h*.56,r*2,h*.17,7);
      fill(cx-r*1.6,h*.61,r*3.2,h*.12,7);
    }
    const label=chars.length ? chars : letters('N'+(10+random(89)));
    paintText(label,1,1,1,w-2,Math.floor(h*.23),fill);
    fill(2,h*.75,w-4,2,4);
    for(let y=Math.ceil(h*.81);y<h-3;y+=3) fill(3,y,w*.33+random(5),1,1);
    fill(w*.66,h*.8,w*.3,h*.16,8);
    for(let x=Math.ceil(w*.69);x<w-3;x+=2) fill(x,h*.82,1,h*.12,random(3)?7:5);
  } else if (pattern==='facade') {
    const cols=Math.max(2,Math.floor(w/14)), floors=Math.max(2,Math.floor(h/15));
    const dx=w/cols, dy=h/floors;
    for(let i=0;i<cols;i++) for(let j=0;j<floors;j++) {
      const x=Math.round(i*dx), y=Math.round(j*dy);
      fill(x,y,dx,dy,random(3)?0:5);
      fill(x,y,1,dy,2); fill(x,y,dx,1,6);
      frame(x+2,y+2,dx-4,dy-5,random(5)?7:4,3);
      fill(x+dx*.5,y+2,1,dy-5,6);
      fill(x+2,y+dy*.37,dx-4,1,2);
      fill(x+1,y+dy-3,dx-2,1,3);
      if (i%3===0 && j%2===1) frame(x+1,y+dy-6,dx-2,5,5,3);
    }
  } else if (pattern==='pane') {
    frame(0,0,w,h,2,3);
    fill(3,3,w-6,h-6,5);
    for (let y=3;y<h-3;y++) {
      const x=Math.floor(w*.56-y*.52);
      fill(3,y,w-6,1,y<h*.33?6:y<h*.62?0:5);
      if(x>4) fill(x,y,3,1,3);
      if(x>9) fill(x-5,y,1,1,3);
    }
    for (let x=4;x<w-5;x+=5) {
      const n=random(Math.floor(h*.25))+2;
      fill(x,h-n-3,5,n,2);
      if (random(2)) fill(x+2,h-n-2,1,2,4);
    }
    const cols=Math.max(2,Math.round(w/(h*.63)));
    for(let x=1;x<cols;x++) frame(x*w/cols-1,1,3,h-2,7,3);
    frame(1,h*.28,w-2,3,7,3);
  } else if (pattern==='panel') {
    frame(0,0,w,h,0,3);
    frame(4,4,w-8,h*.46,7,2);
    for (let x=7;x<w-6;x+=3) fill(x,8,1,random(3)?2:4,9);
    const range=Math.floor(w*.45)+random(Math.floor(w*.27));
    fill(7,h*.37,range,2,11); fill(range+3,7,1,h*.31,12);
    const n=Math.max(2,Math.round(w/(h*.5)));
    for(let i=0;i<n;i++) {
      const x=Math.round(4+(w-8)*(i+.5)/n), y=Math.round(h*.74);
      const r=Math.max(2,Math.min(Math.floor(h*.145),Math.floor((w-10)/(2.5*n))));
      circle(x,y,r+1,2); circle(x,y,r,7); circle(x-1,y-1,r-2,6);
      fill(x,y-r,1,Math.ceil(r*.7),4);
    }
    rivets();
  } else if (pattern==='vent') {
    frame(0,0,w,h,5,3);
    for (let y=4;y<h-5;y+=5) {fill(4,y,w-8,3,7);fill(4,y+3,w-8,1,3);}
    rivets();
  } else if (pattern==='stripe') {
    const pitch=Math.max(6,Math.round(Math.min(w,h)*.43));
    for(let y=0;y<h;y++) for(let x=0;x<w;x++)
      if ((x+y)%pitch<pitch*.47) data[y*w+x]=1;
  } else {
    const wood=pattern==='boards', tile=pattern==='tile';
    const dx=wood ? Math.max(8,Math.round(w/6)) : tile ? 12 : 20;
    const dy=wood ? h : tile ? 12 : 9;
    for (let y=0;y<h;y+=dy) for(let x=(pattern==='brick' && y/dy%2 ? -dx/2 : 0);x<w;x+=dx) {
      frame(x,y,dx,dy,[0,0,0,5,6][random(5)],3);
      if(wood) for(let k=0;k<8;k++) fill(x+2+random(dx-3),random(h),1,random(24)+1,k%2?6:5);
    }
  }
  // Controlled wear is independent of the platform and never changes glyphs.
  for(let i=0;i<data.length;i++) if (data[i]===0 && random(10)===0) data[i]=random(2)?6:5;
  return Array.from({length:h},(_,y)=>Array.from(data.subarray(y*w,y*w+w),(n)=>digit[n]).join(''));
}

// A stamped plate at game resolution. Work directly in a small indexed
// canvas so its glyph coverage also survives a headless Node export.
function namePlate(spec, base, aspect) {
  const glyphs=letters(spec.text ?? '');
  const width=Math.max(54, 10*glyphs.length+28, Math.round(224*Math.min(1,aspect)));
  const h=Math.max(32, Math.round(176*Math.min(1,1/aspect)));
  const colors=palette(base,spec);
  const body=bytes(colors[0]), ink=bytes(colors[1]);
  for (let i=1;i<=6;i++) colors[i+9]=hex(mix(body,ink,i/7));
  const pad=Math.max(3,Math.round(Math.min(width,h)*.085));
  const pixels=new Uint8Array(width*h), coverage=new Uint8Array(pixels.length);
  for (let y=0;y<h;y++) for (let x=0;x<width;x++) {
    const u=Math.min(x,width-1-x), v=Math.min(y,h-1-y);
    const edge=Math.min(u,v);
    let id=edge<2 ? (y<h/2?3:2) : edge<3 ? 5 : 0;
    if (edge===pad && u+v>2*pad+1) id=9;
    if (width>h*1.6 && u>pad*1.6 && u<pad*2.15 && v>h*.26) id=4;
    pixels[x+y*width]=id;
  }
  function line(a,b,c,d,r) {
    const dx=c-a, dy=d-b, len=dx*dx+dy*dy;
    const ymax=Math.min(h,Math.ceil(Math.max(b,d)+r+1));
    const xmax=Math.min(width,Math.ceil(Math.max(a,c)+r+1));
    for (let y=Math.max(0,Math.floor(b-r-1));y<ymax;y++)
      for (let x=Math.max(0,Math.floor(Math.min(a,c)-r-1));x<xmax;x++) {
        const u=x+.5-a, v=y+.5-b;
        const t=len?Math.min(1,Math.max(0,(u*dx+v*dy)/len)):0;
        const p=x+y*width;
        const alpha=Math.min(1,Math.max(0,r+.52-Math.hypot(u-dx*t,v-dy*t)));
        coverage[p]=Math.max(coverage[p],Math.round(alpha*7));
      }
  }
  const gutter=pad*(width>h*1.6 ? 3.2 : 1.7);
  strokeText(glyphs,gutter,2*pad,width-2*gutter,h-4*pad,line);
  const rows=['0'.repeat(width),'0'.repeat(width)];
  for (let y=h-1;y>=0;y--) {
    let row='';
    for (let x=0;x<width;x++) {
      const i=x+y*width, f=coverage[i];
      row+=digit[f===7?1:f?9+f:pixels[i]];
    }
    rows.push(row);
  }
  return {format:'indexed4',origin:'bottom-left',filter:'linear',colorSpace:'sRGB',
    width,height:h+2,palette:colors,rows};
}

// Bottom-up indexed pixels suit the editor's flipY=false convention and
// Blender's pixel buffers. The two base rows are used for undecorated faces.
export function printImage(spec, base, aspect, smooth=false) {
  if (smooth && spec.pattern==='sign' && spec.text) return namePlate(spec,base,aspect);
  const artwork=pixelArt(spec,base,aspect);
  const width=artwork[0].length, blank='0'.repeat(width);
  return {format:'indexed4',origin:'bottom-left',filter:'nearest',colorSpace:'sRGB',
    width,height:artwork.length+2,palette:palette(base,spec),rows:[blank,blank,...artwork.reverse()]};
}

export function paletteIndex(image,x,y) {
  const row=image.rows[y];
  return parseInt(image.format==='indexed8' ? row.slice(2*x,2*x+2) : row[x],16);
}

export function printPixels(image) {
  const colors=image.palette.map(bytes);
  const data=new Uint8ClampedArray(image.width*image.height*4);
  let i=0;
  for (let y=0;y<image.height;y++) for (let x=0;x<image.width;x++) {
    const [r,g,b]=colors[paletteIndex(image,x,y)];
    data[i++]=r;data[i++]=g;data[i++]=b;data[i++]=255;
  }
  return data;
}

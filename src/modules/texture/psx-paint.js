// All art is generated at the final texel resolution. No network or SVG DOM.
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const pick = (r, values) => values[Math.floor(r() * values.length)];

function random(source) {
  let seed = 2166136261;
  for (const char of source) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const dither = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export function quantizePsx(bytes, width, noise, grain) {
  for (let i = 0; i < bytes.length; i += 4) {
    const p = i / 4;
    const rank = dither[(p % width & 3) + ((Math.floor(p / width) & 3) * 4)];
    const shift = (rank - 7.5) * 0.44 + (noise() - 0.5) * grain;
    for (let k = 0; k < 3; k++) {
      const level = Math.round(clamp(bytes[i+k] + shift, 0, 255) * 31 / 255);
      bytes[i+k] = Math.round(level * 255 / 31);
    }
  }
}

function facade({w,h,rect,r,worldWidth,worldHeight}, tower) {
  const columns = clamp(Math.round(worldWidth / (tower ? 1.65 : 2.2)), 2, Math.floor(w/8));
  const rows = clamp(Math.round(worldHeight / (tower ? 2.7 : 3.05)), 2, Math.floor(h/10));
  const cw = Math.floor((w-3)/columns), ch = Math.floor((h-4)/rows);
  const x0 = Math.floor((w-columns*cw)/2), y0 = Math.floor((h-rows*ch)/2);
  rect(0,0,w,h,tower ? '#060d2399' : '#1a102443');
  for (let i=0; i<columns; i++) {
    const x = x0+i*cw;
    rect(x,0,1,h,'#151328bb');
    rect(x+1,0,1,h,'#d7c6bb30');
    if (!tower && i%4===0) rect(x-1,0,1,h,'#17142577');
    for (let j=0; j<rows; j++) {
      const y = y0+j*ch;
      const a = x+2, b = y+2;
      const width = cw-3, height = ch-(tower?4:Math.max(5,Math.round(ch*0.36)));
      const lit = r() < (tower ? .26 : .35);
      rect(x,y,cw,1,'#0e122caa');
      rect(a-1,b-1,width+2,height+2,'#171728');
      rect(a,b,width,height,lit
        ? pick(r,['#ffdc88','#e7af64','#ffe8a6','#9eccd9','#d9af95','#ba8076'])
        : pick(r,['#1a1d31','#272337','#342e40','#262c45','#41364a']));
      rect(a,b,width,Math.ceil(height*.33),'#19122566');
      if (width>=6) rect(a+Math.floor(width*.5),b,1,height,'#161626cc');
      if (lit && r()<.46) rect(a,b+height-2,Math.floor(width*.5),2,'#2d2545aa');
      if (height>8) rect(a,b+3,width,1,'#20162e99');
      if (!tower) {
        rect(a-1,b+height+1,width+2,1,'#e1c8b069');
        if (r()<.32) {
          // Air conditioner and horizontal louvers.
          rect(a+1,b+height,6,4,'#10132a');
          rect(a,b+height-1,6,4,'#a69b92');
          rect(a+1,b+height,3,2,'#3f3747');
          rect(a+4,b+height,1,2,'#70656d');
        }
        if (r()<.28) rect(x+2,b+height+2,2,ch*(1+r()),'#1e1a292a');
      }
    }
  }
  for (let j=0; j<rows; j++) {
    const y = y0+j*ch;
    if (!tower && j%3===0) {
      rect(0,y-1,w,1,'#cab4a047');
      rect(0,y,w,2,'#16142785');
    }
  }
  rect(0,0,w,2,'#18192c');
  rect(0,h-2,w,2,'#111424');
}

function shop({w,h,rect,r}) {
  rect(0,0,w,h,'#1c14285a');
  const cols = Math.max(3,Math.floor(w/22));
  const step = Math.floor(w/cols);
  for (let i=0;i<cols;i++) {
    const x = i*step;
    rect(x,0,step-1,h,'#19152a');
    rect(x+2,6,step-4,h-11,pick(r,['#bd806f','#758aa5','#d69258','#b65951']));
    for (let y=11;y<h-5;y+=7) {
      rect(x+2,y,step-4,2,'#33213d');
      for (let k=3;k<step-4;k+=4)
        rect(x+k,y-4,3,4,pick(r,['#70414d','#fada79','#54657e','#df5455','#fbdbbf','#482039']));
    }
    rect(x+2,6,step-4,3,'#fff2bb');
    rect(x+4,10,2,h-16,'#fff4c958');
    rect(x+step-4,6,1,h-8,'#e2cbce90');
  }
  rect(0,h-5,w,5,'#272339');
}

function road({w,h,rect,r,ctx}) {
  // Baked reflections with horizontal breakup, independent from dynamic lights.
  rect(0,0,w,h,'#100d2488');
  for (const [center,color,breadth] of [
    [.09,[252,67,140],.072],[.21,[255,159,61],.04],[.36,[91,111,250],.045],
    [.49,[231,44,55],.063],[.69,[243,65,112],.035],[.82,[255,158,70],.065],[.96,[71,152,242],.032],
  ]) {
    const phase=r()*6;
    for (let y=0;y<h;y++) {
      const x = Math.round(w*center + (r()-.5)*5);
      const b = Math.max(1,Math.round(w*breadth*(.2+.95*r())));
      const alpha = (.21+.15*Math.sin(phase+y/h*6))*(.6+.6*r());
      rect(x-b*2,y,b*4,1,'rgba('+color+','+alpha*.3+')');
      rect(x-b,y,b*2,1,'rgba('+color+','+alpha+')');
      rect(x-1,y,2,1,'rgba('+color+','+alpha*.7+')');
    }
  }
  for(let i=0;i<325;i++)
    rect(r()*w,r()*h,2+r()*13,1,r()<.55?'#19172633':'#edc0b21c');
  for(const x of [3,w-5]) {
    rect(x,0,1,h,'#d9b272');
    rect(x+2,0,1,h,'#ba8d5a');
  }
  for (const x of [w/3,2*w/3])
    for (let y=4;y<h;y+=32) rect(x,y,2,11,'#efdccaaf');
  for (const x of [.21,.78]) {
    const y = Math.floor(r()*h);
    ctx.fillStyle = '#211d2988';
    ctx.fillRect(Math.floor(w*x),y,6,5);
    rect(w*x+1,y+1,4,1,'#9b909666');
    rect(w*x+1,y+3,4,1,'#9b909666');
  }
}

function surfaces({kind,rect,w,h,r,ctx}) {
  if (kind==='glass') {
    rect(0,0,w,h*.4,'#11172d70');
    rect(1,h*.68,w-2,h*.2,'#cec5eb39');
    ctx.fillStyle='#b9defa35';
    ctx.beginPath();
    for (const [u,v] of [[.43,0],[.57,0],[.28,1],[.14,1]]) ctx.lineTo(u*w,v*h);
    ctx.fill();
    rect(0,0,w,2,'#12162d');
    rect(0,h-3,w,3,'#1b1529');
    return;
  }
  if (kind==='metal' || kind==='wood') {
    const metal = kind==='metal';
    for(let x=0;x<w;x+=16) {
      rect(x,0,1,h,'#0a0b1caa');
      rect(x+1,0,1,h,'#fffae358');
      rect(x+2,0,14,h,'rgba(9,8,27,'+(r()*.19)+')');
      for (const y of [2,h-5]) {
        rect(x+3,y+1,2,2,'#0b0b1699');
        rect(x+3,y,2,1,'#fffce687');
      }
      for(let j=0;j<(metal?3:24);j++)
        rect(x+2+r()*13,r()*h,1,h*r()*.6,r()>.5?'#150d192e':'#ffb37d29');
    }
    if(metal) for (let y=8;y<h-8;y+=4) rect(w*.25,y,w*.5,2,'#16142588');
    return;
  }
  const brick = kind==='brick', tile = kind==='tile';
  const bh = brick?7:tile?12:32, bw = brick?15:bh;
  for (let y=0;y<h;y+=bh) {
    for(let x=brick && (y/bh)%2 ? -7:0;x<w;x+=bw) {
      rect(x,y,bw,bh,'rgba(13,11,27,'+(r()*.19)+')');
      rect(x,y,bw,1,'#1916217a');
      rect(x,y,1,bh,'#1416237a');
      rect(x+1,y+1,bw-1,1,'#fff3cd3c');
      if(!tile && !brick) for (const u of [4,27]) for (const v of [4,27]) rect(x+u,y+v,1,2,'#19132299');
    }
  }
}

function sign({kind,payload,ctx,w,h,color,rect}) {
  rect(0,0,w,h,'#120d26ad');
  rect(1,1,w-2,h-2,color);
  rect(2,2,w-4,h-4,'#0a071db8');
  ctx.save();
  ctx.shadowBlur=3;
  ctx.shadowColor=color;
  ctx.fillStyle=color;
  if (kind==='svg') {
    const unit = (Math.min(w,h)-6)/32;
    ctx.translate(w/2-16*unit,h/2-16*unit);
    ctx.scale(unit,unit);
    const shape = new Path2D(payload);
    ctx.fill(shape);
    ctx.fillStyle='#fff5d5';
    ctx.fill(shape);
  } else {
    const vertical = h>w;
    const rows = vertical ? Array.from(payload) : [payload];
    const line = (h-6)/rows.length;
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='900 '+Math.floor(line*.87)+'px "Microsoft YaHei", "Noto Sans CJK SC", Arial, sans-serif';
    for (const [i,text] of rows.entries()) {
      const y = 3 + line*(i+.54);
      ctx.fillStyle=color;
      ctx.fillText(text,w/2,y,w-9);
      ctx.shadowBlur=1;
      ctx.fillStyle='#fff1bc';
      ctx.fillText(text,w/2,y-1,w-10);
    }
  }
  ctx.restore();
}

export function paintPsxPanel(style, color, w, h, worldWidth, worldHeight, variation = 0) {
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d');
  const [kind] = style.split(':');
  const r=random([style,color,w,h,variation].join('|'));
  const rect=(x,y,width,height,fill)=>{
    ctx.fillStyle=fill;
    ctx.fillRect(Math.floor(x),Math.floor(y),Math.ceil(width),Math.ceil(height));
  };
  rect(0,0,w,h,color);
  const tools={ctx,kind,payload:style.slice(kind.length+1),w,h,worldWidth,worldHeight,color,r,rect};
  if(kind==='glow') {
    ctx.clearRect(0,0,w,h);
    const glow=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    glow.addColorStop(0,color);
    glow.addColorStop(.38,color+'64');
    glow.addColorStop(1,color+'00');
    rect(0,0,w,h,glow);
  }
  else if(kind==='facade' || kind==='tower') facade(tools,kind==='tower');
  else if(kind==='shop') shop(tools);
  else if(kind==='road') road(tools);
  else if(kind==='neon' || kind==='svg') sign(tools);
  else surfaces(tools);
  const image=ctx.getImageData(0,0,w,h);
  const grain = {road:10,concrete:23,brick:17,metal:12,glass:4,neon:4,svg:4}[kind] ?? 12;
  quantizePsx(image.data,w,r,grain);
  ctx.putImageData(image,0,0);
  return canvas;
}

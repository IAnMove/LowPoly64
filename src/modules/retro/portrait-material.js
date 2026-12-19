import { stream } from './world-noise.js';
import { hex, mix, rgb } from './world-colors.js';

const color=(a,b,f)=>hex(mix(rgb(a),rgb(b),f));

// Strokes run from the root (v=1) to the tip. A second, much wider
// highlight bends over the lock. No transparent cards or external atlas.
export function paintStrands(ctx,hair){
  const {width:w,height:h}=ctx.canvas;
  const seed=stream(3891);
  const dark=color(hair,'#0e0716',.59),lit=color(hair,'#ffe7c0',.29);
  ctx.save();ctx.scale(w/128,h/128);
  const volume=ctx.createLinearGradient(0,0,128,0);
  for(const [x,c] of [[0,dark],[.24,hair],[.43,lit],[.65,hair],[1,dark]])volume.addColorStop(x,c);
  ctx.fillStyle=volume;ctx.fillRect(0,0,128,128);
  for(let i=0;i<88;i++){
    const x=seed()*144-8;
    ctx.beginPath();ctx.moveTo(x,0);
    ctx.bezierCurveTo(x-3,36,x+9,66,x-2,129);
    ctx.strokeStyle=i%3?dark+'79':lit+'bd';ctx.lineWidth=.5+seed()*2.2;
    ctx.stroke();
  }
  for(let x=0;x<128;x++){
    const wave=5*Math.cos(x*Math.PI/64)+seed()*7;
    const sheen=ctx.createLinearGradient(0,-wave,0,128-wave);
    const gold=color(hair,'#fff0cc',.53);
    for(const [d,c] of [[0,dark+'b4'],[.21,dark+'33'],[.31,gold+'1d'],[.34,gold+'40'],
      [.39,gold+'1e'],[.44,dark+'24'],[.77,dark+'44'],[1,dark+'de']])sheen.addColorStop(d,c);
    ctx.fillStyle=sheen;ctx.fillRect(x,0,1,128);
  }
  ctx.restore();
}

// Follow the local fibre direction of a curved lock. The fine strands
// share a broad light band, avoiding a row of equally bright stripes.
export function paintGameStrands(ctx, hair) {
  const {width:w, height:h}=ctx.canvas, seed=stream(9517);
  const dark=color(hair,'#0e0716',.72),lit=color(hair,'#fff0cf',.45);
  const cool=color(hair,'#7983b0',.29);
  ctx.save();
  ctx.scale(w/192,h/192);
  const base=ctx.createLinearGradient(0,0,192,0);
  for(const [x,c] of [[0,dark],[.23,cool],[.32,hair],[.5,lit],[.69,hair],[.91,cool],[1,dark]])
    base.addColorStop(x,c);
  ctx.fillStyle=base;ctx.fillRect(0,0,192,192);
  for(let strand=0;strand<226;strand++) {
    const x=seed()*214-11, wind=5*Math.sin(x*.082)+seed()*2;
    const fine=strand>38;
    ctx.strokeStyle=(strand%3?dark:lit)+(fine?'6d':'39');
    ctx.lineWidth=fine?.38+1.24*seed():4+seed()*6;
    ctx.beginPath();ctx.moveTo(x,0);
    ctx.bezierCurveTo(x+wind,57,x+wind*1.7,111,x-wind*.76,193);
    ctx.stroke();
  }
  for(let i=0;i<192;i++) {
    const shift=9*Math.cos(i*Math.PI/96)+3*seed();
    const sheen=ctx.createLinearGradient(0,shift,0,192+shift);
    for(const [v,c] of [[0,dark+'b4'],[.17,cool+'25'],[.28,dark+'40'],[.419,lit+'82'],
      [.465,lit+'39'],[.59,dark+'16'],[.73,cool+'56'],[.9,dark+'56'],[1,dark+'bb']])sheen.addColorStop(v,c);
    ctx.fillStyle=sheen;ctx.fillRect(i,0,1,192);
  }
  ctx.restore();
}

export function paintFolds(ctx,leather=false){
  const {width:w,height:h}=ctx.canvas;
  ctx.save();ctx.scale(w/128,h/128);
  const seed=stream(leather?54:51);
  const shadow='#120b1d',light=leather?'#ffdfb5':'#e2ddff';
  // Bias the longest folds towards the waist, then use a smaller scale
  // seam running around both ends. Leave the centre legible for insignia.
  for(let i=0;i<26;i++){
    const x=seed()*128,y=i%2?128:0;
    ctx.save();ctx.translate(x,y);ctx.scale(1,y?-1:1);
    ctx.rotate((seed()-.5)*.81);
    const reach=12+seed()*48;
    ctx.fillStyle=shadow+'39';
    ctx.beginPath();ctx.moveTo(-2,0);ctx.quadraticCurveTo(4,reach*.45,0,reach);
    ctx.quadraticCurveTo(8,reach*.5,4,0);ctx.fill();
    ctx.fillStyle=light+(leather?'30':'18');
    ctx.beginPath();ctx.moveTo(5,0);ctx.lineTo(2,reach);ctx.lineTo(8,0);ctx.fill();
    ctx.restore();
  }
  const hem=ctx.createLinearGradient(0,0,0,128);
  for(const [x,y] of [[0,'a8'],[.017,'52'],[.07,'25'],[.19,'00'],[.71,'00'],[1,'84']])
    hem.addColorStop(x,shadow+y);
  ctx.fillStyle=hem;ctx.fillRect(0,0,128,128);
  ctx.restore();
}

export function paintBraid(ctx,c,edge){
  const {width:w,height:h}=ctx.canvas;
  ctx.save();ctx.scale(w/256,h/128);
  ctx.fillStyle=c;ctx.fillRect(0,0,256,128);
  const gold=color(edge,'#ffe8a6',.49),shade=color(c,'#190d21',.49);
  for(let i=0;i<128;i++){
    const u=i/128;
    const tone=.17*Math.sin(u*48)+.09*Math.sin(u*116);
    ctx.fillStyle=tone>0?'#fff5ce':'#0f0617';
    ctx.globalAlpha=Math.abs(tone);ctx.fillRect(2*i,0,2,128);
  }
  ctx.globalAlpha=1;
  for(const y of [2,102]){
    ctx.fillStyle=shade;ctx.fillRect(0,y,256,24);
    ctx.fillStyle=gold;ctx.fillRect(0,y,256,3);ctx.fillRect(0,y+21,256,2);
    ctx.strokeStyle=edge;ctx.lineWidth=2;
    ctx.beginPath();
    for(let i=0;i<16;i++){
      const x=i*16,m=y+12;
      ctx.moveTo(x,m);ctx.lineTo(x+8,y+5);ctx.lineTo(x+16,m);ctx.lineTo(x+8,y+19);ctx.closePath();
      ctx.fillRect(x+6.5,m-2,3,4);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function paintMedal(ctx,gem,brass){
  const {width:w,height:h}=ctx.canvas;
  const gold=color(brass,'#ffecaf',.69),bronze=color(brass,'#240f19',.66);
  const disc=(r,fill)=>{
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  };
  ctx.save();ctx.translate(w*.5,h*.5);ctx.scale(w/128,h/128);
  const metal=ctx.createLinearGradient(-38,-51,44,55);
  for(const [d,c] of [[0,gold],[.29,brass],[.45,bronze],[.74,brass],[.89,gold],[1,bronze]])
    metal.addColorStop(d,c);
  ctx.fillStyle=bronze;ctx.fillRect(-64,-64,128,128);
  disc(62,metal);disc(56,bronze);disc(54,brass);disc(51,bronze);
  for(let i=0;i<16;i++){
    ctx.rotate(Math.PI/8);
    ctx.beginPath();ctx.moveTo(-7,27);ctx.lineTo(0,i%2?49:42);ctx.lineTo(7,28);
    ctx.closePath();ctx.fillStyle=i%2?gold:brass;ctx.fill();
    ctx.fillStyle=gold;ctx.fillRect(-1.5,53,3,4);
  }
  disc(33,metal);disc(28,gold);disc(24,bronze);
  const jewel=ctx.createRadialGradient(5,11,2,1,-1,23);
  jewel.addColorStop(0,color(gem,'#fffaae',.56));jewel.addColorStop(.51,gem);
  jewel.addColorStop(1,color(gem,'#100615',.84));disc(21,jewel);
  ctx.fillStyle='#fffbec';ctx.beginPath();ctx.ellipse(-8,-10,8,4,-.54,0,Math.PI*2);ctx.fill();
  ctx.restore();
}

export function paintSash(ctx,c,gold){
  const {width:w,height:h}=ctx.canvas;
  const dark=color(c,'#190e23',.63);
  const thread=color(gold,'#ffd9a1',.55);
  const warp=ctx.createLinearGradient(0,0,w,0);
  [dark,c,color(c,'#fcedbb',.23),c,dark,c,dark].forEach((col,i)=>warp.addColorStop(i/6,col));
  ctx.fillStyle=warp;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=gold;ctx.lineWidth=.016*w;
  for(const x of [.046,.087,.913,.954]){
    ctx.fillStyle=x<.1?thread:gold;ctx.fillRect(x*w,0,w*.016,h);
  }
  for(let i=0;i<6;i++){
    const y=(i+.45)*h/6;
    ctx.beginPath();ctx.moveTo(w*.5,y-h*.073);ctx.lineTo(w*.89,y);ctx.lineTo(w*.5,y+h*.073);
    ctx.lineTo(w*.12,y);ctx.closePath();ctx.stroke();
    ctx.fillStyle=thread;ctx.fillRect(w*.464,y-h*.011,w*.072,h*.022);
  }
  ctx.fillStyle=thread;ctx.fillRect(0,h*.943,w,h*.016);
  ctx.fillStyle=gold;ctx.fillRect(0,h*.97,w,h*.023);
}

// The same cartilage painting follows the ear span from its root (left)
// to its tip, even on a drooping ear. The inset carries a forked ridge.
export function paintEar(ctx,skin,inside){
  const blush=color(skin,'#ad3944',.32);
  const dark=color(blush,'#250d24',.57),light=color(skin,'#ffdea7',.36);
  ctx.save();
  ctx.scale(ctx.canvas.width/128,ctx.canvas.height/128);
  const roll=ctx.createLinearGradient(0,0,9,128);
  const stops=inside?[[0,blush],[.18,dark],[.44,color(blush,dark,.42)],[.8,blush],[1,skin]]:
    [[0,color(skin,blush,.5)],[.12,light],[.38,skin],[.72,blush],[1,color(skin,dark,.4)]];
  for(const [p,c] of stops)roll.addColorStop(p,c);
  ctx.fillStyle=roll;
  ctx.fillRect(0,0,128,128);
  const stroke=(d,c,w)=>{
    ctx.lineWidth=w;ctx.lineCap='round';ctx.strokeStyle=c;ctx.stroke(new Path2D(d));
  };
  if(inside){
    const cup=ctx.createRadialGradient(28,66,2,28,66,32);
    cup.addColorStop(0,dark);cup.addColorStop(1,dark+'00');
    ctx.fillStyle=cup;ctx.fillRect(0,0,128,128);
    stroke('M14 106 Q41 117 44 82 C48 50 61 49 116 38',dark+'b0',13);
    stroke('M17 99 Q36 109 40 77 C45 47 62 44 116 34',skin,10);
    stroke('M19 97 Q36 106 39 73 C44 44 58 45 97 36',light+'b5',3);
    stroke('M49 57 Q52 38 38 18',blush,9);
    stroke('M47 54 Q48 33 37 19',skin,4);
    stroke('M16 66 Q26 70 24 83',blush,10);
  }else{
    stroke('M10 19 Q42 -1 117 20',light+'bc',6);
    stroke('M9 112 Q47 98 105 111',dark+'60',4);
  }
  ctx.restore();
}

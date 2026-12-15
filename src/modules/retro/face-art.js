// The same head UVs place the brow, lids, nose and lips in both the
// photographic atlas and this procedural 512-unit drawing space.
import { hex, mix, rgb } from './world-colors.js';
import { stream } from './world-noise.js';

const names=['moustache','smile','freckles','beard','gentle','young'];
const color=(a,b,t)=>hex(mix(rgb(a),rgb(b),t));

function brush(ctx){
  function fill(d,ink){
    ctx.fillStyle=ink;
    ctx.fill(new Path2D(d));
  }
  function line(d,ink,size){
    ctx.lineJoin=ctx.lineCap='round';
    ctx.strokeStyle=ink;ctx.lineWidth=size;ctx.stroke(new Path2D(d));
  }
  function oval(x,y,rx,ry,ink){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);
    ctx.fillStyle=ink;ctx.fill();
  }
  return {fill,line,oval};
}

function eyes(ctx,p,side){
  const {cel,ink,brow,expression:m,eyes:i,marks,iris}=p;
  const {oval,fill,line}=brush(ctx);
  const height=[.83,.93,1,.78,1.02,1.04][i];
  const tilt=[-.055,.043,-.021,-.11,.06,-.045][i];
  const open=m==='surprised'?1.18:m==='tired'?.63:m==='angry'||m==='focused'?.83:1;
  ctx.save();
  ctx.translate(256+side*(i===0?122:116),144);
  ctx.scale(side,1);ctx.rotate(tilt);
  const rise={sad:17,surprised:-17,angry:9,focused:8,tired:7}[m]??0;
  const slope={angry:-26,focused:-18,tired:9,sad:23,grin:-4}[m]??0;
  const ridge=-65+rise;
  ctx.save();
  ctx.translate(0,ridge);
  ctx.rotate(slope*.008);
  const broad=i===0||i===3;
  fill('M-65 10 Q5 -33 81 -5 Q34 -13 -57 '+(broad?25:17)+' Z',brow);
  if(!cel)line('M-44 4 Q12 -13 56 -7',ink+'76',4);
  ctx.restore();
  ctx.scale(cel?1.06:.92,(cel?1:.72)*height*open);
  const lash=marks.has('liner')||i===2||i===4;
  const arch='M-68 1 Q-30 -53 62 -31 Q69 0 42 21 Q-1 48 -68 1Z';
  fill('M-78 3 Q-31 -78 78 -36 Q68 27 30 33 Q-27 53 -78 3Z',p.shadow+'70');
  ctx.save();
  const mask=new Path2D(arch);ctx.clip(mask);
  ctx.fillStyle='#ffefd7';ctx.fillRect(-87,-60,178,131);
  const r=(cel?36:31)*(m==='surprised'?.84:1);
  oval(-6,0,r+4,r*1.36,ink);
  const sheen=ctx.createLinearGradient(0,-29,0,32);
  sheen.addColorStop(0,color(iris,ink,.68));sheen.addColorStop(.58,iris);
  sheen.addColorStop(1,color(iris,'#ffe8b7',.56));
  oval(-6,-1,r-2,r*1.24,sheen);oval(-6,-5,r*.51,r*.83,ink);
  fill('M-74 4 Q-10 -31 74 -14 L76 -60 L-72 -60Z','#37273d4c');
  oval(-6-14*side,-14,8,9,'#fffdf3');
  if(cel)oval(-5+16*side,13,4,4,'#ffe8ce');
  ctx.restore();
  line('M-66 2 Q-32 -54 65 -31',ink,lash?11:8);
  line('M-45 16 Q4 49 43 20',ink+'bd',4);
  fill(lash?'M28 -31 L85 -48 L53 -11 Z':'M32 -31 L74 -38 L50 -15 Z',ink);
  if(lash)line('M57 -28 L79 -30',ink,5);
  if(!cel||marks.has('wrinkles'))line('M-50 -30 Q4 -61 59 -48',p.shadow,5);
  if(marks.has('wrinkles'))line('M-36 37 Q6 58 51 35',p.shadow,4);
  ctx.restore();
}

function mouth(ctx,p){
  const {fill,line,oval}=brush(ctx);
  const {expression:m,marks,shadow,ink,cel}=p;
  const lipstick=marks.has('lipstick');
  const lip=lipstick?'#a2324a':color(shadow,'#7c1828',.52);
  ctx.save();
  ctx.translate(256,380);
  ctx.scale([1.13,1.12,.93,1.14,.91,.98][p.mouth],1);
  if(m==='grin'){
    fill('M-96 -21 Q-5 0 96 -20 Q12 76 -60 24Z',ink);
    fill('M-84 -15 Q-9 4 81 -13 Q23 19 -52 8Z','#fff2da');
    fill('M-38 28 Q-1 10 38 22 Q13 42 -38 28Z','#d26761');
  }else if(m==='surprised'){
    oval(0,0,32,36,lip);oval(0,0,24,29,ink);oval(0,17,15,7,'#c0636c');
  }else{
    const curve={smile:27,tired:-4,sad:-26,focused:3,angry:-14}[m]??14;
    const edge=-.36*curve,center=.69*curve;
    const shape='M-74 '+edge+' Q0 '+center+' 74 '+edge;
    if(lipstick||!cel)fill(shape+' Q-6 '+(center+27)+' -74 '+edge+'Z',lip);
    line(shape,ink,cel?7:8);
    line('M-21 25 Q0 32 22 23',p.shine,5);
  }
  if(p.mouth===0){
    for(const s of [-1,1]){
      ctx.save();ctx.scale(s,1);
      fill('M0 -21 Q16 -67 93 -14 L115 7 Q73 -9 36 -7 Z',p.brow);
      ctx.restore();
    }
  }
  ctx.restore();
}

export function paintFaceArt(ctx,index,size,skin,a){
  const f=a.features??{},id=k=>names.includes(f[k])?names.indexOf(f[k]):index;
  const marks=new Set(f.marks);
  const cel=a.faceArt==='cel';
  const shadow=color(skin,'#4e1b35',cel?.27:.4);
  const shine=color(skin,'#fff5cd',.44);
  const ink=color('#180f23',skin,.12);
  const hair=a.hairColor??({grey:'#aaa4ac',auburn:'#9a4f36',blond:'#b6844d'})[a.hair]??'#392734';
  const brow=color(hair,ink,.38);
  const iris=f.iris??['#62472e','#4d788a','#418d73','#755448','#6f648d','#376084'][id('eyes')];
  const p={cel,ink,shadow,shine,brow,iris,expression:a.expression??(index===1?'smile':''),
    marks,eyes:id('eyes'),mouth:id('mouth')};
  const {oval,fill,line}=brush(ctx);
  ctx.save();ctx.scale(size/512,size/512);
  ctx.fillStyle=skin;ctx.fillRect(0,0,512,512);
  fill('M0 0 H512 V80 Q265 48 0 85Z',shadow);
  if(!cel){
    const glow=ctx.createRadialGradient(257,189,25,253,218,333);
    glow.addColorStop(0,shine+'49');glow.addColorStop(.75,skin+'00');glow.addColorStop(1,shadow+'88');
    ctx.fillStyle=glow;ctx.fillRect(0,0,512,512);
  }
  const rng=stream(a.seed??(117+index));
  for(const s of [-1,1]){
    ctx.save();ctx.translate(256,0);ctx.scale(s,1);
    fill('M256 106 L206 227 L232 341 L84 512 L256 512Z',shadow+'87');
    if(!cel||marks.has('blush')){
      const blush=ctx.createRadialGradient(150,240,8,150,240,91);
      blush.addColorStop(0,marks.has('blush')?'#eb59526a':'#d3624534');
      blush.addColorStop(1,'#da564500');oval(150,240,94,83,blush);
    }
    if(marks.has('freckles')||index===2)for(let i=0;i<14;i++)oval(79+rng()*117,224+rng()*49,2.4,2.6,shadow);
    if(marks.has('paint'))fill('M89 224 L211 199 L173 232 L118 244 L129 269Z',a.accent??'#306a89');
    ctx.restore();
    eyes(ctx,p,s);
  }
  if(index===3||marks.has('stubble')){
    fill('M0 293 Q50 367 102 353 Q256 305 401 353 Q461 367 512 293 V512 H0Z',
      index===3?brow+'95':shadow+'78');
    for(let i=0;i<100;i++){
      const x=rng()*500;
      oval(x,Math.abs(256-x)<102?431+rng()*77:356+rng()*154,1.6,3,brow+'84');
    }
  }
  const side=[1.11,1,.84,1.2,.92,.89][id('nose')];
  ctx.save();ctx.translate(256,0);ctx.scale(side,1);
  fill('M-4 197 L-37 270 L-6 304 L25 287 L-6 277Z',shadow);
  line('M-10 294 L5 301 L25 287',color(ink,skin,.51),cel?4:6);
  line('M-4 264 L5 256',shine,7);
  ctx.restore();
  mouth(ctx,p);
  if(marks.has('scar')){
    line('M82 34 L94 88 M112 199 L124 266',shadow,8);
    line('M86 34 L98 88 M116 199 L128 266',shine,3);
  }
  if(marks.has('mole'))oval(353,329,6,6,ink);
  ctx.restore();
}

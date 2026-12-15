// Facial landmarks use the unflipped atlas UVs. Composite before palette
// reduction so the same identity can be reused for a 64 or 128 pixel head.
import { faceSkinColors } from './body-fit.js';

const names=['moustache','smile','freckles','beard','gentle','young'];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const tones=faceSkinColors.map(rgb);
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const ellipse=(dx,dy,w,h)=>smooth((1-Math.hypot(dx/w,dy/h))/.36);
const mix=(a,b,f)=>a+(b-a)*f;

// Shift the sample coordinates at the landmarks, before the final 64/128
// pixel reduction. The eyebrow, lid folds and smile keep the atlas grain.
const eyeHeights=[147,143,151,134,144,135];
function expressionY(x,y,h,mood){
  const u=Math.abs(x-256),brow=ellipse(u-118,y-86,124,66);
  const tilt=(u-120)/85;
  const browShift={smile:-2,focused:6-tilt*10,tired:8+tilt*14,sad:tilt*25,angry:9-tilt*24,grin:-5,surprised:-25}[mood];
  const lid=ellipse(u-120,y-h,90,54);
  const closed={smile:.13,focused:.28,tired:.67,sad:.09,angry:.35,grin:.23,surprised:-.22}[mood];
  const mouth=ellipse(u,y-382,213,94);
  const corner=Math.min(1.25,u/99)**1.6;
  const lipShift={smile:-corner*13,focused:corner*4,tired:corner*20+(x-256)*.055,sad:corner*32,angry:corner*13,grin:-corner*9,surprised:7}[mood];
  return y-brow*browShift+lid*((y-h)*closed-(mood==='tired'?9:0))-lipShift*mouth;
}

const luminance=([r,g,b])=>.29*r+.57*g+.14*b;
const referenceLight=tones.map(luminance);

// Sample all donors at matching UVs. Preserve highlights and dark accents
// (hair, eyelashes and pupils) when bringing the different patches into
// the same color space. The caller supplies RGBA cells at the target size.
export function blendFace(cells,index,size,target,features={},expression,custom=false){
  const out=new Uint8ClampedArray(size*size*4);
  const selected=['eyes','nose','mouth'].map(k=>names.indexOf(features[k]));
  const base=target&&(custom||target!=='#ffffff')?rgb(target):tones[index];
  const h=eyeHeights[selected[0]===-1?index:selected[0]];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size-.5,v=(y+.5)/size,offset=4*(y*size+x);
    const sy=expression?clamp(expressionY((u+.5)*512,v*512,h,expression)/512)*size-.5:y;
    const fy=Math.max(0,Math.min(size-1,sy));
    const a=4*(Math.floor(fy)*size+x),b=4*(Math.ceil(fy)*size+x);
    const weights=[
      ellipse(Math.abs(u)-.237,v-.235,.31,.217),
      ellipse(u,v-.46,.205,.226),
      // A grin borrows lips and teeth. Preserve the upper-lip hair and
      // cheek stubble from a moustached or bearded identity around it.
      (index===0||index===3)&&selected[2]!==0&&selected[2]!==3?
        ellipse(u,v-.755,.282,.113)*smooth((v-.666)/.033):
        ellipse(u,v-.752,.505,.262),
    ];
    for(let k=0;k<4;k++){
      const donor=k===0?index:selected[k-1],weight=k===0?1:weights[k-1];
      if(donor<0||!weight)continue;
      const bytes=cells.get(donor);
      const sample=j=>mix(bytes[a+j],bytes[b+j],fy%1);
      const r=sample(0),g=sample(1),blue=sample(2);
      const strength=custom?smooth((r-14)/41)*smooth((r-blue)/23):
        smooth((r-12)/46)*smooth((r-blue)/33)*(1-smooth((g-176)/72));
      const light=(.29*r+.57*g+.14*blue)/referenceLight[donor];
      for(let j=0;j<3;j++){
        const color=sample(j);
        const shifted=custom?base[j]*light+Math.max(0,light-1.14)*42:color*base[j]/tones[donor][j];
        out[offset+j]=mix(out[offset+j],mix(color,shifted,strength),weight);
      }
    }
    out[offset+3]=255;
  }
  return out;
}

function details(ctx,index,features,seed,expression) {
  let n=(seed??0)+135;
  const rand=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  const marks=new Set(features.marks);
  ctx.save();
  ctx.scale(ctx.canvas.width/512,ctx.canvas.height/512);
  const path=(p,c,w)=>{
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(new Path2D(p));
  };
  const oval=(x,y,w,h,c)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,2*Math.PI);ctx.fill();
  };
  const eyes=names.indexOf(features.eyes);
  const h=eyeHeights[eyes>=0?eyes:index]+(expression==='tired'?5:0);
  for(const s of [-1,1]){
    const x=256+s*121;
    if(features.iris){
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x,h,19,expression==='tired'?8:14,0,0,2*Math.PI);ctx.clip();
      ctx.globalAlpha=.54;
      oval(x,h,19,18,features.iris);
      ctx.globalAlpha=.94;
      oval(x,h,10,12,'#231721');
      oval(x-5,h-6,5,3,'#fffae7');
      ctx.restore();
    }
    if(expression==='tired'){
      ctx.save();
      ctx.translate(x,h);ctx.scale(s,1);
      const shadow=ctx.createRadialGradient(1,19,3,1,16,74);
      shadow.addColorStop(0,'#2c173979');shadow.addColorStop(1,'#29133f00');
      oval(0,24,84,38,shadow);
      ctx.save();
      const lid=new Path2D('M-49 5 Q-11 -11 49 5 Q10 26 -49 5Z');
      ctx.clip(lid);
      ctx.fillStyle='#ffedcd72';ctx.fill(lid);
      oval(-3,0,20,20,features.iris??'#604425');
      oval(-3,0,12,14,'#170f16');
      oval(-3-s*6,1,5,4,'#fff9e6');
      ctx.restore();
      path('M-54 8 Q-15 -13 55 5','#211423c2',6);
      path('M-43 23 Q2 49 55 19','#2b1d3587',6);
      path('M-35 33 Q-3 53 38 36','#ffe4ba54',4);
      ctx.restore();
    }
    if(marks.has('liner')){
      path('M'+(x-s*50)+' '+(h+3)+' q'+(s*40)+' -37 '+(s*96)+' -5 l'+(s*24)+' -9','#200e1bcc',9);
    }
    if(marks.has('blush')){
      const f=ctx.createRadialGradient(x,235,0,x,235,94);
      f.addColorStop(0,'#e638416e');f.addColorStop(1,'#da364400');
      oval(x,235,96,98,f);
    }
    if(marks.has('paint')){
      for(let j=0;j<2;j++)path('M'+(x-s*43)+' '+(231+j*19)+' l'+(s*109)+' -36',j?'#19374ac7':'#ead69edf',12);
    }
    if(marks.has('wrinkles')){
      for(let i=0;i<3;i++)path('M'+(x+47*s)+' '+(h+19)+' Q'+(x+64*s)+' '+(h+15+i*8)+' '+(x+s*95)+' '+(h+9+16*i),'#663e307f',3);
      path('M'+(256+82*s)+' 279 q'+(63*s)+' 50 '+(56*s)+' 117','#55311e57',6);
    }
  }
  if(expression==='surprised'){
    oval(256,391,47,24,'#421e25');
    oval(256,386,37,14,'#1c1015');
    oval(256,401,21,6,'#ad6167');
  }
  if(marks.has('freckles'))for(let i=0;i<145;i++){
    const x=rand()*388-194;
    oval(x+256,200+rand()*74+(92-Math.abs(x))*.09,1+rand()*2.2,1.9+rand()*1.7,'#723b2680');
  }
  if(marks.has('stubble'))for(let i=0;i<1850;i++){
    const x=rand()*480-240,y=330+rand()*185-Math.abs(x)*.25;
    if(Math.hypot(x/130,(y-371)/65)>1)oval(256+x,y,1.2,2.4,'#35202569');
  }
  if(marks.has('mole'))oval(362,323,6,6,'#48271fd6');
  if(marks.has('scar')){
    path('M103 54 Q124 73 107 120 M112 167 Q99 204 130 266','#702e2ab8',7);
    path('M108 54 Q129 73 112 120 M117 169 Q104 204 135 266','#ffceb091',4);
  }
  if(marks.has('lipstick')){
    ctx.globalCompositeOperation='multiply';
    ctx.fillStyle='#be3141b0';
    ctx.fill(new Path2D('M151 376 Q220 354 256 366 Q297 354 361 376 Q250 398 151 376 M177 393 Q248 443 335 393 Q256 408 177 393'));
  }
  ctx.restore();
}

export function paintFace(ctx,sheet,index,size,target,actor){
  const features={...actor.features};
  if(!features.mouth && actor.expression){
    if(actor.expression==='grin')features.mouth='smile';
    else if(index===1)features.mouth='young';
  }
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const tmp=canvas.getContext('2d',{willReadFrequently:true});
  tmp.imageSmoothingQuality='high';
  const cells=new Map();
  for(const id of [index,...['eyes','nose','mouth'].map(name=>names.indexOf(features[name]))]){
    if(id===-1||cells.has(id))continue;
    const c=sheet.width/3;
    tmp.drawImage(sheet,(id%3)*c+4,Math.floor(id/3)*c+4,c-8,c-8,0,0,size,size);
    cells.set(id,tmp.getImageData(0,0,size,size).data);
  }
  const bytes=blendFace(cells,index,size,target,features,actor.expression,Boolean(actor.skinColor));
  tmp.putImageData(new ImageData(bytes,size,size),0,0);
  details(tmp,index,features,actor.seed,actor.expression);
  ctx.drawImage(canvas,0,0);
}

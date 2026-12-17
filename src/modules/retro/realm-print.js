import { rgb, mix, hex } from './world-colors.js';
import { noiseField, stream, clamp, ramp } from './world-noise.js';
import { realmOf, realms } from './realms.js';
import { realmSurfaces } from './realm-fields.js';

const frac=x=>x-Math.floor(x);
const tone=(a,b,t)=>hex(mix(rgb(a),rgb(b),t));
const tau=2*Math.PI;
const extra=['folio','setts','rose-glass','arch-glass','ribs','recess','grimoire','heraldry','slates','boards','iron-door','stock-books','stock-vials','stock-candles','period-wall'];
const table=new Set([...realmSurfaces,...extra]);

// Continuous mortar and four octaves of periodic wear at cartridge scale.
// Coordinates refer to the unflipped texture. v=1 is the top in the editor.
function surface(ctx,style,color,world,seed,{turn,trim}){
  const {width:w,height:h}=ctx.canvas;
  const tile=style==='setts',slate=style==='slates',wall=style==='ashlar'||style==='period-wall';
  const base=rgb(color),realm=realmOf(world)??realms.gothic;
  const shade=rgb(realm.deep),moss=rgb(realm.plant),gold=rgb(realm.metal);
  const gleam=mix(base,[255,246,217],.7);
  const g=stream(seed^1427),noise=noiseField(seed^87),image=ctx.createImageData(w,h);
  const cols=tile?8:slate?9:style==='ribs'?8:4*(turn?.x??1),rows=tile?10:slate?9:style==='ribs'?1:6*(turn?.y??1);
  const stones=Array.from({length:cols*rows},()=>[g(),g(),g()]);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x+.5)/w,v=(y+.5)/h,k=4*(y*w+x);
    const fleck=g()-.5,n=noise(u*9,v*7,9,7),chips=noise(u*29,v*33,29,33);
    const wet=noise(u*5,v*5,5,5);
    let value=.94+fleck*.12+(n-.5)*.24+(chips-.5)*.15,lit=0,stain=0,dirt=0,bronze=0;
    if(tile||wall||slate||style==='ribs'){
      const rough=style==='ribs'?0:(chips-.5)*.07;
      const row=(v*rows+rough+rows)%rows;
      const col=(u*cols+(Math.floor(row)%2?.5:0)+rough*.74+cols)%cols;
      const a=frac(col),b=frac(row);
      const [lift,slip,wash]=stones[Math.floor(row)*cols+Math.floor(col)];
      const ox=Math.min(a,1-a),oy=Math.min(b,1-b);
      const radius=.07+slip*.07;
      const corner=Math.max(0,radius-ox)*Math.max(0,radius-oy);
      const side=ox+rough*.25,edge=slate?oy-.12*Math.abs(a-.5):oy;
      const joint=Math.min(side*1.5,edge)-corner*6;
      const bevel=.075+lift*.044;
      value+=lift*.28-.16+(wash-.5)*.12+(b-.5)*.07;
      if(joint<.04){
        value*=.48;dirt=.48;
      }else if(joint<bevel){
        if(b>.5&&edge<side*1.5||a<.5&&side*1.5<edge)lit=.22+slip*.15;
        else value*=.69;
      }
      if(slate) value*=.68+.46*Math.sqrt(1-b);
      else if(style!=='ribs'){
        const fracture=Math.abs(a-.21-wash*.43-b*(slip-.38)*.36-.18*(chips-.5));
        if(lift<.25&&fracture<.016&&b<slip*.83)value*=.56;
        stain=clamp((wet*.6+n*.34+chips*.18-.6)*2.7)*(1-ramp(.025,.31,joint));
        if(tile && world?.weather==='rain')lit+=.16*ramp(.36,.86,n)*ramp(.3,.72,wet);
      }
    }else if(style==='bark'||style==='boards'||style==='iron-door'){
      const planks=style!=='bark',t=u*(planks?7:14)*(turn?.x??1);
      const a=frac(t+(planks?0:.39*n));
      const line=planks?Math.min(a,1-a):noise(u*24+n*2,v*3,24,3);
      value+=.13*Math.sin((a*6+chips*1.2+n)*tau);
      value*=.84+.27*noise(u*31,v*2,31,2);
      if(line<(planks?.055:.29))value*=.48;
      if(a>.89&&a<.95)lit=.22;
    }else if(style==='patina'){
      value+=.15*Math.sin(tau*(3*u+.1*n))+.18*(wet-.45);
      stain=.85*ramp(.42,.87,.39*chips+.61*n);
      lit=ramp(.72,.93,Math.cos(tau*(u*2-.5*wet)))*.21;
      if(fleck>.386&&chips>.5)lit+=.19;
    }else if(style==='damask'||style==='heraldry'){
      const a=frac(u*6)-.5,b=frac(v*8)-.5;
      const diamond=Math.abs(a)+Math.abs(b);
      value+=(x%2===y%2?.037:-.037)+.07*Math.sin(u*tau*5);
      if(diamond<.11||Math.abs(diamond-.46)<.056)bronze=style==='heraldry'?.21:.28;
      if(Math.min(u,1-u,v,1-v)<.043)bronze=(x+y)%3?.86:.61;
    }
    for(let i=0;i<3;i++){
      const ink=base[i]*(1-bronze)+gold[i]*bronze;
      const green=style==='patina'?[54,119,107][i]:moss[i];
      let ch=ink*value*(1-stain)+green*stain*.84;
      ch+=dirt*(shade[i]*.55-ch);
      image.data[k+i]=ch+(gleam[i]-ch)*lit;
    }
    image.data[k+3]=255;
  }
  if(turn){
    const highlight=trim?rgb(trim):mix(base,gold,style==='patina'?.74:.2);
    for(const v of turn.rings){
      const row=Math.round(v*(h-1));
      for(let y=Math.max(0,row-1);y<=Math.min(h-1,row+1);y++){
        const key=y===row+1?highlight:shade,k=y===row?.57:y>row?.66:.18;
        for(let x=0;x<w;x++){
          const index=(y*w+x)*4;
          for(let c=0;c<3;c++)image.data[index+c]+=(key[c]-image.data[index+c])*k;
        }
      }
    }
  }
  ctx.putImageData(image,0,0);
}

function mosaic(ctx,style,c,t,rand){
  const lead='#241f34',paper=t.lightColor, jewel=t.jewel;
  const colors=[tone(c,'#fef5c9',.29),c,t.glass,jewel,paper,tone(c,t.deep,.57),tone(c,t.fabric,.5)];
  ctx.fillStyle=lead;ctx.fillRect(0,0,128,128);
  const rose=(x,y,r)=>{
    ctx.save();ctx.translate(x,y);ctx.scale(r,r);
    const circle=(radius,ink,width)=>{
      ctx.beginPath();ctx.arc(0,0,radius,0,tau);ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();
    };
    for(let z=0;z<3;z++){
      const n=[20,12,8][z],inner=[.71,.31,0][z],outer=[.982,.78,.34][z];
      for(let j=0;j<n;j++){
        ctx.save();ctx.rotate((j/n+.075*z)*tau);
        const width=outer*Math.sin(Math.PI/n);
        ctx.beginPath();ctx.moveTo(0,-inner);
        ctx.bezierCurveTo(width*1.28,-inner-(outer-inner)*.32,width*.72,-outer+.012,0,-outer);
        ctx.bezierCurveTo(-width*.72,-outer+.012,-width*1.28,-inner-(outer-inner)*.32,0,-inner);
        ctx.fillStyle=colors[(j%2?z:3+z)];ctx.fill();
        ctx.strokeStyle=lead;ctx.lineWidth=.024;ctx.stroke();
        ctx.fillStyle=paper;ctx.beginPath();ctx.arc(0,-(.7*outer+.3*inner),width*.14,0,tau);ctx.fill();
        ctx.restore();
      }
    }
    for(const rad of [1,.75,.32,.115]){
      circle(rad,lead,.054);circle(rad,paper,.018);
    }
    ctx.beginPath();ctx.arc(0,0,.097,0,tau);ctx.fillStyle=paper;ctx.fill();
    ctx.restore();
  };
  if(style==='rose-glass')rose(64,64,62);
  else{
    for(let j=-1;j<17;j++)for(let i=-1;i<10;i++){
      const x=16*i+(j%2?8:0),y=9*j;
      ctx.fillStyle=colors[Math.floor(rand()*7)];
      ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(x,y-8);ctx.lineTo(x+7,y);ctx.lineTo(x,y+8);ctx.fill();
    }
    ctx.fillStyle='#23153846';ctx.fillRect(0,0,128,128);
    for(const x of [30,64,98]){
      ctx.lineWidth=5;ctx.strokeStyle=lead;
      ctx.beginPath();ctx.moveTo(x-16,127);ctx.lineTo(x-16,68);
      ctx.quadraticCurveTo(x-15,57,x,49);ctx.quadraticCurveTo(x+15,57,x+16,68);ctx.lineTo(x+16,127);ctx.stroke();
      ctx.strokeStyle=paper;ctx.lineWidth=1;ctx.stroke();
      rose(x,78,13);
    }
    rose(64,33,27);
    for(const y of [114,122]){ctx.fillStyle=lead;ctx.fillRect(0,y,128,4);ctx.fillStyle=paper;ctx.fillRect(0,y,128,1);}
  }
  // Amber hairlines and tiny bubbles, deliberately drawn on the pane.
  for(let i=0;i<650;i++){
    ctx.fillStyle=rand()<.5?'#170f3238':'#fff3ad44';
    ctx.fillRect(rand()*128,rand()*128,1+rand()*2,1);
  }
}

function emblem(ctx,style,c,t,rand){
  const ink=t.lightColor,metal=t.metal;
  const mid=tone(ink,metal,.62);
  ctx.strokeStyle=mid;ctx.lineWidth=2;
  for(const s of [-1,1]){
    ctx.save();ctx.translate(s<0?128:0,0);ctx.scale(s,1);
    ctx.strokeRect(7,8,2,112);
    for(let i=0;i<5;i++){
      const x=17,y=19+i*21;
      ctx.beginPath();ctx.moveTo(x,y-7);ctx.lineTo(x+4,y);ctx.lineTo(x,y+7);
      ctx.lineTo(x-3,y);ctx.closePath();ctx.stroke();
      if(rand()<.5){ctx.moveTo(x+4,y-4);ctx.lineTo(x-4,y+4);ctx.stroke();}
    }
    ctx.restore();
  }
  ctx.translate(64,62);
  ctx.fillStyle=style==='grimoire'?t.deep:tone(c,t.deep,.49);ctx.beginPath();
  ctx.moveTo(0,-46);ctx.lineTo(32,-12);ctx.lineTo(32,9);
  ctx.lineTo(0,46);ctx.lineTo(-32,9);ctx.lineTo(-32,-12);
  ctx.closePath();ctx.fill();ctx.stroke();
  const rays=rand()<.52?8:6;
  ctx.lineWidth=1.6;
  for(let i=0;i<rays;i++){
    ctx.rotate(tau/rays);
    ctx.beginPath();ctx.moveTo(0,-27);ctx.lineTo(-6,-11);ctx.lineTo(0,-6);ctx.lineTo(6,-11);ctx.closePath();
    ctx.fillStyle=i%2===0?metal:ink;ctx.fill();ctx.strokeStyle=t.deep;ctx.stroke();
  }
  ctx.fillStyle=t.jewel;ctx.strokeStyle=mid;ctx.beginPath();ctx.arc(0,0,6,0,tau);ctx.fill();ctx.stroke();
}

function folio(ctx,t,random){
  ctx.fillStyle='#efe1bc';ctx.fillRect(0,0,128,128);
  ctx.strokeStyle=t.wood;ctx.lineWidth=1.5;ctx.strokeRect(6,5,116,118);
  ctx.fillStyle=t.fabric;ctx.fillRect(14,12,23,26);
  ctx.fillStyle='#eed395';ctx.beginPath();ctx.arc(25,23,6,0,Math.PI*2);ctx.fill();
  for(let i=0;i<15;i++){
    let left=i<4?43:13;
    const stop=i%5===4?83:116;
    ctx.fillStyle=i%5===0?t.fabric:t.deep;
    while(left<stop-7){
      const size=5+random()*14;
      ctx.fillRect(left,14+i*7,Math.min(size,stop-left),2+random());
      left+=size+2+random()*4;
    }
  }
}

function stock(ctx,style,t,rand){
  const book=style==='stock-books',wax=style==='stock-candles';
  const colors=[t.fabric,t.jewel,t.glass,t.lightColor,t.roof,t.metal];
  ctx.fillStyle=tone(t.wood,'#130e20',.73);ctx.fillRect(0,0,128,128);
  const n=book?18:9,width=128/n;
  for(let j=0;j<3;j++){
    const y=42+42*j;
    for(let a=0;a<n;a++){
      if(rand()<.11)continue;
      const x=a*width+1,h=17+15*rand();
      const c=colors[Math.floor(rand()*colors.length)];
      const l=width-2;
      if(book){
        ctx.fillStyle=tone(c,t.deep,.41);
        ctx.fillRect(x,y-h,l,h);
        ctx.fillStyle='#ffe2a37d';ctx.fillRect(x,y-h,1,h);ctx.fillRect(x,y-5,l,1.3);
        ctx.fillStyle=t.metal;ctx.fillRect(x,y-h+5,l,1.9);ctx.fillRect(x,y-h+9,l,1);
        ctx.fillStyle='#2e1629cc';ctx.fillRect(x,y-h+11,l,3);
      }else if(wax){
        ctx.fillStyle='#f0bd83';ctx.fillRect(x+3,y-h*.72,l*.54,h*.72);
        ctx.fillStyle='#fff9bb';ctx.fillRect(x+5,y-h*.72-6,2,6);
      }else{
        const s=y-.8*h;
        ctx.fillStyle=tone(c,t.deep,.35);ctx.fillRect(x+.31*l,s,l*.38,h*.74);
        ctx.fillStyle=t.metal;ctx.fillRect(x+.17*l,s,l*.65,2.4);
        ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x+l*.5,y-h*.24,l*.49,h*.24,0,0,tau);ctx.fill();
        ctx.fillStyle='#ffecb6af';ctx.fillRect(x+2,y-h*.39,1.6,h*.17);
        ctx.fillStyle='#36152d70';ctx.fillRect(x,y-h*.2,l,h*.21);
      }
    }
    ctx.fillStyle=t.wood;ctx.fillRect(0,y-1,128,4);
    ctx.fillStyle=t.metal;ctx.fillRect(0,y-1,128,1);
  }
}

function facade(ctx,c,t,seed,options){
  const {columns=2,floors=2,trim=t.metal}=options.facade??{};
  const r=stream(seed^761),sx=128/columns,sy=128/floors;
  for(let j=0;j<floors;j++){
    ctx.fillStyle='#140d2466';ctx.fillRect(0,sy*j,128,sy*.051);
    ctx.fillStyle=trim;ctx.fillRect(0,sy*j,128,sy*.014);
    for(let i=0;i<columns;i++){
      const x=(i+.5)*sx,y=(j+.75)*sy;
      const w=sx*.235,h=sy*.54;
      const lit=r()<.46;
      ctx.fillStyle=lit?tone(t.lightColor,c,.14):tone(t.deep,c,.18);
      ctx.strokeStyle=t.deep;ctx.lineWidth=Math.max(.6,w*.2);
      ctx.beginPath();ctx.moveTo(x-w,y);ctx.lineTo(x-w,y-h*.63);
      ctx.quadraticCurveTo(x-w,y-h*.85,x,y-h);
      ctx.quadraticCurveTo(x+w,y-h*.85,x+w,y-h*.63);
      ctx.lineTo(x+w,y);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle=t.deep;ctx.fillRect(x-w*.07,y-h,w*.14,h);ctx.fillRect(x-w,y-h*.39,2*w,h*.055);
      ctx.fillRect(x-w*1.35,y,w*2.7,h*.086);
      ctx.fillStyle=tone(c,trim,.26);ctx.fillRect(x-w*1.35,y,w*2.7,h*.039);
    }
  }
}

export function inscription(ctx,{inscription:text,ink,trim},world){
  const t=realmOf(world)??realms.gothic;
  const {width:w,height:h}=ctx.canvas;
  const light=ink??tone(t.lightColor,'#fff0c1',.76);
  ctx.save();
  ctx.translate(w*.5,h*.5);
  ctx.fillStyle=tone(t.deep,'#191523',.37)+'b4';
  ctx.fillRect(-w*.397,-h*.354,w*.794,h*.708);
  ctx.strokeStyle=trim??t.metal;ctx.lineWidth=1.5;
  ctx.strokeRect(-w*.391,-h*.33,w*.782,h*.66);
  ctx.fillStyle=light;
  ctx.font='bold '+Math.floor(h*.55)+'px Georgia, serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.strokeStyle='#120b1d';ctx.lineWidth=3;
  ctx.strokeText(text,0,h*.018,w*.713);
  ctx.fillText(text,0,h*.018,w*.713);
  ctx.restore();
}

function paintFlower(ctx,color,leaf){
  const {width:w,height:h}=ctx.canvas;
  ctx.fillStyle=color;
  ctx.fillRect(0,0,w,h);
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'#2c0f35bc');g.addColorStop(.4,'#4e224328');
  g.addColorStop(.76,leaf?'#ebffc32c':'#ffd9b453');g.addColorStop(1,'#ffdea9a8');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(let i=0;i<18;i++){
    const u=i/18;
    ctx.beginPath();
    ctx.moveTo(u*w*.65,h*.027);
    ctx.quadraticCurveTo(u*w,h*.41,w*(u+.062),h*.95);
    ctx.lineWidth=w*(i%3?.006:.014);
    ctx.strokeStyle=i%3?'#1e163625':'#ffedab54';ctx.stroke();
  }
}

export function paintRealmSurface(ctx,kind,color,world,options={},seed=37){
  if(kind==='petal'||kind==='leaf-veins'){
    paintFlower(ctx,color,kind==='leaf-veins');
    return true;
  }
  const t=realmOf(world);
  const aliases={stone:'ashlar',paving:'setts',facade:'period-wall',shingles:'slates',timber:'boards'};
  const style=t&&Object.hasOwn(aliases,kind)?aliases[kind]:kind;
  if(!table.has(style))return false;
  const theme=t??realms.gothic;
  const {width:w,height:h}=ctx.canvas;
  const rand=stream(seed^0xaebe);
  const glass=style==='stained'||style==='rose-glass'||style==='arch-glass';
  const goods=style.startsWith('stock-');
  if(!glass&&!goods&&style!=='folio')surface(ctx,style,color,world,seed,options);
  if(glass||goods||['folio','grimoire','heraldry','runes','period-wall'].includes(style)){
    ctx.save();ctx.scale(w/128,h/128);
    if(glass)mosaic(ctx,style,color,theme,rand);
    else if(style==='folio')folio(ctx,theme,rand);
    else if(goods)stock(ctx,style,theme,rand);
    else if(style==='period-wall')facade(ctx,color,theme,seed,options);
    else emblem(ctx,style,color,theme,rand);
    ctx.restore();
  }
  return true;
}

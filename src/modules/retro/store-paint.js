import { rgb, mix, hex } from './world-colors.js';

// Small tiled paintings, shared by every shop of a given finish. The map
// travels with the mesh through editing and export. No per-frame shader.
export function storePaint(ctx,style,color,trim) {
  const {width:w,height:h}=ctx.canvas;
  const shade=(ink,t,amount)=>hex(mix(rgb(ink),rgb(t),amount));
  const dark='#1d1927', light='#ffe2a2';
  const noon=trim??'#eacd91';
  ctx.save();
  ctx.scale(w/64,h/64);
  const rect=(x,y,b,d,c,a=1)=>{
    ctx.globalAlpha=a;ctx.fillStyle=c;ctx.fillRect(x,y,b,d);
  };
  if(style==='canopy'){
    rect(0,0,64,64,color);
    for(let i=0;i<8;i++){
      const x=i*8,c=i%2?color:noon;
      rect(x,0,8,64,c);
      rect(x,0,1,64,dark,.24);
      rect(x+1,0,1,64,light,.18);
      rect(x+5,0,3,64,dark,.072);
      for(let j=0;j<20;j++)rect(x+(i*3+j*5)%8,(i*15+j*21)%64,1,2,j%2?dark:'#fffcdd',.09);
    }
    for(const y of [2,3,56,60])rect(0,y,64,1,y%2?'#ffffdd':dark,.27);
    for(let y=0;y<11;y++)rect(0,y,64,1,dark,.025*(11-y));
  } else if(style==='shop-glass'){
    // Deep shelf silhouettes, two ranks of small packages, reflected light
    // and a wooden sash. Keep signs and their lettering on a separate map.
    rect(0,0,64,64,'#201929');
    for(let i=0;i<2;i++){
      const x=2+i*31;
      rect(x,2,29,60,'#332233');
      for(let y=4;y<59;y++){
        const s=Math.abs(13-y);
        const t=Math.max(.08,.98-Math.pow(s/46,.67));
        rect(x+1,y,27,1,shade('#342439',color,t));
      }
      rect(x+2,5,25,2,'#faecb6',.81);
      for(const y of [37,53]){
        for(let j=0;j<5;j++){
          const X=x+2+j*5,dy=4+(j*13+y+3*i)%9;
          const c=['#643533','#8e5544','#423139','#533630','#31515b'][(i+j+y)%5];
          rect(X,y-dy,4,dy,c,.94);
          rect(X+1,y-dy-2,2,2,c);
          rect(X,y-4,4,2,noon,.65);
          rect(X,y-dy+1,1,2,'#fce5a2',.46);
        }
        rect(x+1,y,27,2,'#281d27');
        rect(x+1,y,27,1,noon,.49);
      }
      for(let y=6;y<52;y++){
        const left=x+2+Math.floor((52-y)/2.3);
        rect(left,y,4,1,'#fbedd5',.087);
        rect(left+4,y,1,1,'#fff9cd',.16);
      }
      for(const y of [21,57]) {
        rect(x,y,29,2,'#3b2530');rect(x,y+2,29,1,noon,.37);
      }
      rect(x+1,2,1,58,noon,.52);
    }
  } else if(style==='shop-panel'){
    rect(0,0,64,64,color);
    for(let i=0;i<8;i++){
      const x=i*8;
      rect(x,0,8,64,dark,(i*7%5)*.043);
      rect(x,0,1,64,dark,.43);
      rect(x+1,0,1,64,light,.1);
      for(let j=0;j<10;j++)rect(x+1+(j*9+i)%7,(j*17+i*3)%59,1,(j*3+i)%10+1,j%2?light:dark,.088);
    }
    for(let i=0;i<10;i++){
      rect(0,i,64,1,dark,(10-i)*.036);
      rect(0,63-i,64,1,dark,(10-i)*.049);
    }
    for(const y of [1,59]) {
      rect(0,y,64,4,dark,.65);
      rect(0,y+1,64,1,noon,.47);
      for(let x=3;x<64;x+=8)rect(x,y+2,1,1,light,.4);
    }
  }
  ctx.restore();
}

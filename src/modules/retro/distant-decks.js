import { mix } from './world-colors.js';
import { stream, ramp } from './world-noise.js';
import { panoramaBrush } from './distant-hills.js';

// A skyline built in depth. Every level has its own vanishing line. The
// transit decks pass behind the next row of towers, including at the seam.
export function paintDecks(data,w,h,world,colors){
  const {line,dot,u,veil}=panoramaBrush(data,w,h);
  const {horizon,far,edge,sky,dark,sunset}=colors;
  const lamp=mix(edge,[255,212,137],.62);
  const cyan=mix([64,252,238],edge,.35);
  const red=mix([255,51,48],lamp,.17);
  const steel=mix(far,[32,46,71],.45);
  const smog=mix(sky,horizon,dark?.38:.66);
  for(let layer=0;layer<3;layer++){
    const random=stream(world.seed^(1939+997*layer));
    const distance=[.39,.68,.91][layer];
    const shadow=mix(smog,steel,distance);
    const rim=mix(shadow,edge,dark?.33:.37);
    const roof=mix(shadow,rim,.72);
    const shade=mix(shadow,[4,6,26],.23*distance);
    const count=[83,38,19][layer];
    const step=Math.max(1,Math.floor((1.5+layer)*u));
    const alert=layer===1?cyan:lamp;
    const base=h*(.475+.016*layer);
    for(let i=0;i<count;i++){
      const x=w/count*(i+.22+random()*.65);
      const q=(x/w-.5)*Math.PI*2;
      const span=.5+.5*Math.cos(q*4.0+layer);
      const r=(.24+random()*.25)*w/count;
      const tall=(layer===1&&random()<.58)||(layer===2&&random()>.66);
      const reach=tall?.13:.056;
      const aperture=world.sun==='hidden'?0:.54*ramp(.907,1,Math.cos(world.bearing-q));
      const height=h*(reach*(.52+random()*.43+span*.43))*(1-aperture)*(world.weather==='aurora'?.74:1);
      const top=base-height;
      const band=3+Math.floor(random()*4);
      const floors=layer===0||random()>.32;
      const tube=layer>0&&random()>.34;
      const sun=world.sun==='hidden'?.82:Math.sin(world.bearing-q);
      const glow=mix(alert,smog,layer===0?.37:0);
      for(let dx=Math.ceil(-r);dx<=r;dx++){
        const side=dx/r;
        const lit=side*sun;
        const k=lit<-.22?.61:lit<.23?.83:1;
        const face=lit>.34?rim:lit>.02?roof:shadow;
        const cap=tube?Math.sqrt(Math.max(0,1-side*side)):.65;
        const y=top-cap*(tall?.28:.12)*r;
        const offset=Math.floor(dx+r);
        const seam=offset%(step*4)<step;
        line(x+dx,y,base+h*.045,face,seam?k*.77:k);
        line(x+dx,y,y+step,rim,1.14);
        if(tall&&seam)line(x+dx,y+step,y+step*band*1.46,shade,.84);
        for(let j=0;j<height;j+=step*band){
          const yy=y+j+step*2.7;
          line(x+dx,yy-step,yy,shade,1,.85);
          const neon=tube&&j===0;
          const on=neon||(dark||sunset)&&floors&&!seam&&random()>.45;
          line(x+dx,yy,yy+step*.77,on?glow:shadow,on?(neon?1:.72):.8);
        }
      }
      if(tall){
        for(const a of [-.47,.28]){
          const x0=x+a*r,t=top-r*(.79+random()*.67);
          line(x0,t,top,shade);
          dot(x0,t,u,red);
        }
        // Slender horizontal collars read as separate storeys against sky.
        for(const row of [.24,.46]){
          if(row>.4&&random()>.7)continue;
          const wide=r*(1.15+random()*.38);
          for(let dx=Math.ceil(-wide);dx<=wide;dx++){
            const arc=Math.sqrt(1-(dx/wide)**2);
            const y=top+height*row+arc*wide*.1;
            const bottom=y+wide*(.13+.14*arc);
            line(x+dx,y,bottom,shade);
            line(x+dx,y,y+step,roof);
            if(Math.round(dx+wide)%5)line(x+dx,y+step,y+step*1.4,alert,.92);
            line(x+dx,bottom-u,bottom,shadow,1.5);
          }
        }
      }
    }
    const phase=random()*Math.PI;
    const n=layer===1?15:31;
    for(let x=0;x<w;x++){
      const a=x/w*Math.PI*2;
      const level=(.458-.031*layer+.032*Math.sin(3*a+phase)+.014*Math.cos(a*4))*h;
      const column=Math.abs((x*n/w)%1-.5)*2;
      const support=level+h*(.013+.011*layer);
      if(column<.12)line(x,support,base+26*u,shadow,column<.043?.74:1);
      else if(column<.65)line(x,level,support+(.65-column)*h*.04,shade);
      line(x,level,support,shade);
      line(x,level,level+step,roof);
      if(x%(step*7)>step)line(x,level+step,level+1.6*step,alert,.92);
      if(column<.042&&layer>0){
        line(x,level-h*.012,level,horizon,.6,.77);
        line(x,level-h*.013,level-h*.012,red);
      }
    }
  }
  veil(.423,.565,smog,.95);
}

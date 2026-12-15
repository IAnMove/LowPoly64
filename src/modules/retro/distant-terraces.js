import { mix } from './world-colors.js';
import { stream } from './world-noise.js';

// Little tile roofs on alternating contour lines. Facades are painted one
// column at a time with the same depth tint as the slope behind them.
export function paintTerraces(brush,w,h,top,layer,world,colors){
  const {line,dot,ridge,u}=brush;
  const near=layer===3;
  const {horizon,far,edge,sunset,dark}=colors;
  const rng=stream(world.seed^(462+layer*723));
  const sf=u*(near?1.26:.67);
  const lit=dark||sunset;
  const dusk=mix(far,horizon,near?.14:.29);
  const shadow=mix(far,[33,34,59],near?.65:.42);
  const chalk=mix(dusk,[253,225,171],dark?.26:sunset?.61:.79);
  const terra=mix(shadow,[176,61,34],dark?.2:sunset?.63:.74);
  const ridgeInk=mix(terra,edge,dark?.16:.36);
  const glass=mix(shadow,edge,.24);
  const window=mix([255,177,70],edge,.42);
  const stone=mix(dusk,chalk,.76);
  const loop=Math.round(w/(sf*19));
  const heads=[];
  for(let i=0;i<loop;i++){
    const x=(i+.52+(rng()-.5)*.49)*w/loop;
    const ground=ridge(top,x);
    const small=rng();
    if(ground>h*.497||small>.88)continue;
    const tall=small<.102;
    const layers=tall?4:1+Math.floor(2.3*rng());
    const width=Math.max(2,Math.floor((tall?8:9+12*rng())*sf));
    const level=5*sf,side=Math.floor(width*(.33+.27*rng()));
    const y=ground+sf*(2+rng()*6)-layers*level;
    const ridgeY=tall?sf*11:sf*(3+rng()*4);
    const wall=mix(dusk,chalk,rng()*.51+.38);
    const roof=mix(terra,shadow,rng()*.55);
    const start=Math.floor(x-width*.5);
    const foot=Math.min(h*.538,ground+h*.027);
    heads.push({x,y:y-ridgeY,ground});
    for(let j=0;j<width;j++){
      const ux=start+j,dx=j/width;
      const k=j<side?.73:1;
      const annex=(.5-Math.abs(dx-.5))*sf*2;
      line(ux,y,foot,wall,k);
      line(ux,y+level*layers+annex,foot,dusk,k);
      if(j===0||j===side)line(ux,y,foot,shadow,1,.54);
      for(let f=0;f<layers;f++){
        const yy=y+f*level;
        line(ux,yy+level*.9,yy+level,shadow,.94,.52);
        if(tall&&f===0)continue;
        if((j+.25*sf)%(4*sf)<1.9*sf){
          const bright=lit&&rng()>.52;
          line(ux,yy+sf,yy+3.45*sf,bright?window:shadow,bright?.97:k);
          if(!bright)line(ux,yy+sf,yy+1.6*sf,glass,k);
        }
      }
    }
    const pad=Math.max(1,Math.floor(sf));
    for(let j=-pad;j<width+pad;j++){
      const ux=start+j;
      const d=(j+pad)/(width+2*pad);
      const shape=tall?Math.abs(d*2-1):Math.max(0,1-d*4,d*4-3);
      const peak=y-ridgeY*(1-shape);
      line(ux,peak,y+sf,roof,d<.32?.72:1);
      line(ux,peak,peak+.65*sf,ridgeInk);
      line(ux,y,y+sf,shadow);
    }
    if(tall){
      line(x,y-ridgeY-3*sf,y-ridgeY+sf,shadow);
      dot(x,y-ridgeY-3*sf,.8*sf,ridgeInk);
      dot(x,y+3*sf,2*sf,shadow);
      dot(x,y+3*sf,1.37*sf,lit?window:stone);
    }else if(rng()<.54){
      const p=start+width*.73;
      line(p,y-ridgeY-3*sf,y-ridgeY+sf,shadow);
      line(p+sf,y-ridgeY-3*sf,y-ridgeY+sf,stone);
    }
  }
  if(!near||!heads.length)return;
  // Poles and scalloped wires, including the last span across the seam.
  const posts=heads.filter((_,i)=>!(i%4));
  for(let i=0;i<posts.length;i++){
    const p=posts[i],q=posts[(i+1)%posts.length];
    const peak=p.y-7*sf;
    const length=q.x+(i===posts.length-1?w:0)-p.x;
    line(p.x,peak-3*sf,p.ground+23*sf,shadow);
    for(let dx=-3*u;dx<=3*u;dx++)line(p.x+dx,peak,peak+u,shadow);
    for(let dx=0;dx<length;dx++){
      const t=dx/length;
      const a=peak+(q.y-p.y)*t+4*t*(1-t)*Math.min(16*sf,length*.15);
      line(p.x+dx,a,a+.48*u,shadow,1,.84);
    }
  }
}

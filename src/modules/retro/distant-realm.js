import { stream, ramp, fractal } from './world-noise.js';
import { mix, rgb } from './world-colors.js';
import { realmOf } from './realms.js';

// Wrap all silhouettes at the seam of the panorama. Scale from the
// projection rather than the window so orbit and export keep the same sky.
export function paintRealm(data,w,h,world,colors,noise){
  const forest=world.horizon==='grove',r=stream(world.seed^0x45cdf);
  const {horizon,far,edge,shade}=colors;
  const unit=w/2048,ratio=h/1024,level=.52*h;
  const lamp=rgb(realmOf(world)?.lightColor??'#ffc078');
  const hearth=mix(lamp,edge,.25);
  const flag=rgb(realmOf(world)?.fabric??'#8e304a');
  function paint(x,y,c,shade=1){
    const j=Math.round(y);
    if(j<0||j>=h)return;
    const k=4*(w*j+((Math.round(x)%w)+w)%w);
    data[k]=c[0]*shade;data[k+1]=c[1]*shade;data[k+2]=c[2]*shade;
  }
  function block(x,y,width,height,c,k=1){
    for(let i=0;i<Math.round(width);i++)for(let j=0;j<Math.round(height);j++)paint(x+i,y+j,c,k);
  }
  function limb(x,y,dx,dy,radius,c,depth){
    const knee=.11*(r()-.5)*Math.hypot(dx,dy);
    const n=Math.max(2,Math.ceil(Math.hypot(dx,dy)*1.3));
    const a=dx/Math.max(1,n),b=dy/Math.max(1,n);
    for(let i=0;i<=n;i++){
      const p=i/n,offset=knee*Math.sin(p*6);
      const width=radius*(1-.65*p);
      for(let j=-width;j<=width+.01;j+=.68)
        paint(x+p*dx+(j+offset)*b,y+p*dy-(j+offset)*a,c,.95+.14*j/Math.max(1,width));
    }
    if(!depth)return;
    for(const s of [-1,1]){
      const angle=Math.atan2(dx,-dy)+s*(.22+.65*r());
      const length=(.48+r()*.37)*Math.hypot(dx,dy);
      limb(x+dx,y+dy,Math.sin(angle)*length,-Math.cos(angle)*length,radius*.61,c,depth-1);
    }
  }
  for(let layer=0;layer<3;layer++){
    const tint=mix(horizon,far,.44+.244*layer);
    const light=mix(tint,edge,layer===2?.18:.25);
    const fog=mix(horizon,shade,.17);
    const at=x=>{
      const u=x/w,n=fractal(noise,u*14,71+layer*3,14);
      return h*(.486+.023*layer-(.055+layer*.008)*n-.039*noise(u*6,layer*4+3,6));
    };
    for(let x=0;x<w;x++){
      const height=at(x)-noise(x/w*158,layer*3.1,158)*8*ratio;
      const glint=noise(x/w*175,layer+43,175);
      for(let y=Math.round(height);y<level*1.14;y++){
        paint(x,y,tint,.83+.17*glint+.16*ramp(height,level,y));
      }
    }
    const clusters=forest?75-layer*18:19-layer*5;
    for(let i=0;i<clusters;i++){
      const x=w*(i+.1+.76*r())/clusters,y=at(x);
      const scale=(.57+r()*.61)*(1+layer*.28);
      if(forest){
        const tall=(29+41*r())*scale*ratio;
        const ink=mix(tint,far,.15);
        for(let j=0;j<4;j++){
          const start=y+19*ratio-tall*j*.23;
          limb(x+j*unit,start,(r()-.5)*tall*.82,-tall*(.35+.15*r()),(3+layer)*unit,ink,3);
        }
        continue;
      }
      // Reserve a gap in the skyline for the disc. Other directions have
      // independent clusters of spires, gables and lower curtain walls.
      const distance=1-Math.cos((x/w-.5)*Math.PI*2-world.bearing);
      const air=world.sun==='hidden'?1:.27+.73*ramp(.002,.055,distance);
      const n=3+Math.floor(r()*4),W=(5+r()*9)*scale*unit;
      const silhouette=air*scale*ratio;
      const wall=(11+13*r())*silhouette;
      const start=x-W*n*.65,span=n*W*1.22;
      const battlement=mix(tint,far,.12);
      block(start,y-wall,span,wall+21*ratio,battlement,.86);
      for(let m=0;m<span;m+=Math.max(3,5*unit))
        block(start+m,y-wall-2.7*ratio,Math.max(1,unit*2),3.3*ratio,battlement,.84);
      for(let j=0;j<n;j++){
        const main=j===(n>>1),cx=x+W*(j-n*.5)*1.21;
        const width=Math.max(1,Math.floor(W*(main?1.67:.66+r()*.59)));
        const tower=(main?37+32*r():10+26*r())*silhouette;
        const top=y-tower,base=y+14*ratio;
        const spire=(main?34+22*r():12+18*r())*silhouette;
        const H=Math.max(1,Math.round(spire)),I=Math.floor(width*.62);
        const ink=mix(tint,far,.01+r()*.22);
        block(cx,top,width,base-top,ink,.76);
        block(cx,top,I,base-top,ink);
        const cap=j%3===0&&!main;
        if(!cap){
          for(let k=0;k<H;k++){
            const t=k/H,radius=width*(.03+.49*t**1.6);
            const left=cx+width*.5-radius;
            block(left,top-H+k,Math.max(1,radius*2),1,ink,.76);
            block(left,top-H+k,Math.ceil(radius*.71),1,ink,.97);
          }
          if(main){
            const pole=cx+.5*width;
            block(pole,top-H-9*ratio,1,13*ratio,ink);
            const red=mix(flag,tint,.42);
            for(let f=0;f<Math.max(1,9*unit);f++){
              const v=f/(9*unit);
              block(pole+f,top-H+(-9+Math.sin(v*5)*.8)*ratio,1,Math.max(1,(1-v*.85)*4*ratio),red);
            }
          }
        }else for(let t=0;t<width;t+=Math.max(2,5*unit))
          block(cx+t,top-4*ratio,Math.max(1,2.7*unit),6*ratio,ink);
        block(cx-unit,top,width+unit*2,Math.max(1,2*ratio),light,.83);
        block(cx,top+3*ratio,width,Math.max(1,ratio),ink,.51);
        const cols=main?3:2,rows=main?4:2;
        for(let band=0;band<rows;band++){
          const start=top+6*ratio+tower*band/(rows+.48);
          if(start>=y)continue;
          for(let q=0;q<cols;q++){
            const mid=cx+width*(q+1)/(cols+1);
            const lit=r()<.17+(main?.17:0);
            const paint=lit?hearth:ink,k=lit?.55+.26*r():.55;
            const thick=Math.max(1,Math.floor(width*.106));
            const depth=Math.max(1,Math.round((main?7:4)*ratio*air));
            block(mid,start,1,depth,paint,k);
            block(mid-thick*.5,start+ratio*2,thick,depth-2*ratio,paint,k);
          }
        }
        // A pair of flying buttresses, left in silhouette.
        if(main)for(const side of [-1,1]){
          const length=width*.69;
          const root=cx+(side===1?width-1:0);
          for(let p=0;p<length;p++){
            const curve=p/length;
            const shoulder=top+tower*(.3+.32*curve**2);
            block(root+p*side,shoulder,1,Math.max(1,tower*(.046+.12*curve**3)),ink,.82);
          }
        }
      }
    }
    // A veil at the foot of each ridge separates the layers on small screens.
    for(let x=0;x<w;x++){
      const line=.455+noise(x/w*8,layer*4.77,8)*.031;
      for(let y=Math.floor(h*(line-.05));y<Math.floor(h*.55);y++){
        const k=4*(w*y+x),v=y/h;
        const amount=ramp(line-.045,line,v)*ramp(line+.055,line,v)*(forest?.48:.31);
        for(let c=0;c<3;c++)data[k+c]+=(fog[c]-data[k+c])*amount;
      }
    }
  }
}

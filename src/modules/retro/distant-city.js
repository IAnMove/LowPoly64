import { mix } from './world-colors.js';
import { stream, ramp } from './world-noise.js';

// Far architecture uses screen-sized brush strokes in a periodic panorama.
// Every tower and span belongs to one of three independently seeded layers.
// None of these marks are selectable geometry or count towards a model's kit.
export function paintDistantCity(data,w,h,world,colors){
  const industrial=world.horizon==='foundry';
  const night=colors.dark||colors.sunset;
  const open=world.weather==='aurora';
  const u=w/2048,step=Math.max(1,Math.round(u));
  function line(x,y0,y1,ink,shade=1){
    const col=(Math.round(x)%w+w)%w;
    const end=Math.min(h,Math.ceil(y1));
    for(let i=4*(Math.max(0,Math.floor(y0))*w+col);i<4*(end*w+col);i+=4*w){
      data[i]=ink[0]*shade;data[i+1]=ink[1]*shade;data[i+2]=ink[2]*shade;
    }
  }
  const lamp=mix(colors.edge,[255,190,92],.57);
  const limit=h*.56;
  for(let layer=0;layer<3;layer++){
    const rng=stream(world.seed^(1701+layer*714));
    const ink=mix(colors.horizon,colors.far,.29+layer*.26);
    const rim=mix(ink,colors.edge,.21);
    const n=[67,43,24][layer];
    const blocks=[];
    for(let i=0;i<n;i++){
      const group=.5+.5*Math.sin(i*Math.PI*2/n*(layer+5)+.87);
      const x=w/n*(i+(.11+.71*rng()));
      const y=h*(open?.486-.011*group-.032*rng()+layer*.011:.484-.029*group-.051*rng()+layer*.021);
      const r=Math.max(1,(5+layer*4+10*rng())*u);
      const tall=rng()>.58;
      blocks.push({x,y:y-(tall?(open?.016:.037)*h:0),r,tall});
    }
    // Suspended walks and arches behind the masses.
    for(let i=0;i<n;i++){
      const {x,y}=blocks[i],next=blocks[(i+1)%n];
      const length=next.x+(i===n-1?w:0)-x;
      const top=Math.max(y,next.y)+(.015+.018*rng())*h;
      const bridge=layer>0&&rng()>.44;
      for(let j=0;j<length;j++){
        const a=j/length;
        if(bridge){
          const c=Math.sqrt(Math.max(0,1-(a*2-1)**2));
          const end=top+(industrial?.007*h:.005*h+(1-c)*length*.42);
          line(x+j,top,end,ink,.91);
          line(x+j,top,top+step,rim);
          if(industrial){
            const cable=top-.017*h*(1-4*a*(1-a));
            line(x+j,cable,cable+step,ink);
            if(j%(7*step)===0)line(x+j,cable,top,ink,.84);
          }
        }
        const start=.474*h+layer*.022*h+Math.sin(j*.33)*2*u;
        line(x+j,start,limit,ink,.95);
      }
    }
    for(const {x,y,r,tall} of blocks){
      const dome=industrial&&rng()>.42;
      const cupola=!industrial&&!tall&&Math.sin(x*.91+layer*81)>.25;
      const roof=(open?.75:1)*(tall?h*.046:r*(.77+.77*rng()));
      const spacing=Math.max(2,Math.round(u*(3.4+layer)));
      const lit=night&&rng()>.17;
      for(let i=-Math.floor(r);i<=r;i++){
        const a=i/r,g=.99-.32*Math.max(0,a+.33);
        const radial=Math.sqrt(Math.max(0,1-a*a));
        const start=industrial?(dome?y-radial*r*.88:y):y-roof*(cupola?radial:1-Math.abs(a));
        line(x+i,y,limit,ink,g);
        line(x+i,start,y,ink,g*.87);
        line(x+i,start,start+step,rim,g);
        if(!industrial&&r>=6*u){
          // Lit side buttresses and narrow scored roof panels.
          if(Math.abs(a)>.76&&Math.abs(a)<.89)line(x+i,y,limit,rim,g);
          if(Math.abs(a)<.72&&(i%Math.max(3,spacing+1))===0)line(x+i,start+step,y,rim,g*.88);
          if(tall)line(x+i,y-4*step,y-2*step,rim);
        }
        for(let band=0;band<2;band++){
          const base=y+band*5*spacing;
          line(x+i,base,base+2*step,rim,.97);
          if(!industrial)line(x+i,base+2*step,base+3*step,ink,g*.69);
          if(lit&&i%spacing===0&&Math.abs(a)<.8){
            for(let j=1;j<=4;j++)if(rng()>.32)
              line(x+i,base+j*spacing,base+j*spacing+spacing*.43,lamp,.57+.4*rng());
          }
        }
      }
      if(industrial){
        const count=tall?3:1;
        for(let j=0;j<count;j++){
          const center=x+(j-(count-1)/2)*.61*r;
          const radius=Math.max(1,Math.floor(.177*r));
          const top=y-h*(.016+.044*rng())-(dome?.81*r:0);
          for(let k=-radius;k<=radius;k++){
            line(center+k,top,y,ink,k>0?.77:.95);
            line(center+k,top+step,top+3*step,rim);
            if(lit)line(center+k,top,top+step,lamp);
          }
        }
      }else{
        line(x,y-roof-h*.012,y-roof+2,ink);
        if(night)line(x,y-roof-h*.012,y-roof-h*.012+step*2,lamp);
        if(tall){
          const length=Math.max(2,Math.round(r*.78));
          for(let i=1;i<=length;i++)line(x+i,y-roof-h*.011,y-roof-h*.011+(1-i/(length+1))*.007*h,ink);
        }
      }
    }
  }
  for(let j=Math.floor(h*.456);j<h;j++){
    const blend=ramp(.456,.552,j/h);
    for(let i=j*w*4;i<(j+1)*w*4;i+=4)for(let k=0;k<3;k++)data[i+k]+=(colors.far[k]-data[i+k])*blend;
  }
}

export function paintAurora(data,w,h,world,noise){
  // Veils follow a periodic, folded curtain. Keep a low green edge in
  // the band visible from ground level and fade the rays towards violet.
  const rng=stream(world.seed^523);
  for(let layer=0;layer<3;layer++){
    const phase=rng()*Math.PI*2;
    const low=[[134,97,253],[73,212,242],[50,255,170]][layer];
    const high=[[181,99,248],[117,114,252],[94,176,248]][layer];
    const base=[.32,.391,.438][layer];
    for(let i=0;i<w;i++){
      const f=i/w;
      const angle=Math.PI*2*f;
      const curl=angle*5+phase+Math.sin(angle*7+phase)*.68;
      const ridge=.019*Math.sin(curl)+.009*Math.cos(12*angle-phase);
      const band=base+ridge+.025*(noise(17*f,9.12+layer,17)-.5);
      const beam=.23*noise(f*231,layer+8.2,231)+.48*noise(f*43,layer+2.6,43)+.19*rng();
      const depth=.073+.101*noise(f*16,layer+3.1,16);
      const strength=beam*(.71+.28*Math.cos(6*angle+phase))+.23;
      for(let j=Math.max(0,Math.floor((band-depth)*h));j<Math.min(h,Math.ceil((band+.016)*h));j++){
        const t=(band-j/h)/depth;
        const edge=.22*Math.exp(-((t-.038)**2)*225);
        const alpha=(ramp(-.044,.074,t)*ramp(1,.018,t)+edge)*strength;
        const index=4*(j*w+i);
        for(let k=0;k<3;k++){
          const tint=low[k]+(high[k]-low[k])*t;
          data[index+k]+=alpha*tint*(1-data[index+k]/255);
        }
      }
    }
  }
}

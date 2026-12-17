import { stream, ramp, fractal } from './world-noise.js';
import { mix } from './world-colors.js';

// Separate ridges from the blocky basalt in front. Rifts are below the
// silhouette, so lava cannot leak into the sky when changing scale or seed.
export function paintCaldera(data,w,h,world,colors,noise){
  const {horizon,far,shade,edge}=colors;
  const r=stream(world.seed^102167);
  const fire=mix([255,101,32],edge,.28),gold=[255,203,93];
  for(let layer=0;layer<3;layer++){
    const n=7+layer*3,phase=r(),fracture=41+layer*6;
    const base=mix(horizon,far,.51+.23*layer);
    const vents=Array.from({length:n},()=>({height:r()*.06+.062,width:r()*.14+.17}));
    for(let i=0;i<w;i++){
      const u=(i+.5)/w,x=u*n+phase;
      const column=Math.floor(x);
      const vent=vents[column%n];
      const delta=x-column-.5,d=Math.abs(delta);
      const basalt=layer===2,cut=basalt?Math.floor(u*203)/203:u;
      const envelope=(basalt?.27:.64+.33*layer)*ramp(.485,.064,d)*vent.height;
      const lip=basalt?0:ramp(.065,.024,d)*.012;
      const knoll=fractal(noise,cut*23,fracture,23);
      let top=.464+layer*.027-envelope+lip-.078*knoll;
      top-=.017*noise(cut*167,fracture+.315,167);
      const stripe=noise(cut*174,fracture+2,174);
      if(basalt)top-=.032*stripe;
      const peak=h*top;
      const crack=vent.width*.22;
      const hot=layer===1&&d<.22;
      const ash=.37*ramp(.3,.062,d);
      const start=Math.max(0,Math.floor(peak-(hot?.035:0)*h));
      for(let j=start;j<h*.55;j++){
        const y=j/h-top,k=(j*w+i)*4;
        const dust=noise(cut*71+y*53,fracture+y*64,71);
        const shadeFactor=.61+stripe*.22+dust*.24+.26*(delta>0?1:0)*ramp(.104,0,y);
        let brightness=0,glint=0;
        if(hot){
          const trail=Math.abs((d-.036)-y*1.14+(dust-.5)*.045);
          const glow=ramp(crack,.0005,trail);
          const mouth=ramp(.05,.022,d)*ramp(.007,.001,Math.abs(y));
          brightness=(ash*.58+glow*.52)*ramp(-.033,.001,y)*ramp(.094,.013,y);
          glint=Math.max(mouth,(y>0?glow**6:0)*ramp(.087,.012,y));
        }
        if(basalt&&y>0){
          const molten=ramp(.017,0,Math.abs(j/h-.447-.012*(knoll-.5)));
          brightness+=molten*(.14+.52*dust)*ramp(.22,.74,stripe);
        }
        for(let c=0;c<3;c++){
          const rock=base[c]*shadeFactor+shade[c]*.04;
          const pigment=y>=0?rock:data[k+c];
          data[k+c]=(pigment+fire[c]*brightness)*(1-glint)+gold[c]*glint;
        }
      }
    }
  }
}
